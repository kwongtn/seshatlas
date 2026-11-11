# MRE U4 status: Questions screen (MRE.3)

Done 2026-11-12. Commit scope `feat(web): MRE questions screen (MRE.3 U4)`. SPEC.md, README.md, `schemas/`, `types.ts`, `api.ts` untouched. No ADR (the brief names none).

## What exists
- `routes/rectify/[id]/questions/+page.svelte` mounts `lib/rectify/questions/QuestionsScreen.svelte` (props `store`, `run`, `today` default to the two stores in context; `data-screen="questions"`, the card has `data-question=<id>`).
- Screen: `Meter` (before/after) on top; `LowInputNote` when `low_input.state` is not `ok` (state in words, what is not set, the bounding questions as buttons, link to Set-up); one `QuestionCard`; the other suggested questions (up to 4) as buttons; the records group "What would settle it" (`result.settle`) with an "I have a document" link on the card that moves focus to it.
- Card: pack text, "Why this is asked" always visible (the pack's `why`, plus "Feasible time now: A. Expected after an answer: about B." from `NextQuestion.from/to_expected`, with the existing `app:rectify-feasible` Hint), pack `help` behind a disclosure, inputs by value kind (`AnswerFields.svelte`: all 14 kinds), rounding (clock, date range; an event derives its own), confidence, Save answer, Skip / I don't know / Prefer not to say.
- `questions.ts` is the pure part: `nextKey` (plain `id`, repeatable `id#1..n`, cleared reopens), `suggestedOf`, `documentsOf`, `boundingOf`, `valueFrom`/`inputFrom` (validates with `AnswerValue`/`AnswerInput` from core, so the screen refuses what the server would).
- Catalogs `rectify.q.*` in en and zh-CN, zh-TW generated. Option, sign, animal, event and category labels are ICU `select` messages; weekday names come from `Intl`.

## Behaviour worth knowing
- An answer saves through the case store at once; the screen moves to the next open suggestion without waiting for the next search, and focus goes to the new heading (never on first load).
- No result (running, failed, blocked) falls back to the pack's hard questions in pack order, with a note; answers stay editable. A result that is not for today's answers shows "suggestions come from an earlier set of answers".
- Skip and the other two write the state to `answers`; the question also stays hidden for the rest of the visit (so a repeatable question is not offered again at once). After a reload the engine decides.
- Defaults: a record starts at certain and the exact rounding; any other question at "I think so" and a middle rounding (15 min, month). No select is pre-chosen.

## Tests (all green)
`questions.test.ts` 12 (keys, suggestions, every value kind, event dates, defaults), `questions.svelte.test.ts` 36 (engine order, why text, zh-CN, answer payloads, focus, leave states, repeatable events, records, low input in three states, no result, earlier-answers note, trimmed, no pack, load error, axe in en and zh-CN and on five forms). Whole `src/lib/rectify`, `src/routes/rectify`, `src/lib/i18n`, `src/lib/help`: 535 pass. Web `svelte-check` 0 errors 0 warnings, Biome on my paths, `guard`, `portability`, `i18n:zh-tw --check`, core `boundary.test.ts` (P2 lint over my catalogs). Mutation-checked: `nextKey` counting only `answered` fails its test.

## Not done / not measured
- Real browser at 390 px, WebKit, a screen reader: jsdom and axe only. T1 and T2 cover them.
- The whole-span offer for `no_range` is U3's (RunPanel); this screen links to Set-up. Undo and Clear of an answer are U6's (Review).
- Soft questions use the same card (event form); nothing is offered unless the engine proposes them (soft on).
- `routes/rectify/rectify.test.ts` had a `questions` stub row; another brief rewrote that file meanwhile and no row is left, so I did not commit it.

## Contract changes needed
None.

## Open questions
Owner: is "I think so" the right default confidence for a remembered fact (a wrong "certain" can remove the true time)? It is one line in `defaultsOf`.
