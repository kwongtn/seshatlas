# Web and server status, M8.0 "Switch and (i)"

Decision record: [ADR-0078](../adr/0078-beginner-mode-switch-and-hint.md). Plan: `docs/ideas/m8-beginner-mode.md` (sections 1, 3, 5, 7). Built 2026-11-08. SPEC.md, README.md, `schemas/` and
`packages/packs` were not touched. M8 as a whole is NOT done: only the M8.0 row.

## What I built

- **Settings document** (`packages/core/src/domain/settings.ts`): optional `beginner_mode` (boolean) and `help_asked_at` (RFC 3339 instant). Default off and never asked. The server routes needed no
  change: `PUT /api/settings` already keeps a top-level key a client leaves out, because it walks `SettingsInput.shape`. Tests: `apps/server/src/settings/beginner-mode.test.ts` (read, write, a client
  that omits them, off again without forgetting the question, a document stored before they existed, a wrong type is 422).
- **`apps/web/src/lib/help/`**: `beginner.svelte.ts` (the one `beginner.set(on)`: saves, announces through the toast host, reports a failure), `Hint.svelte` (the toggletip), `resolve.ts`
  (`resolveTerm` and `termTiers`), `HintMarkdown.svelte` (the Markdown subset), `FirstRunQuestion.svelte` and `firstRun.svelte.ts`.
- **Settings > Help and learning** (`lib/settings/HelpSection.svelte`): the Switch plus one line, and, only while the mode is on, "Try one: Bundle (i) Redaction (i)" (see decision 1 below).
- **Header toggle** in both clusters of `AppShell.svelte` (the sidebar and the phone top bar), an `IconButton` with `pressed`, a new `lightbulb` icon (not `info`).
- **First-run question** at the end of setup (the layout shows it instead of the app until it is answered; two buttons "Yes, turn it on" / "No, keep it off", same variant, none preselected).
- **Catalogs:** the lazy area `help` (`en`, `zh-CN`, generated `zh-TW`) with five app terms and the popover's words; eager strings in `common` (`beginner.*`), `shell` (`setup.help.*`) and `settings`
  (`settings.help.*`). zh-TW came from `corepack pnpm i18n:zh-tw` (`--check` is green). One loader change: `zh-TW/help.ts` is kept out of the glob that loads every zh-TW area with the
  locale (`LAZY_ZH_TW`), so a Traditional reader with the mode off fetches nothing either.
- **Demo** in `lib/design/Gallery.svelte` (`/design`, development only): the switch, five (i), an unknown term (draws nothing), a `label` override.

## Tests (all green on 2026-11-08)

