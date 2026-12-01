# Antigravity (agy) terms of service constraints

This repository connects Antigravity to the bus in two ways, both inside an `agy` session **you** open: the session calls the bus as an MCP tool, and (optional, F-09) its own hooks add new `@agy:` messages to the conversation.

## What the terms say (checked 2026-12-01)

Antigravity Additional Terms [section 6](https://antigravity.google/terms), revised on 2026-12-01 ([announcement](https://x.com/_mohansolo/status/2127598572006744189)), and the [FAQ](https://antigravity.google/docs/faq):

- Prohibited: using Antigravity entitlements or credentials (such as OAuth tokens) directly inside third-party software outside the official Antigravity runtime; modifying or bypassing the runtime, or repurposing the harness as a raw model proxy for an external agent loop or inference backend; sharing, pooling or reselling entitlements across users.
- Permitted: running the unmodified harness through its supported interfaces, including a third-party UI over ACP, calling it as a tool or subagent from another harness, headless mode (`agy -p`), and custom agents, MCP servers, skills, rules, hooks and plugins.
- Penalty: suspension of Antigravity access with an appeal path; no impact on the broader Google account.

The earlier reading (FAQ of 2026-10-27, [antigravity-cli#1493](https://github.com/google-antigravity/antigravity-cli/issues/1493) of 2026-11-12) treated any third-party agent driving `agy -p` or `agy acp` as a violation on consumer plans. That reading no longer applies.

The terms do not define where "subagent" ends and "raw model proxy" begins. This is not legal advice; you accept the remaining risk.

## Rules for this repo

- Using Antigravity sign-in (OAuth) as a model inside omp or another third-party tool stays prohibited.
- No code reads Antigravity credential files, rotates accounts, or calls its API. These are prohibited by section 6.
- No code here starts, wraps or drives `agy`. Section 6 no longer forbids calling `agy -p` as a subagent, but the bus does not launch any CLI (out of scope, see [the brief](../.workflow/01-brief.md#7-out-of-scope)). `scripts/install.mjs` only prints the `agy mcp add ...` command for you to run yourself.
- The omp notifier reads the bus database only.
- The optional delivery hook (`scripts/bus-hook.mjs`, F-09) is configuration through Antigravity's own hooks, which section 6 permits. It reads the bus database and prints text for `agy` to add; it does not start `agy`, read its files beyond the hook input, or send anything to Google. Whether `agy` receives is set in `~/.gemini/config/hooks.json` (`enabled`).
- `node scripts/guard.mjs` (also the `checks.test` command) fails when code breaks these rules. Mentions in code need a `guard:allow` comment, and spawn-like or credential-like uses are never allowed.

If you want an Antigravity model inside your own harness without the `agy` runtime, use a `GEMINI_API_KEY` or Vertex AI instead of the consumer sign-in.
