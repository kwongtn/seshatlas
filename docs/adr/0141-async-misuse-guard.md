# ADR-0141: A type-aware guard for promises that are dropped, tested or coerced

Status: accepted, 2026-12-09 (M11, decision 31). Stage 2 of `docs/ideas/m11-postgres.md` section 5.5 turns about 560
synchronous database calls into calls that return a `Promise` (section 5.4). `tsc` accepts most of the ways that goes
wrong, so a guard exists before the conversion starts and stays for the life of the project.

## Context
When `writeAudit(db, ...)` becomes `async`, every caller still type-checks: `writeAudit(db, ...);` as a statement is a
fire-and-forget whose rejection nobody sees (Node then crashes on an unhandled rejection, or the write lands after the
response). `if (!hasPassphrase(tx))` tests a `Promise`, which is always truthy. `${row}` prints `[object Promise]`.
`expect(() => f()).not.toThrow()` passes while the promise rejects. Measured on a copy of the tree with `writeAudit` and
`hasPassphrase` made `async` (callers untouched) and three `await`s removed: `tsc` reported **3** of the **22** broken
sites (TS2801, a bare `if (promise)`; its other errors were an unrelated work-in-progress file); this guard reported all 22 (handoff `docs/handoffs/m11-async-guard.md`).

## Decisions
1. **`scripts/check-async-misuse.mjs`, in `pnpm check` after the workspace typecheck and before vitest** (type errors are
   reported first), and on its own as `corepack pnpm async-guard`. `--report` prints counts per rule and file and exits 0.
2. **The TypeScript compiler API with a real Program and TypeChecker**, no new dependency, no ESLint. One Program is
   built from the tsconfig files in `PROJECTS` (`apps/server`, `packages/cli`; the constant at the top of the script),
   with the first project's compiler options (they share `tsconfig.base.json`; the cli's `lib` is a subset of the
   server's). Only files under those project directories are checked, test files included, never `.d.ts`,
   `node_modules` or `dist`.
3. **Thenable means a callable `then`** on the type or on any part of a union or intersection, through the apparent type
   (typescript-eslint's `isPromiseLike`). Drizzle's builders are `QueryPromise`s, so an un-awaited
   `db.select().from(t)` or `db.insert(t).values(v)` without `.run()` is caught too (on better-sqlite3 it is a silent
   no-op today). Two strengths:
   - *may be thenable* (any part) for R1, R4, R5, R6 and R3's template, `+`, spread, `JSON.stringify` and destructuring;
     so `a?.b()` of type `Promise<T> | undefined` dropped as a statement is flagged.
   - *always thenable* (every part) for R2 and R3's equality, so a nullable promise (`Promise<void> | null`,
     `locks.get(k) ?? Promise.resolve()`) may still be tested for null; an optional-chain call (`cache?.has(k)`) is
     judged without its `undefined`, because that `undefined` comes from the chain, not from the value.
