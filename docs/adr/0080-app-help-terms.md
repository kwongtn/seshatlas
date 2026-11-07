# ADR-0080: App help terms and where they are placed (M8.2)

Status: accepted, 2026-11-08. Step M8.2 of `docs/ideas/m8-beginner-mode.md` (sections 2, 3.2, 3.3, 5, 7), on top of [ADR-0078](0078-beginner-mode-switch-and-hint.md). SPEC.md, README.md,
`schemas/`, `packages/core`, `apps/server`, `resolve.ts` and Settings > Packs were not touched (the guide pack kind is M8.1).

## What shipped

- **35 app terms** (tier U) in the lazy `help` catalog area, in `en` and `zh-CN`; zh-TW is generated (`corepack pnpm i18n:zh-tw`). 31 have a "More" body. Five came from M8.0 (bundle, redaction, scope, pending,
  export record); all five were checked against the code again and three were rewritten (scope is now titled "Permission (scope)" because the screens say permission).
- **45 placements on 27 routes**, 21 of which carry at least one (`docs/handoffs/m82-web-status.md` has the table). No route is over the plan's budget (8 at 1280 px, 6 at 390 px): the fullest are Settings, Statistics and the export page, at 6.
- Every claim was read from the code or the SPEC before it was written: the redaction levels (Settings hints), the token estimate and the trimming order (`bundle/render.ts`, `tokens.ts`), the trailer schema,
  the open-loop query (check-in dates past or within seven days), the calendar feed (a 30-minute event per open prediction, no prediction text), the default permission set (`context:read` only) and the risk of each
  scope (`oauth/scopes.ts`), what a revision is (`READING_CORE_FIELDS`), what the search matches (`search/fts.ts`), the statistics pool, expected count and p-value (`stats/frequency.ts`), what a backup holds and
  what the server knows of an age key (`backup/`).

## The patterns (so that a screen does not repeat the work)

| Where the (i) goes | How |
|---|---|
| Beside a field label | an optional `help` prop on `Field`, passed through `TextInput`, `TextArea`, `Select`, `TagInput`; rendered in the label row, next to the `<label>`, never inside it. Not drawn for a hidden label. |
| After a switch | `help` on `Switch`, outside the switch button. |
| At the end of a page's lead | `help` on `Page` (the lead is a plain paragraph, so the name of nothing changes). |
| Beside a settings section title | `help` on `SettingsSection`. |
| Beside a heading | `Titled`: the heading element stays alone and the (i) is its sibling, so the heading's name (and the name of a region it labels) is still its text. |
| In a table header | `DataTable` takes `{ label, help }` for a column; never in cells. |
| After a term in running text, a `dt` or a badge | a bare `<Hint>` (`dt`, the calendar panel title through `SkyPanel`'s `help`, the first `RiskBadge` through `help`). |

`Hint` now fetches its Markdown reader (and the lexer behind it) when a body is first opened. Without that, putting `Hint` in `Field` and `Page` pulled the Markdown library into the root layout for every
reader, Beginner mode or not.

## The rules as applied

- First occurrence per screen, not per row: a term shows once per route (an e2e assertion). In a table only the header; in a list (permissions) only the first badge.
- Nothing inside a `<label>`, an `<option>` or a `<legend>`. Where a control is a group (a fieldset), the term goes on a sibling heading or on the line below it, or is dropped.
- Nothing next to a form hint or lead that already says the same. This removed most of the inventory (below).
- Texts: `short` at most 200 characters, `body` at most 1200, in the Markdown subset; no `{` (the catalog is ICU); present tense; none of the words a unit test refuses (will, should, good, bad, strong,
  weak, predicts, signals, indicates, suggests, random, tip of the day). Each term explains the app. A sentence about a card, a chart or a person is out (P2); nothing is random or rotating (P1).
- The mode off draws nothing and fetches nothing (P7): unchanged from ADR-0078, and `Hint` is still the only thing that fetches the area.

## What was dropped from the inventory, and why

The plan counted about 118 app terms. 35 survive. The rest, in short (the status file has the per-screen list):

- **Already explained in visible text** (density rule 3), which is most of them: the Settings > Charts options (school, "Not set", chart-data pack, orbs, chart language), People (aliases, client,
  pseudonym, privacy class, consent, stories, "what has left", time known), the method panels' facts, the composer's variables and blocks, the bundle variant and context switches, the open-loop and
  follow-up dialogs, the apps' rate limit, clients, profile and local token, loopback, step-up requests, the audit log, trash and purge, sessions, backups, offline, the heatmap.
- **Tradition terms** (G): significator, clarifier, jumper, upright and reversed, the aett, the chart's stars and houses. They belong to the guide packs of M8.3 and M8.4.
- **Not shown on any screen**: `share_pack`, `channel`.
- **Folded into another term**: snap, bands and degrees into `orientation`; block into `template`; multiple comparisons into `p-value`; check-in into `prediction`.
- **Could not be verified**: what a private pack changes.

If the owner wants a dropped term back, the way is the same as for the 35: a `help.app.<id>` entry in both catalogs, a `<Hint>` or `help` prop, and a row in the e2e route table.

## Tests

- `lib/help/app-terms.test.ts`: a scan of the sources; every `app:<id>` a screen uses exists in English and Chinese (so a typo cannot ship a dead (i)), every catalog term is placed or listed as unplaced
  with a reason (none is), the length limits, and the P1 and P2 word check over all terms.
- `lib/components/help-prop.svelte.test.ts`: each place that carries a `help` (Field and its controls, Switch, Page, Titled, DataTable, SettingsSection, TagInput, RiskBadge) puts the (i) outside the name of
  what it sits beside, and draws nothing with the mode off or a hidden label.
- `e2e/tests/m82-app-help.spec.ts` and `m82-app-help-mcp.spec.ts` over 27 routes with data behind them (a real app that connected, proposed text and was refused): the density budget wide and narrow,
  every (i) opens with its text and Esc closes it, every (i) reads in zh-CN and zh-TW, axe with an (i) open on the busiest screens (wide and narrow). `m80-beginner-hint.spec.ts` (the mode off draws
  and fetches nothing) still passes.

## Not verified

No screen reader (VoiceOver, NVDA, TalkBack) was available: how each announces the toggletip is still the open item of ADR-0078. Only Chromium ran. The Chinese texts were written by an agent and are in
`docs/WORDING-REVIEW.md` for the owner. The page was looked at in screenshots by the agent, not by the owner.
