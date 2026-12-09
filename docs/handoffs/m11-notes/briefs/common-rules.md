# Rules for every M11 agent (read first, they bind you)

Repository: /Users/kwongtn/seshatlas (a shared working tree: other agents are editing other paths at the same time).
Read `AGENTS.md` and `docs/AGENT-RULES.md` completely before you touch anything; they are binding and this note only restates the parts that bite.

- Commands: `corepack pnpm ...` only, never bare `pnpm`. Never run `corepack pnpm format` or `biome --write .`; format only your own paths:
  `corepack pnpm exec biome check --write <your paths>`. Never run a formatter over `*.md` or `*.yaml`.
- Never run the full `corepack pnpm check` or the whole test suite: several agents doing it at once makes timing tests flake on this Mac.
  Run the focused tests of your own area (`corepack pnpm exec vitest run --project server <path>`), typecheck on your package,
  Biome on your own paths. The orchestrator runs the full check.
- Commit as you go, with explicit paths and the owner's identity. Exactly this form, nothing broader:
  `GIT_AUTHOR_NAME="Kwong Tung Nan" GIT_AUTHOR_EMAIL="tungnan5636@gmail.com" GIT_COMMITTER_NAME="Kwong Tung Nan" GIT_COMMITTER_EMAIL="tungnan5636@gmail.com" git add -- <paths>`
  then the same variables with `git commit -m "<subject>" -m "<body>" -m "Co-Authored-By: <your model name> <noreply@anthropic.com>" -- <the same paths>`.
  Never `git add -A`, `git add .`, `-u`, `--amend`, `--no-verify`, reset, stash, checkout, clean, rebase. Never push.
  If a file you need to change is also being changed by someone else (a shared file such as the root `package.json`), do not commit it:
  leave your hunk in the working tree and name it in your report so the orchestrator sweeps it in.
- Never edit `SPEC.md` or `README.md` (root). Never commit `.codex/`, `.mcp.json`, `.env*`, `.data/`, secrets.
- Do not edit a path another agent owns. If you must change something outside your brief, stop and say so in your report.
- Product rules that matter here: nothing the person wrote (names, questions, notes, tokens, passphrases, URLs with passwords) may reach a
  log line or an error message; user-scope rules (P7) stay in TypeScript queries; no randomness in domain code.
- Containers: the runtime is kiri (the `docker` CLI is already on the `kiri` context). Use only the container name and host port your brief
  gives you, bind to 127.0.0.1, remove your container when you finish. Do not touch containers you did not start
  (`seshatlas-look`, `seshatlas-pg-test`, `seshatlas-m11-gen`, `pgprobe19`, `buildx_buildkit_kiri-build0`, any other `seshatlas-m11-*`).
- PostgreSQL: version 19 only (image `postgres:19`). Latest versions of anything you add; check `npm view <pkg> version` first.
  No compatibility code for older PostgreSQL versions.
- Scratch files go in /private/tmp/claude-501/s/361461587217/scratchpad/ (not /tmp, not the repo).
- Model policy (owner, 2026-12-09, after the usage limit was hit; AGENTS.md "Subagents"): you and every subagent you start run on SONNET and use the
  `advisor` tool (a stronger reviewer that sees your whole transcript): call it before substantive work, when stuck, and before you declare done.
  Opus or Fable only for genuinely difficult work (design, concurrency or security-sensitive code, independent review of someone else's work), and only
  when your brief allows it. Haiku for collection (searching, reading, running commands and summarising output; facts with file:line, no decisions).
  Run only as many agents at once as the work needs (at most 3 of yours at a time). If you see an API 429 (usage limit), stop and report; do not retry in a loop.
  You may spawn subagents (any depth) for independent pieces; give them these rules. Do not spawn for a lookup you can finish in a few tool calls.
- Context to know: docs/handoffs/m11-status.md (index and decisions), docs/ideas/m11-postgres.md (the plan; stale on PG versions, OrbStack and json),
  docs/adr/0139-pg-schema-generator.md, docs/handoffs/m11-pg-schema.md, docs/adr/0141-async-misuse-guard.md. The async `Db` facade is being
  built by another agent in apps/server/src/db/{exec,facade,mutex,sqlite}.ts (ADR-0138): read them, do not edit them.
- Your final message is a hand-back for the orchestrator: what exists (paths, commits), evidence (what you ran and saw), deviations from the
  brief, what the orchestrator must know (uncommitted shared hunks, red checks that are not yours, risks), and the commands to re-run your proof.
  Short and factual. Say what you did not check.
