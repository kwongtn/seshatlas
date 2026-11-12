# MRE B3 status: Candidates ordered by support (MRE.6)

Done 2026-11-12, on the owner decision of the same day (contract 16: events are first-class and stay rank-only). Commit scope `feat(web): MRE candidates ordered by support with per-rule lines (MRE.6 B3)`. SPEC.md, README.md, `types.ts`, `api.ts`, `SoftPanel.svelte`, `SoftToggle.svelte` untouched.

## What exists
- `candidates/support.ts` (pure): `withSupport` (the soft counts laid on the hard windows by id: one set, whatever the order), `sortWindows` (support = highest share held of tried, ties by time, SO6's `rankWindows`; time = the engine's order), `standing` (best window, ties, the lowest and highest share of its twelve shifted copies, SO6's `controlTally`), `ruleGroups` / `applicable` / `ruleState`.
- `CandidatesScreen`: once counts exist the list is sorted by support with a labelled radio group "By support / By time" (the shared `Segmented`, arrow keys), remembered in `localStorage` through `lib/storage.ts` (try/catch inside). Above the list: "N windows. Highest support: <label>, rules held k of n tried; windows of the same width shifted in steps of 20 minutes held between a of n and b of n.", then "Above the control" or "Not above the control: ... in x of y cases", the hold-out sentence (SO6's words, "Not tested" when null), and "Rule of pack X. Techniques not validated." Counts from an older setting are named. Ties for the top all carry the badge; when every window ties no window does and the sentence says so.
- `WindowRow`: text badge "Highest support", "Rules held: k of n tried", and `soft/RuleLines.svelte` (disclosure "Rules for this window"): per dated event (pack question text and the date as entered) each rule of the ticked techniques that lists its category: `Rule of pack "X" (source Y): held | not held | counted`, technique and rule label on the line above. A gender-named rule is listed only for a window with that gender.
- No dated event: a plain note with a link to `/rectify/<id>/events`; dated events but soft off: a note with a link to Set-up. No sort control without counts.
- Strings: `rectify.cand.sort|support|rules|events.*` in en, zh-CN, generated zh-TW (the hold-out and caveat sentences reuse `rectify.soft.*`).

## Tests
`support.test.ts` 13 (pure), `support.svelte.test.ts` 19 (order and keyboard, memory and blocked storage, same set soft on/off, headline numbers, badge, above and not above the control, hold-out, ties, older counts, rule lines held / not held / counted, the two notes, axe in three states, zh-CN). Mutation-checked (sort left in time order fails 8). E2E `mre-support.spec.ts` 4 in Chromium, run twice, 8 of 8: headline, badge, switch, windows unchanged against a case without events, memory after reload, disclosure lines, link, 390 px no sideways scroll. Web `svelte-check` clean on my files; Biome, `i18n:zh-tw --check`, `boundary.test.ts` (P2 lint) green. Not run: WebKit, Firefox.

## Contract changes needed (answers SW's open question only in part)
The result holds one count per window, not per rule, so a line says `held` or `not held` only when the count decides it (every listed rule was tried and none held, or all held) and `counted` otherwise. Proposal, additive and optional, in `TimeWindow.support` (types.ts) and filled by `scoreWindow` / `runSoftStage` (SO5):
```ts
rules: z.array(z.strictObject({
  answer: AnswerKey, technique: TechniqueId, rule: RuleId,
  held: z.int().min(0),   // variants of the window in which the rule held
  tried: z.int().min(0),  // variants in which it was tried (0: no place, no chart, event before birth)
})).max(1000).optional(),
```
Size: events x rules x windows (4 events, 2 techniques: about 20 entries per window). The web then drops `ruleState` and words `held === tried` as held, `held === 0` as not held, else "held in h of t variants". Parity tests and `input_hash` unchanged (support is output).

## Notes for others
- The old "Support by window" list in `SoftPanel` still ranks the windows a second time (with the control tables); the Candidates list now carries the order, so the panel's list could shrink to the tables.
- B2's auto-enable is in the tree: a case with dated events now shows soft on, so the e2e takes its baseline from a case without events (same windows, SW).
- `mre-soft.spec.ts` still names `rectification-soft` (PK note); not touched.
