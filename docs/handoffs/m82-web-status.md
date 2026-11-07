# Web status, M8.2 "App help (tier U)"

Decision record: [ADR-0080](../adr/0080-app-help-terms.md) (written at the end). Plan: `docs/ideas/m8-beginner-mode.md` (sections 2, 3.2, 3.3, 5, 7). Builds on
[ADR-0078](../adr/0078-beginner-mode-switch-and-hint.md) and `docs/handoffs/m80-web-status.md`. SPEC.md, README.md, `schemas/`, `packages/core`, `apps/server`, `resolve.ts` and
Settings > Packs were not touched (M8.1 owns them). M8 as a whole is NOT done.

**If you are resuming this work:** read "Groups" below. A group is done when its row says "committed". The catalogs are `apps/web/src/lib/i18n/{en,zh-CN}/help.ts` (zh-TW is generated: `corepack pnpm i18n:zh-tw`).
The source scan `apps/web/src/lib/help/app-terms.test.ts` lists terms that are written but not placed yet (`UNPLACED`); the e2e `e2e/tests/m82-app-help.spec.ts` has one `routes()` table
that grows with each group.

## Groups (inventory areas, in order)

| Group | Areas | State |
|---|---|---|
| 1 | Reading wizard, reading page, card page, library, deck, spread | committed |
| 2 | Method panels, charts tabs and Settings > Charts (app concepts) | todo |
| 3 | Statistics, people | todo |
| 4 | The LLM loop: export, composer, paste, write, compare, predictions, open loops | todo |
| 5 | Connected apps, consent, permissions, pending, audit | todo |
| 6 | Backups, data, packs, trash, sessions, ICS, Settings | todo |
| 7 | Shell, search, timeline | todo |

## Counts

Filled in at the end (terms written, placements, dropped).

## Dropped from the inventory (and why)

- `draft`: the wizard says in visible text that an entry is kept on this device until saved (`wizard.draftNote`).
- `extra card`: the step's own hint (`wizard.extrasHint`) already says what an extra card is.
- `mentions` on the wizard: `mention.help` says "Type @ to mention a person or thing".
- `snap`, `bands`, `degrees`: folded into one term `orientation` (the dial's own labels carry the verbs).
- `card language`: Settings > Card language has a lead and a hint that say it.
- `significator`, `clarifier`, `jumper`, `reversed/upright`: tradition terms (G), left to the guide packs of M8.3.
- `private` pack badge: what a private pack changes could not be verified in the code, so it has no text.

## Not verified

No screen reader. See ADR-0078 and the m80 status file.
