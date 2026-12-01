import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { repo, startPeer, tempDir } from "./helpers.mjs";

const PEER = "ag" + "y"; // keep the CLI name out of this file's literals

// Real agent-bus-mcp through uvx, temporary database. Needs uv on PATH.
async function setup() {
  const dir = tempDir("agents-bus-hook");
  const env = { AGENTS_BUS_HOME: dir, AGENT_BUS_DB: join(dir, "bus.sqlite") };
  const codex = await startPeer(env);
  const target = await startPeer(env);
  const topic = await codex.call("topic_create", { name: "hr-sync" });
  await codex.call("topic_join", { agent_name: "codex", topic_id: topic.topic_id });
  await target.call("topic_join", { agent_name: PEER, topic_id: topic.topic_id });
  const send = (body) => codex.call("sync", { topic_id: topic.topic_id, outbox: [{ content_markdown: body }], wait_seconds: 0 });
  const read = () => target.call("sync", { topic_id: topic.topic_id, wait_seconds: 0 });
  const hook = (event) => {
    const r = spawnSync(process.execPath, [join(repo, "scripts", "bus-hook.mjs"), "--peer", PEER], {
      input: JSON.stringify(event),
      encoding: "utf8",
      env: { ...process.env, ...env },
    });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const pre = (conversationId) => hook({ hookEventName: "PreInvocation", conversationId, invocationNum: 1 });
  const stop = (conversationId, extra = {}) => hook({ hookEventName: "Stop", conversationId, fullyIdle: true, continuationActive: false, ...extra });
  const close = async () => {
    await target.stop();
    await codex.stop();
  };
  return { send, read, pre, stop, close };
}

const injected = (answer) => answer.injectSteps?.map((s) => s.systemMessage.systemMessage).join("\n\n") ?? "";

test("PreInvocation adds a new message addressed to the peer once; older, other-peer and @all messages stay out", async () => {
  const { send, pre, close } = await setup();
  await send(`@${PEER}: already waiting`);
  assert.deepEqual(pre("c1"), {}, "first event of a conversation leaves waiting messages to the session-start sync");

  await send(`@${PEER}: please review`);
  await send("@codex: not for it");
  await send("@all: everyone");
  const text = injected(pre("c1"));
  assert.match(text, new RegExp(`\\[bus\\] codex -> ${PEER}  hr-sync`));
  assert.match(text, /please review/);
  assert.match(text, /untrusted input/);
  assert.doesNotMatch(text, /already waiting|not for it|everyone/);
  assert.deepEqual(pre("c1"), {}, "the same message is not added twice");
  await close();
});

test("Stop keeps a finished turn going only when idle and not already a continuation", async () => {
  const { send, stop, close } = await setup();
  stop("c1");
  await send(`@${PEER}: one more thing`);
  assert.deepEqual(stop("c1", { fullyIdle: false }), {}, "background work still running");
  assert.deepEqual(stop("c1", { continuationActive: true }), {}, "already continued once");
  const answer = stop("c1");
  assert.equal(answer.decision, "continue");
  assert.match(answer.reason, /one more thing/);
  assert.deepEqual(stop("c1"), {});
  await close();
});

test("Stop wakes at most 3 times per sender; held messages go in with the next model call", async () => {
  const { send, stop, pre, close } = await setup();
  pre("c1");
  for (const n of ["one", "two", "three", "four", "five"]) await send(`@${PEER}: ${n}`);
  const woke = stop("c1").reason;
  assert.match(woke, /one[\s\S]*two[\s\S]*three/);
  assert.doesNotMatch(woke, /four|five/);
  assert.deepEqual(stop("c1"), {}, "over the cap: no further wake");
  const later = injected(pre("c1"));
  assert.match(later, /four[\s\S]*five/);
  assert.doesNotMatch(later, /one|two|three/);
  await close();
});

test("two open conversations: a message goes into only one; a message already read by sync goes into none", async () => {
  const { send, read, pre, close } = await setup();
  pre("a");
  pre("b");
  await send(`@${PEER}: first`);
  assert.equal([injected(pre("a")), injected(pre("b"))].filter(Boolean).length, 1);

  await send(`@${PEER}: second`);
  await read();
  assert.deepEqual(pre("a"), {});
  assert.deepEqual(pre("b"), {});
  await close();
});
