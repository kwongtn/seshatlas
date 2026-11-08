# ADR-0086: Guide backgrounds in the web (M8.5, the UI half)

Status: accepted, 2026-11-08. The web half of the M8.5 row of `docs/ideas/m8-beginner-mode.md` (sections 3.5, 5, 7): the section that shows a guide pack's BACKGROUND entries (history and sources). The
contract is SPEC 6.10 and Appendix A.14; the server already merges the entries into `GET /api/guides/scopes/:scope` (`background: MergedEntry[]`, [ADR-0079](0079-guide-pack-kind.md)); the guide store is
[ADR-0081](0081-guides-in-the-web.md); the placement and density rules are [ADR-0080](0080-app-help-terms.md) and [ADR-0084](0084-tradition-hints.md). The built-in entries are written by other agents in
`packages/packs/guides/`; this change touches none of them. SPEC.md, README.md, `schemas/`, core and the server were not touched.

## What shipped

`lib/help/Background.svelte`, one component, mounted on seven screens. Props: `scope` (the guide scope of the thing), `target` (one target `{ kind, ... }` or a list), `level` (the heading level, 2 on a page, 3
inside a section; the entries are one lower), `subject` (`cards`, the default, or `chart`: what the line says this is not a reading of) and `positionName` (the name printed above a position's entry).

- **Off means off.** With Beginner mode off it draws nothing and asks for nothing (its one effect returns first). With the mode on it asks the guide store for the view of its scope (`guides.loadScope`),
  which an (i) of the same scope shares, so a page asks once. It draws nothing until the view is there and nothing when no entry is about the target (the server leaves out what no guide has).
- **Shape.** A `<section aria-labelledby>` (a region named "Background") holding the heading and a closed `<details>`. **The heading is outside the `<details>`**: a heading inside a `<summary>` is flattened by
  some screen readers (a summary is a button), and a `<summary>` cannot sit inside a heading. The summary's own text is the line "History and sources. Not a reading of your cards." (on a chart: "... of your
  chart."), so the closed section says what is in it and its name does not change with its state.
- **An entry** shows: its title as a heading one level under "Background"; the `kind` as a plain word (History, Provenance, Culture, Iconography, Etymology, Method); the certainty as a badge with an
  icon and words ("Well documented", "Traditional account", "Disputed", "Origin unknown": a tick, a history icon, an alert triangle, a magnifier; the badge is warning-toned only for Disputed and the
  words carry the meaning without it); the body through `HintMarkdown` (the Markdown subset, no `{@html}`); the sources as a list named "Sources" (the cite as written, an `https` url as a link with
  `rel="noopener noreferrer"` and `target="_blank"` and "(accessed DATE)" as text, a quote in a `<blockquote>` with "Quotation (licence: ...)"); the review as the existing `Badge` ("Draft, not yet reviewed",
  "Reviewed by NAME", nothing without a `review`, SPEC 6.10); and "From the guide: NAME." The keys of the Glossary are reused for the review words, the "Sources" label and the guide line.
- **`lang`.** The title, body, cites and quotes carry `lang` when the text is not in the interface language (`textLang`, as the Glossary): `zh-Hant` for a converted Simplified text, the file's locale when it
  differs. The labels and badges are interface text and carry none.
- **Order and chance.** Entries are in the order of the targets given, then the order of the guide. Nothing is picked, shuffled or rotated (P1).
- **Closed state resets** when the target changes (a `{#key}` on the targets), so a person who opened one card's background does not meet an open one on the next card.
- **The Markdown reader** (and the lexer behind it) is fetched once there is an entry to read, not with every page that could have one (as `Hint` does).
- **Strings** live in the `guides` catalog area (`background.*`, en, zh-CN, zh-TW), which `loadScope` already fetches, so no new request exists. The zh-TW file is generated; one per-key override
  (`overrides.ts`: Iconography is 圖像, not 影像 "footage") keeps the Taiwan wording right. The conversion table did not change for these strings.

## Where it is mounted

| Screen | Scope | Target | Level | Place |
|---|---|---|---|---|
| Card page | canonical key prefix of the card (`tarot`, `lenormand`, ...); a card with no canonical key has none | the card (`{ card, deck, key }`), and the `term` of the group it sits in (`tarot:major-arcana` for a major arcana card, `tarot:suit` for a suit card; `playing-cards:suit`) | 2 | under the Meaning section, before "Your own meaning"; **never inside Meaning** |
| Deck page | `deck.system` | the deck, and the group terms the page shows (the major arcana group, the suit groups) | 2 | after the facts and wording panel, before the card groups |
| Spread page | `spreads` | the spread, then each of its positions (a position's entry is named by the position's label) | 2 | under the positions table |
| Method page (Library > Methods; only I Ching has one) | the method's `adapter` | `{ method, id }` of the pack | 2 | after the wording panel, above the table |
| Wizard card panel (`CurrentCard`) | `deck.system` | the card | 3 | at the end of the panel's body, closed |
| Person page, chart tab (紫微斗数, 八字, Western) | the provider id (`ziwei`, `bazi`, `western-astrology`) | the method pack that new charts use (`activeMethodRef`: the person's choice, else the built-in) | 3 | below the chart picture, before print and save; `subject="chart"` |

**Group terms.** An entry can target a `term` (SPEC 6.10). The merged view keys an entry by its exact target, so a term entry shows only where the page asks for that term. The page asks for the terms it already
names through the closed table of ADR-0084 (`DECK_TERMS`): a deck page for its major-arcana and first-suit terms, a card page for its own group. No new table, nothing chosen by chance. A term entry that no page
asks for (any term outside that table) is not shown anywhere in the web yet; the Glossary page does not show backgrounds either.

**Chart methods: the chart tab, not Settings.** None of 紫微斗数, 八字 and Western has a page of its own (Library > Methods links only the I Ching table). The brief allowed the chart tab or Settings > Charts,
whichever is the lesser change. The chart tab was chosen: the tab already holds the method list (`loadMethods`) and the active pack's ref, so it is one mount, and it is where a learner is looking at the
chart. In Settings the same mount would be three (one per fieldset) inside a form that is already long. A chart tab shows the entries of the pack that new charts are drawn with, as the Options-used line does.

**Lenormand, runes, playing cards.** They have no method pack (only decks and spreads), so there is no `method` target to write for them; their backgrounds are deck, card, spread and term entries, which have
their pages. The method page exists for any method pack id but its table only for the I Ching; the other adapters show the page's own "no table" message and, with an entry, the Background.

## Rules as applied

- **P2.** The text is the guide's, shown as written, with its sources and the guide named. The only words the app adds are labels: "Background", the line, the kind, the certainty, the review and the sources
  label. None says what a card or chart means for the person.
- **P7.** Nothing here writes to a bundle, an export, a statistic or an MCP response; it reads the guide store's view and keeps no record of which entry was opened.
- **P1.** No random, rotating or "did you know" entry. **WCAG 2.2 AA:** native `<details>` (keyboard: Enter and Space on the summary, focus stays), a 44 px summary, a visible chevron that is not the only cue
  (the open state is announced natively), no motion past a rotate that stops under `prefers-reduced-motion`, a forced-colors border, links `rel="noopener noreferrer"`, `lang` on foreign text.
- **Density budget (ADR-0080).** A Background is a section, not an (i): it adds none to a route's count. It is closed, one line tall, so it does not push the page's task off screen.

## Tests

- `lib/help/Background.svelte.test.ts` (12): nothing and no request with the mode off; nothing, and the scope asked for only, when no entry matches; closed disclosure under a level-2 heading with the line as
  the summary; the summary is reachable and toggles; level 3 gives h3 and h4; the four certainties in words with four different icons and the kinds; Markdown, no raw HTML, sources, the https link with
  `rel`, a plain `http` address not linked, the quotation with its licence, the guide named; draft, reviewed and no badge; several targets and a position's name; the chart line; Chinese words and the
  `lang` of three entries; axe closed and open.
- `e2e/tests/m85-backgrounds.spec.ts` (19, with `e2e/harness/m85.ts`): four fixture guides imported through the real import route and chosen for their scopes (tarot with deck, card and term entries in en and
  zh-CN; spreads with a spread and a position entry; an I Ching guide with a Chinese file only; a 紫微 method entry). Mode on: the card, deck, spread and method pages each show a closed section under an h2
  that opens with Enter and closes with Space with focus kept, and ask for each scope once; the deck page shows kind, certainty with an icon, draft badge, Markdown, sources, the link's `rel`, the access date,
  the quotation and licence, and the guide; the card page shows its own entry with the reviewed badge, the group term only for a card of that group; the spread page names a position; a Chinese-only guide marks
  its text `lang="zh-CN"` in an English interface; the wizard's panel (h3, closed, controls still there); the chart tab (below the picture, "Not a reading of your chart."); the Meaning panel's text is identical
  with the mode on and off and holds no Background. Mode off: no section on any page, the wizard or a chart, and not one `/api/guides` request; the header switch adds and removes it without a reload.
  zh-CN and zh-TW: the words, the draft and certainty badges, the guide line, `html lang`, and the title's `lang` (none in zh-CN, `zh-Hant` in zh-TW). Axe (serious and critical) closed and open on the six places in
  light, dark, 390 px (with the section inside the screen) and forced colors.
- The off-mode sweeps of `m80`, `m81` and `m83` now count `[data-hint], [data-background]`.

## Not verified, and findings

- **No screen reader** (VoiceOver, NVDA, TalkBack) was run: how the region, the closed disclosure whose summary is the line, the "Sources" list label and the badges are announced is unverified. Only Chromium ran.
- **Contrast in forced colors** is not measured (axe cannot); the rule is judged in light and dark. The pictures were looked at once (deck page, wide and 390 px).
- **Existing overflow, not caused by this change:** at 390 px the spread page scrolls the whole page sideways (the positions table, 542 px) and the hexagram table page does with the mode on (447 px, with
  no guide installed). The section itself fits (the test checks it).
- **Real content.** Everything above was run against fixtures. The first built-in entries (other agents) are not here yet; their targets must be pack ids the server has (`rws-1909`, `horseshoe-7`, `iching`,
  `ziwei-default`), and a `method` entry shows only for the pack new charts use, so an entry written for the built-in 紫微 pack is not shown to a person who chose another 紫微 pack.
- **A card with no canonical key** (a custom deck of no known system) has no Background on its card page: the page does not hold the deck's `system`. The deck page and the wizard do.

## Alternatives rejected

- **Heading inside the summary** (the closest reading of the plan): flattened by some screen readers, see above.
- **A `Background` that loads the guide list first** (as `ensure` does for a term): a scope is known from the page's own data, so the list call is not needed.
- **A mount in Settings > Charts as well:** a second place for the same text, in a form; not asked for once the chart tab holds it.
