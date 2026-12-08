# M11 async misuse guard: status (2026-12-09)

The guard that must exist before the sync-to-async conversion (`docs/ideas/m11-postgres.md` 5.4, stage 2 of 5.5). The
decision record is [ADR-0141](../adr/0141-async-misuse-guard.md).

## What exists
- `scripts/check-async-misuse.mjs`: rules R1 floating, R2 condition, R3 coercion, R4 test misuse, R5 async iteration,
  R6 throw boundary; escape `// async-ok: <reason, 8+ characters>`; `--report`. Projects: the `PROJECTS` constant.
- `scripts/check-async-misuse.test.ts`: fixtures in a temp directory, 5 tests, about 2 s.
- Root `package.json` (**edited, NOT committed**: the file also holds another agent's unfinished `schemas:pg`, `db:generate`,
  `pg:*` and `db-generate.mjs --check` hunks, AGENT-RULES rule 7). Until it is committed, the committed `pnpm check` does
  not run the guard. The two hunks to sweep:
  - the script line `"async-guard": "node scripts/check-async-misuse.mjs",` (after `"portability"`),
  - `&& node scripts/check-async-misuse.mjs` in `check`, between `-r --if-present typecheck` and `vitest run`.

## Findings on the current tree (2026-12-09)
One, a true positive, fixed:

| Where | Rule | What it was | Decision |
|---|---|---|---|
| `apps/server/src/entities/transfer/import-merge.test.ts:423` | R1 | `g.ok(g.post(.../consent, ...), 201);` without `await`: the first consent POST was not waited for and its status check could only fail as an unhandled rejection | added `await` (the test passes) |

Two false-positive classes seen on the first run were fixed in the guard, not annotated: `locks.get(sha) ?? ...`
(a nullable promise from `Map.get` is a null test) and `locks.get(sha) === tail` (two promises compared by identity),
both in `apps/server/src/attachments/files.ts`. After that: 519 files, 0 findings, 0 escapes in use.

## Mutation proof (scratch copy, not the repo)
Copy: `/private/tmp/claude-501/s/361461587217/scratchpad/m11/asyncguard/copy` (`apps/server`, `packages/*`,
`tsconfig.base.json`, the guard; `node_modules` symlinked to the repository's). Unchanged copy: 1 finding (the one above,
before its fix). Then, in the copy only:
1. `apps/server/src/main.ts:27` `await installBuiltins(app);` to `installBuiltins(app);`
2. `apps/server/src/app.ts:91` `await next();` to `next();` (Hono middleware)
3. `apps/server/src/auth/setup-code.test.ts:115` `await expect(...).rejects.toThrow(` without `await` (real vitest types)
4. the conversion itself, callers untouched: `hasPassphrase` (`auth/accounts.ts`) and `writeAudit` (`people/audit.ts`)
   made `async` with a `Promise` return type.

Result: exit 1, **23 findings, 22 of them from the mutation**: 1 to 3 each flagged R1 at the edited line; `hasPassphrase`
gave R2 at `auth/routes.ts:29, 83, 152, 165`, `auth/setup.ts:31`, `main.ts:30`, `test/harness.ts:210` and R4 at
`auth/accounts.test.ts:181` (`expect(hasPassphrase(...)).toBe(false)`); `writeAudit` gave R1 at `auth/invites.ts:192`,
`auth/reset.ts:74`, `people/audit.ts:44`, `people/notice.ts:44`, `people/purge.ts:147`, `people/routes.ts:67, 110` and,
through `operatorAudit` (which returns `writeAudit(...)` and so became a promise too), `people/cli.ts:72, 89, 119, 121`.
`tsc -p apps/server/tsconfig.json` on the same copy reported only 3 of the 22 (TS2801 at `routes.ts:83`, `:152`,
`setup.ts:31`: a bare `if (promise)`); its other errors were in `src/db/schema-pg-parity.test.ts`, another agent's
work in progress copied mid-edit, unrelated to the mutation. Outputs: `run-copy-baseline.txt`, `run-copy-mutated.txt`, `tsc-mutated.txt` in
`/private/tmp/claude-501/s/361461587217/scratchpad/m11/asyncguard/`. The Biome probe is in `biome-probe/` there.

## Runtime
18 to 23 s wall at a normal load (25 to 31 s CPU; `tsc -p apps/server` alone took 24.5 s), 166 s wall at a load average of 60 (other agents' test runs). The
fixture test takes 2 to 3 s.

## For the conversion (stage 2)
- Run `corepack pnpm async-guard` after each codemod batch; a finding is a missing `await` until shown otherwise.
- An escape is for a deliberate fire-and-forget only, with the reason; prefer `void p.catch(log)` over an escape.
- R6 flags `return p` inside a `try` (also in a non-async function): write `return await p`. This goes beyond the brief,
  which exempted `return`; see ADR-0141 decision 4.
- Not covered: a promise-returning callback passed where a `void` one is expected (`setInterval`, `process.on`); a
  promise kept in a variable and never awaited. Review those by hand, or add rule R7.
