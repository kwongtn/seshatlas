# MRE U0a status: case store and shared pieces (MRE.3)

Done 2026-11-12. Commit scope `feat(web): MRE case store and shared pieces (MRE.3 U0a)`. No ADR (the brief names none).

## What exists
- `lib/rectify/case/store.svelte.ts`: `CaseStore(client, id, { debounceMs = 600 })`, `apiCaseClient` (the four calls on `call`), `provideCaseStore` / `useCaseStore` (Svelte context). Surface:
  `load()`, `loading`, `loadError`, `case` (server copy, answers with history), `view` (server copy with unsent title/notes/status/settings/selection laid over; not answers), `settings`, `answerOf(key)` (unsent edit, else server), `isIgnored(key)`,
  `edit(CaseEdit)` (any `PatchCase` field), `setAnswer(key, AnswerInput)`, `patchSettings(partial)`, `setIgnored(key, on)`, `status` (`idle|dirty|saving|saved|failed`), `error`, `unsaved`, `flush(): Promise<boolean>`, `undo(key): Promise<boolean>`, `leave()`, `destroy()`.
- Rules (tested): one request in flight, edits made meanwhile go next, last value per key wins, no automatic retry; a failure keeps the draft (`answerOf` still shows it) and a newer edit wins over a failed one per key; `undo` flushes first and does not run behind a draft it cannot save; `leave()` flushes, then writes one `leave` revision only if this visit saved something (a failed revision write is swallowed).
- `lib/rectify/shared/`: `SavedStatus` (props `status`, `error?`, `onretry?`; the always-present `role=status` says only "Saved", "Saving…" is drawn but `aria-hidden`, a failure is a `role=alert` with Try again), `Meter` (props `before: Measure | null`, `after?: Measure | null`; picture and figures `aria-hidden`, one hidden sentence with the numbers), `CaveatNote` (no props; one visible sentence, the rest in a `Disclosure`).
- Catalog `rectify` (en, zh-CN, generated zh-TW): `rectify.saved.*`, `rectify.meter.*`, `rectify.caveat.*`, `rectify.compute.*` (U8 uses: `title`, `switch`, `hint`, `available`, `unavailable`, `locked` (operator lock), `limit.seconds|perDay|concurrent` (param `n`), `privacy` (the honest note)).
- `help` area: `help.app.rectify-rectification|window|feasible|civil-time` (en, zh-CN, generated zh-TW), each placed by a Hint in `Meter` or `CaveatNote` (the app-terms test needs every term placed).

## Tests (all green)
`case/store.test.ts` (19: fake client, fake timers: debounce, in-order saves, last write wins, failure keeps the draft, no auto retry, merge after failure, undo order and failure, ignore/settings/title/selection, leave), `shared/shared.svelte.test.ts` (states, zh-CN text, hidden sentence, axe on every state). Also green: `src/lib/help`, `src/lib/i18n`, `src/routes/rectify`. Web `svelte-check` 0 errors, Biome clean on my paths, `guard`, `portability`, `i18n:zh-tw --check` ok. Full `corepack pnpm check` not run (other briefs have unfinished hunks in the tree).

## For U0b and the screens
- Create the store in `[id]/+layout.svelte` (`new CaseStore(apiCaseClient, id)`, `provideCaseStore`, `await store.load()`), call `store.leave()` on destroy, and guard navigation with `store.unsaved`. The run store must `await store.flush()` and then read `store.case` (the derive input needs full `AnswerEntry`s; `answerOf` returns inputs only).
- Other `help.app.rectify-*` terms: add to `en/help.ts`, `zh-CN/help.ts` (then `i18n:zh-tw`) AND place `app:<id>` in a source, or `help/app-terms.test.ts` fails on an unplaced term. I added only the four I place.
- `leave` revisions: a tab closed without `leave()` writes none (a `pagehide` hook was not added; the case itself is saved).

## Deviations
- The server `view` omits answers on purpose (an optimistic `AnswerEntry` would need an invented `answered_at`).
- `CaseEdit` = `PatchCase` with the settings typed as the complete output `CaseSettings` (so the overlay needs no cast).

## Contract changes needed
None.

## Open questions
None.