4. **Rules, each with a stable id printed as `file:line:col Rn name`, the source line, why and how to fix:**
   - **R1 floating**: an expression statement whose value is thenable and is not awaited, returned, `void`-ed,
     assigned, passed as an argument, or ended with `.catch(handler)` or `.then(ok, bad)`. `.finally()` is judged by its
     receiver. `void promise` is the explicit fire-and-forget. `yield p` is not a drop.
   - **R2 condition**: an always-thenable operand of `!`, the left of `&&`, `||`, `??` (the right too when the whole
     expression is a test), the condition of `if`/`while`/`do`/`for`/`?:`, `Boolean(x)`, and a callback of `filter`,
     `find`, `findIndex`, `findLast`, `findLastIndex`, `some`, `every`, `sort`, `toSorted` that returns one.
   - **R3 coercion**: a thenable in an untagged template substitution, a `+`/`+=` operand, an object or array spread,
     `JSON.stringify(x)`, a destructuring source; and an always-thenable operand of `===`, `!==`, `==`, `!=` **when the
     other side is not a promise** (comparing two promises is an identity test: `attachments/files.ts` compares a lock's
     tail). Tagged templates are left out: Drizzle's `sql` embeds a builder as a subquery on purpose.
   - **R4 test misuse**: `expect(x)` (or `expect.soft(x)`) with a thenable `x`, unless followed by `.resolves`,
     `.rejects` or `.toBeInstanceOf`; and `expect(fn)` where `fn` returns a thenable, followed (through `.not`) by a
     matcher starting with `toThrow`. An un-awaited `expect(p).resolves.toBe(x)` is R1 (vitest types it as a promise;
     checked on the real tree).
   - **R5 async iteration**: `.forEach(cb)` where `cb` returns a thenable (async or not: the likely post-codemod shape
     is `xs.forEach((x) => writeAudit(db, x))`), always; `.map`/`.flatMap` with such a callback when the result is
     dropped as a statement or `await`ed directly (awaiting an array waits for nothing). Passed to `Promise.all` and
     friends, returned or assigned is fine.
   - **R6 throw boundary**: inside the `try` block of a try statement (same function, nested functions not followed), a
     dropped thenable statement (reported as R6 instead of R1, once) or a `return p` without `await`, also in a
     non-async function. **Interpretation:** the brief exempted `return`, but its own reason ("the catch can never see
     the rejection") holds for `return p` in a try: the rejection skips the catch and a `finally` (a mutex release)
     runs before the promise settles; the fix is `return await`, as in typescript-eslint's `return-await: in-try-catch`.
     Outside a try, `return p` is never flagged.
5. **Escape: `// async-ok: <reason of at least 8 characters>`** on the line above the statement or above the flagged
   line (a reason may continue on the plain comment lines below it), or at the end of the flagged line or of the
   statement. A shorter reason is a finding of its own. The run prints how many escapes are in use and a `note:` for an
   escape that covers nothing (it does not fail). Use it only for a deliberate fire-and-forget, and prefer `void p.catch(log)`.
6. **Biome's own rules are not used.** Biome 2.6.4 (installed) and 2.6.10 (latest, `npm view`) have
   `noFloatingPromises` and `noMisusedPromises` only in the **nursery** group (not stable; may change in a minor
   release). Probed on fixtures with both enabled (scratch, 2026-12-09): they found a dropped call of an imported async
   function, an object method, a two-hop wrapper and `forEach(async ...)`, but missed `if (!hasPassphrase())`, a
   template substitution, a custom thenable class, and both un-awaited Drizzle builder statements
   (`db.insert(t).values(...)`, `db.select().from(t)`): Biome's own inference does not follow Drizzle's types. The
   missed cases are the ones this conversion produces, so the TypeScript-API checker is needed; turning the nursery rules
   on as well would add warnings, not coverage. Revisit when they leave the nursery.

## Cost
18 to 23 s wall on this Mac at a normal load (25 to 31 s of CPU), most of it the type checker resolving the bodies the
rules ask about; 166 s wall when the machine ran at a load average of 60 with other agents' test runs. The fixture test
(`scripts/check-async-misuse.test.ts`, its own small Program in a temp directory) runs in 2 to 3 s.

## Not done (known gaps)
- **A thenable-returning callback passed where a `void` callback is expected** (`setInterval(() => sweep(db))`,
  `process.on('SIGTERM', async () => ...)`, `server.close(cb)`), typescript-eslint's `checksVoidReturn`. Not in the
  brief; after the conversion a rejection there is an unhandled rejection. `forEach` is covered (R5). Worth a rule R7
  if the codemod creates such sites.
- A promise stored in a variable and never awaited (`const p = f();` and no `await p`) is not tracked.
- `for` initialisers and incrementors, `for...of` over an array of promises, and `.map(async ...)` passed to a function
  other than `Promise.all` are not judged.
- Predicate and comparator rules match the method name, not the receiver type, so a non-array `filter` with an async
  predicate would be flagged too (none today).
- The projects are `apps/server` and `packages/cli`; `packages/core`, `packages/mcp` and `apps/web` do not touch the
  database and are not checked.

## Tests
`scripts/check-async-misuse.test.ts` writes two small projects (server and cli tsconfig) with a stub `QueryPromise`,
async stubs and a vitest-like `expect`; every line that must be flagged ends in `// Rn` and the test asserts the exact
set (one failing and one passing sample per rule, plus optional chaining, `Promise<T> | undefined`, `await using`,
`for await`, a generator, `return` in a non-async function, Hono-style `return next()`, `Promise.all` elements, identity
comparison, tagged templates, files outside the projects and `.d.ts`). It also checks the escape forms, the short-reason
finding, the unused-escape note, the printed format, and the command line (exit 1 with findings, `--report` exit 0).
