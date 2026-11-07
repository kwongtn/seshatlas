# Web status, M8.2 "App help (tier U)"

Decision record: [ADR-0080](../adr/0080-app-help-terms.md). **M8.2 is built (2026-11-08): all seven groups are committed.** Plan: `docs/ideas/m8-beginner-mode.md` (sections 2, 3.2, 3.3, 5, 7). Builds on
[ADR-0078](../adr/0078-beginner-mode-switch-and-hint.md) and `docs/handoffs/m80-web-status.md`. SPEC.md, README.md, `schemas/`, `packages/core`, `apps/server`, `resolve.ts` and
Settings > Packs were not touched (M8.1 owns them). M8 as a whole is NOT done.

**To add a term later:** an entry in both `apps/web/src/lib/i18n/{en,zh-CN}/help.ts` (zh-TW is generated: `corepack pnpm i18n:zh-tw`), a `<Hint term="app:...">` or a `help` prop on the screen, and a row in the
`routes()` table of `e2e/tests/m82-app-help.spec.ts`. The source scan `apps/web/src/lib/help/app-terms.test.ts` fails on a term nobody placed (list it in `UNPLACED` with a reason) and on an id with no text.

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

- **35 terms written** in `en` and `zh-CN` (zh-TW generated): 31 with a "More" body. Five were M8.0's (bundle, redaction, scope, pending, export record), three of them rewritten against the code.
  The plan's estimate was about 118; the rest were dropped (list below), most of them because the screen already says it in visible text.
- **45 placements on 27 routes**; 21 routes carry at least one. Budget (8 at 1280 px, 6 at 390 px) holds everywhere; Settings, Statistics and the export page are at 6.
- Tests: web unit 9 in `components/help-prop.svelte.test.ts`, 4 in `help/app-terms.test.ts`, the Hint tests adjusted (the Markdown reader now loads when a body opens); e2e `m82-app-help.spec.ts` 5 tests
  (budget wide and narrow, every (i) opens, zh-CN, zh-TW, axe wide and narrow) and `m82-app-help-mcp.spec.ts` 3 tests, over 27 routes with data (a real app that connected, proposed text and was refused).

## Placements per route (1280 px; 390 px is the same)

| Route | (i) | Terms |
|---|---|---|
| New reading | 2 | method, tags |
| Edit reading (a card in focus) | 2 | orientation, tags |
| Reading | 4 | interpretation, prediction, revision, calendar and sky |
| Export | 6 | bundle, template, reading roles, redaction, tokens, export record |
| Paste | 1 | trailer |
| Open loops | 2 | open loop, calendar feed |
| Card | 1 | where a meaning comes from |
| Library (Decks, Spreads) / Methods tab | 1 / 1 | pack / method |
| Deck | 2 | orientation, licence |
| Spread | 1 | can stack |
| Statistics | 6 | pool, expected count, ratio, p-value, n, follow-up |
| Person | 1 | querent, reader, mentioned |
| Timeline | 1 | saved filter |
| Search | 1 | how search matches |
| Settings | 6 | bundle and redaction (the M8.0 "Try one" line), tokens, calendar feed, mirror, age encryption |
| Connected apps | 1 | MCP |
| Permissions | 2 | permission (scope), risk level |
| Pending (both tabs) | 1 | pending |
| Consent | 2 | redirect address, permission (scope) |
| Home, About, People, Audit log, Settings > Packs, Trash | 0 | nothing a screen leaves unexplained, or M8.1b's area |

## Findings and decisions for the orchestrator

1. **`IMPLEMENTATION.md`**: I edited the M8 row (M8.2 built) while M8.1a had an edit in the same row; M8.1a's commit `4c17d96` took the file with both, so the row is already committed.
2. **Settings > Help and learning still has the "Try one" line** (M8.0 decision 1): its two (i) are the fixture of the M8.0 browser tests (`beginnerOn`). They take two of the six places Settings has on a
   phone. M8.2 now has real placements, so the line could go; that means moving those tests to the export page, which I did not do (it is the owner's call, and the tests are M8.0's).
3. **`Hint` loads its Markdown reader lazily** (a dynamic import when "More" opens). Without it, `Field` and `Page` importing `Hint` put the 54 KB Markdown library into the root layout for everyone.
4. **A finding outside this slice:** on a phone with an item pending, axe reports `label-content-name-mismatch` (serious) on the top bar's Pending link (`.pending-link` in `AppShell.svelte`). I saw it
   on the connected-apps screens at 390 px with an (i) open and did not run it without; the MCP spec checks axe at 1280 px only and says why.
5. **`app:scope` is now titled "Permission (scope)"** because every screen says permission; `Hint.svelte.test.ts` was adjusted.
6. Another agent's M8.1 work was in the tree while I worked (`settings.ts` catalogs, `packs/*`); I did not commit any of it. `corepack pnpm typecheck` of the web app is clean.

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

- **No screen reader** (VoiceOver, NVDA, TalkBack): how each announces the toggletip is still ADR-0078's open item. A (i) inside a column header lengthens that header's name ("Can stack About Can stack"
  when a reader says it for every cell); axe cannot judge that and I could not listen to it.
- Only Chromium. WebKit and Firefox were not run (`E2E_WEBKIT=1`).
- The Chinese texts were written by an agent from the meaning, not by a native reviewer; they are in `docs/WORDING-REVIEW.md` (new section at the end). zh-TW is generated and was not read.
- The layout was looked at in screenshots (the reading page, statistics at 390 px) by me. Settings, Export and the consent screen were counted and axe-checked but not looked at.
- The mobile top bar pending-link finding above was not isolated from the (i).