- Server: `src/settings/beginner-mode.test.ts`, 6 tests; `src/settings` 4 files, 22 tests.
- Web unit (vitest, jsdom): `help/Hint.svelte.test.ts` 18 (off draws nothing and the area is never loaded; unknown term draws nothing; name, `data-hint`, no `title`; click, Enter, Space, Esc, click
  outside; hover and focus do not open; one open at a time; the status region; More and the body as elements; Close; `label`; zh-CN; `lang`; axe closed and open; mode switched off while open;
  placement below, flipped above, clamped left), `help/resolve.test.ts` 6, `help/HintMarkdown.svelte.test.ts` 3, `settings/HelpSection.svelte.test.ts` 5, `routes/layout.svelte.test.ts` +4 (the question, "yes",
  a failed save, the header toggle), `i18n/help-area.test.ts` 3. Whole-repo vitest on 2026-11-08 (after everything above): 288 files and 5137 tests passed; 3 tests failed, all in `packages/cli` (`data.test.ts` x2, `validate.test.ts` x1: "Cannot determine
  intended module format because both 'require' and top-level await are present") while another agent's uncommitted guide-pack validators were in `packages/core/src/packs/*.generated.ts`. That is not
  M8.0 code. `corepack pnpm check` itself stops earlier, at `biome check .`, on the untracked `graphify-out/` and `apps/graphify-out/` JSON; Biome on everything else is clean, and the guard, the portability
  check, `schemas:check`, `i18n:zh-tw --check` and the typecheck of every package pass.
  jsdom has no Popover API: `src/test/popover.ts` stands in for it (a click on a `popovertarget` button, `auto` closes the others, Esc, light dismiss, `toggle` events).
- Browser (Playwright, Chromium): `e2e/tests/m80-beginner-hint.spec.ts`, 16 tests: the switch and the header toggle in step, announced, remembered, and keyboard-only; zero `[data-hint]` on 10 routes and
  zero requests for the built help chunks with the mode off, requested when on, gone again off, and none after a reload; the density budget (8 at 1280 px, 6 at 390 px) with the mode on; Enter and Space,
  Esc, hover and focus do nothing, focus stays, no layout shift, the status region; Tab into the popover, Esc from inside returns to the button, one open at a time, light dismiss; the popover inside the
  window, clear of the button, flipped above near the bottom; forced-colors edges; reduced motion and fade-only; axe closed, open, with More, dark, phone, and in Chinese; touch at 390 px (tap, 44 px
  target, bottom-pinned sheet, Close, light dismiss, the header toggle target); the first-run question once, "yes" and "no", never asked again, an existing install not asked. It ran three times in a row
  (`--repeat-each=3`) without a failure. The earlier `auth`, `a11y` and `mirror` specs pass with the extra step (`answerFirstRun` in `e2e/harness/ui.ts`; `a11y.spec.ts` also checks the question in light and dark).

## What I did not do, or could not check

- **No screen reader** (VoiceOver, NVDA, TalkBack) was available. The pattern follows the plan (a button with `aria-expanded`/`aria-controls`, focus stays, a `role="status"` region receives the text),
  but how each reader announces it is UNVERIFIED. This is the plan's own open item: it needs a real pass before M8 is called done.
- Only Chromium was run (not `E2E_WEBKIT=1`). The Popover API is baseline in Safari 17+ and Firefox 125+, but I did not watch it there; `pointer: coarse` was checked only through Playwright's touch
  emulation, not on a real phone.
- The page was looked at in screenshots (light, dark, 390 px) by me, not by the owner.
- Not built (as briefed): the `guide` pack kind (M8.1; the SPEC text is another agent's), the 118 app terms on their screens (M8.2), tradition glossaries, backgrounds, the glossary page, anything in
  the chart SVGs. The density budget is only counted by an e2e test over the 10 main routes; there are no other (i) to count yet.

## Decisions the orchestrator (or the owner) must make

1. **Where the live (i) is.** `/design` is development-only, so the production build that the e2e suite serves has no Hint on any route. To test it for real I added one line to the Settings section,
   shown only while the mode is on: "Try one: Bundle (i) Redaction (i)". It also shows a newcomer what an (i) looks like. The brief said "one Switch plus one line"; this is a second, conditional line.
   Remove it (and move those tests to a Vite dev server) if the owner would rather not have it; M8.2 will add real placements and the line can go then.
2. **A reload between setup and the answer** loses the question for good (it is only asked in the setup flow, and `help_asked_at` is only written by the answer). I chose this over asking existing
   installs or any later screen, as the plan says "no change for existing installs". If the owner wants it asked on the first screen after login for installs with no `help_asked_at`, that would also
   ask every existing install: not done.
3. **The popover has a Close button** (not in the plan): Esc is not available to touch and some screen-reader users, and the sheet on a phone is a large target to dismiss by tapping outside only.
4. **`from` on a resolved term** is shown as "From the app." followed by "Explains a term, not a reading of your cards." (two keys, `help.from` and `help.footer`), so M8.1 can show "From the guide:
   {name}" with no component change. The plan's footer text said "From the guide: {name}. This explains a term. It is not a reading of your cards."; I used the shorter wording the brief gave for `help.footer`.
5. **zh-CN wording** for the five terms is mine (导出内容, 脱敏, 权限, 待确认, 导出记录, matching the existing catalogs); zh-TW is generated. They belong in `docs/WORDING-REVIEW.md` when the owner next reads it
   (not edited here: it is an owner document).
6. **Release gate for the plan's open item:** a real VoiceOver, NVDA and TalkBack pass, and a look in WebKit and Firefox, before M8 is called done.

## Files to review

`packages/core/src/domain/settings.ts`; `apps/web/src/lib/help/*`; `apps/web/src/lib/settings/HelpSection.svelte`; `apps/web/src/lib/shell/{AppShell,Setup}.svelte`; `apps/web/src/routes/+layout.svelte`;
`apps/web/src/lib/i18n/{catalogs.ts,index.svelte.ts,en/help.ts,zh-CN/help.ts}`; `apps/web/src/test/popover.ts`; `e2e/tests/m80-beginner-hint.spec.ts`; `e2e/harness/ui.ts`;
`docs/adr/0078-beginner-mode-switch-and-hint.md`; the M8 row of `docs/IMPLEMENTATION.md`; item 35 of `docs/TRYING-IT-OUT.md`.
