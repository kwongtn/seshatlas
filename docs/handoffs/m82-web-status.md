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
| 2 | Method panels, charts tabs and Settings > Charts (app concepts) | no terms: every candidate is already explained on screen (see the drop list) |
| 3 | Statistics, people | committed (5 statistics terms, 1 roles term on the person page) |
| 4 | The LLM loop: export, composer, paste, write, compare, predictions, open loops | committed (tokens, template, trailer, open loop, calendar feed, follow-up written; export page 5 (i), paste 1, open loops 2). `follow-up` is placed with group 7 |
| 5 | Connected apps, consent, permissions, pending, audit | committed (mcp, redirect address, risk level; scope and pending placed; audit log has no (i)) |
| 6 | Backups, data, packs, trash, sessions, ICS, Settings | committed (age encryption, mirror, calendar feed and token size limit on Settings = 6 (i) with the two of M8.0; Settings > Packs and trash have none) |
| 7 | Shell, search, timeline | committed (search matching, tags, saved filter; `follow-up` placed on the statistics quality section; Home and About have none) |

## Counts

Filled in at the end (terms written, placements, dropped).

## Dropped from the inventory (and why)

- `draft`: the wizard says in visible text that an entry is kept on this device until saved (`wizard.draftNote`).
- `extra card`: the step's own hint (`wizard.extrasHint`) already says what an extra card is.
- `mentions` on the wizard: `mention.help` says "Type @ to mention a person or thing".
- `snap`, `bands`, `degrees`: folded into one term `orientation` (the dial's own labels carry the verbs).
- `card language`: Settings > Card language has a lead and a hint that say it.
- `significator`, `clarifier`, `jumper`, `reversed/upright`: tradition terms (G), left to the guide packs of M8.3.
- Method panels (Grand Tableau facts, I Ching cast): `facts.lead` and `cast.derived` already say "derived from the cards you recorded, not an interpretation"; the tradition words are G.
- Chart tabs and Settings > Charts (`school`, `Not set`, `chart-data pack`, orbs, options used, chart language, style): `charts.set.schoolHint`, `charts.set.explicitNote`,
  `charts.set.packInUse`, `charts.lead`, `charts.style.lead` say each of them in visible text. The star, palace, house and aspect terms are G (M8.4).
- People: aliases, client, pseudonym, privacy class, relationship, stories, "what has left", "in exports", birth time known, 闰月: every field has its own hint or lead.
- Statistics: `recurring` (the rule is printed under the heading), `multiple comparisons` (the caveat is printed; it is in the body of `p-value`), `heatmap`, `balance`, `quality` (leads).
- The LLM loop: `variant` (its hint line is printed under the control), `horizon` (the time-frame field has its hint), `channel` (never shown as a word on any screen), `block` and `variable`
  (the composer's lead and `composer.variablesHint` define them; `block` is in the body of `template`), the context toggles (the section is headed "What to include" and the preview shows the result),
  `pending/accepted` (the `interpretation` and `pending` texts; the status badge says it).
- Connected apps: `step-up`, `permission request` (`mcp.req.lead` says it), `loopback` (a visible warning on the consent screen says it), `OAuth consent` (the screen's lead), `local token`,
  `rate limit`, `clients`, `how people appear` (each has its hint), `tool call` and the audit log (`mcp.audit.lead` and `mcp.audit.noContent` say what is and is not recorded).
- Backups and data: `backup` (the lead says what is in one and to keep another copy), `trash` and `purge` (the lead and the purge dialog say what stays and what goes; nothing leaves the trash on its own),
  `sessions` (the lead), `nightly job`, `pack import` and the import report (Settings > Packs is M8.1b's), `share_pack` (an export policy field of a pack, not shown on any screen).
- Shell, search, timeline: `offline` (the banner says what still works and what needs a connection), `heatmap` (its hint line and Fewer/More legend), `open loop` (placed on Open loops), `streak` (a setting with a hint),
  Home and About (every line is a plain sentence).
- `private` pack badge: what a private pack changes could not be verified in the code, so it has no text.

## Not verified

No screen reader. See ADR-0078 and the m80 status file.
