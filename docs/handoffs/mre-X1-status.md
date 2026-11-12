# MRE X1 status: boundary rules as tests (MRE.1)

Date 2026-11-12. **Resolved: committed and green.** Test committed in `774b1d3` (`test(core): MRE boundary rules - isomorphic, P1, P2, P10 (MRE.1 X1)`); the P2 wording it found was fixed in `4717e5b` (`fix(web): MRE copy without second person or predictive wording`). Re-run by Z4 on 2026-11-12: `packages/core/src/rectify/boundary.test.ts` 11 of 11, P2 lint strict over en, zh-CN and zh-TW.

## What exists
- `packages/core/src/rectify/boundary.test.ts`, 11 tests:
  - P7: no `node:` or `@seshatlas/core/node` (and bare `fs`, `crypto`, `worker_threads`, `child_process`, `perf_hooks`) in any file under `rectify/`; no `Date.now()`, `new Date()` with no argument, or `performance.now()` outside named sites; `Intl.` only in `civil/`. Each named site is checked to still read the clock.
  - P1: no `Math.random`, `.random(`, `crypto.`, `getRandomValues`, `randomUUID`, or an export named draw/shuffle/pick/random.
  - P10: every `rectifyRoutes` entry is `auth: 'session'`; no `mcpRoutes` key and no MCP tool or resource name (from `packages/mcp/src/tools.ts`, `resources.ts`) names a case or rectification.
  - P2: every `rectify*` web catalog file (en, zh-CN, zh-TW) and every `text`/`why`/`help` string of the `rectification*` packs: the `p2Findings` lint must be empty, and no sentence may pair an event or house word with a meaning verb (deny-list in the test).
- Two self-checks: the patterns catch their samples and pass their neighbours.

## Deviations and notes
- The file reads the tree with `node:fs` and is the one exemption from the node rule (it must, to read the tree).
- Catalogs are read as text, not imported: the randomness guard flags any computed `import()`.
- Clock sites: `estimate/benchmark.test.ts`, `estimate/reference.test.ts` (both inject `now`), `angles/angles.test.ts` and `pillars/segment.test.ts` (kernel timing budgets in tests).

## Contract changes needed
None.

## Open questions
- Owner: should second-person wording ("you", "你") be banned in app mechanics (strict, as built and as the learn area does), or allowed where it speaks about the app? Relaxing it is a one-line change to the test's category filter. Now `docs/OPEN-QUESTIONS.md` MRE-14.
- Trailer: the contract (15.3) says `Co-Authored-By: Claude Code`; AGENT-RULES says the line of the agent's own attribution instructions. Open in `docs/OPEN-QUESTIONS.md` MRE-29.
