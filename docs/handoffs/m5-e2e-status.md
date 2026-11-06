# M5 e2e status (Playwright, Chromium)

Done 2026-11-05. Run one file: `corepack pnpm e2e tests/m5-<name>.spec.ts --project=chromium`. All green, each repeated 3 times with no flake.

| Spec | Covers |
|---|---|
| `m5-lenormand.spec.ts` | 3x3 box typed as `9h` (inset), `2` (number), `Ship` (name), `kh`, `28`; no orientation UI; optional significator (nothing named for you, then named); save; reading grid; Method facts panel (adjacent pairs, distance from the significator); export has `## Method facts`. Grand Tableau (36 cards) by keyboard paced at 60 wpm: **24.5 s** (asserted < 120 s). 9x4 grid at 390 px: no page-level sideways scroll, the grid scrolls inside its named region. |
| `m5-cards.spec.ts` | playing cards `7h`, `qs`, `joker red`; runes Merkstave (Shift+Enter) on Fehu, Gebo cannot flip and says why, no "Reversed: Gebo" button; faces show suit symbol + word, joker named; facts panel on both reading pages. |
| `m5-iching.spec.ts` | P1: nothing pre-selected, no "cast for me" control, Save disabled until technique + six lines; buttons for lines 1-2, keys 9 6 7 8 for the rest; live preview for `[7,8,9,6,7,8]` = 63 既济 -> 17 随, changing 3 and 4 marked in the figure's accessible name, trigram names; save; reading page: figure, 卦辞 and the two 爻辞 labelled as classical text, unchanged lines absent, nuclear hexagram 64 未济; bundle `## Method facts`; search by `hexagram 63`, `63`, `既济`, `随`; Library Methods tab, 64 rows, filter by `泰`, `6`, `flourishing`. |
| `m5-a11y.spec.ts` | axe (WCAG 2.2 AA) in en/zh-CN x light/dark over the wizard of each method (Lenormand GT, playing cards, runes, I Ching partial and complete), five reading pages, two export (composer) pages, Library methods and the hexagram table; I Ching entry by keyboard alone; 390 px no sideways scroll on all of them; regression test for the chooser bug below; `M5_SHOTS=<dir>` writes screenshots (1280 en light, 390 en light, 390 zh-CN dark; never committed). |
| `m5-privacy.spec.ts` | `@Mira Okafor` + alias in a Lenormand question, notes: UI export under pseudonymize has the pseudonym, `## Method facts` and no name; same for I Ching through preview and export API; an agent's pending text on an I Ching reading is absent from the reading JSON, facts, bundle, search (API and UI), MCP `get_reading` facts (P10) and shown only on `/pending`; a client's `@Name` on an I Ching reading: export refused in UI and API (`none` and `pseudonymize`), no export record. |

Helpers: `e2e/harness/m5.ts` (reading bodies, axe `serious`, `settled`, `fitsWidth`, `shotsDir`). Existing `speed.spec.ts` (7-card tarot: 24.7 s, < 60 s) and `m5-composer.spec.ts` still pass; `a11y.spec.ts`, `m3-journey.spec.ts`, `recording.spec.ts` also re-run after the fix below.

## Product bug fixed (regression test included)

**M5-E2E-0, critical axe `aria-required-children`, `CardChooser.svelte` (since M1, every method).** A query that matches no card left `<ul role="listbox">` holding only a `role="presentation"` message. Fix (2 lines): the list is a listbox (with its name) only when it has results; the "no match" message is a plain `<li>` (still shown, and still announced by the live region). Test: `m5-a11y.spec.ts` "a query that matches no card leaves no empty listbox behind". Web unit tests in `src/lib/reading` (125) and biome/svelte-check are green.

## Findings (all fixed 2026-11-05, web fix pass)

1. **M5-E2E-1, WCAG 2.5.3 Label in Name (axe `label-content-name-mismatch`): fixed.** Chooser tiles no longer carry an `aria-label`; the visible caption names the button (the face stays decoration; a laid card adds a visually hidden "(Already laid)"). In `SpreadLayout` the painted card face (corner, inset, glyph, name) is drawn in an `aria-hidden` group beside the cell button, not inside it, so the button's name ("House 12, Birds: Ship") is its only text besides the order number and position label. The `test.fixme` and the rule skip are gone: `m5-a11y.spec.ts` runs axe with no skipped rule in en and zh-CN, light and dark. The same rule then caught zh-CN `composer.duplicateBlockLabel` (visible 创建副本, label did not contain it): label reworded.
2. **Method facts panel showed raw keys: fixed** (web side only; core facts and bundle text unchanged). The reading page loads the deck for every card method and passes it to `MethodFactsPanel`: suit names from `deck.suit_names` (else the `face.suit.*` catalog), orientation words from `deck.orientation_labels` (else the new `facts.orientation` catalog: upright, reversed, merkstave), aetts from `chooser.aett` (Freyr's, Hagal's, Tyr's), non-reversible runes by card name. An unknown key stays as it is. Oracle themes and elements stay as the deck wrote them (free text). `m5-cards.spec.ts` asserts names and the absence of keys.
3. **"write your own reading of the cards" on an I Ching reading: fixed.** Method-neutral wording in `llm.interpretations.emptyBody`, `llm.write.lead`, `llm.export.role`, the export variant hint and the reader labels in the wizard (en and zh-CN). Card-only wording that is right stays (Lenormand "cards", the card list). `m5-iching.spec.ts` asserts no "of the cards" on the page.

## Visual and usability notes (390 px and 1280 px, screenshots reviewed by eye)

- Phone, I Ching entry: the live hexagram preview was below the six lines. **Fixed**: it is shown above them (CSS order; it holds nothing focusable, so the keyboard order is unchanged). Tested at 390 px in `m5-iching.spec.ts`.
- Desktop, I Ching entry: the four value buttons wrapped 3 + 1. **Fixed**: 2 x 2, or one row of four when the container is 36rem or wider.
- Phone, 9x4 grid (reading page and wizard): nothing hinted that five more columns were to the right. **Fixed**: while a `ScrollRegion` overflows it prints a caption ("Scroll sideways to see all 9 columns", also zh-CN) and shows an edge shadow on the right that disappears at the end; the page itself still does not scroll sideways. The wizard grid of 36 empty cells still takes most of a screen.
- The Grand Tableau reading page at 390 px is 8,600 px tall (grid, then a 36-row card list, then facts): fine, but long.
- Rune glyphs render here (macOS), but depend on a system font with the Runic block (Android or minimal Linux may show boxes). Not changed on purpose: the rune name is always printed beside the glyph, so nothing is lost.
- Focus ring is visible on the I Ching value buttons and on the chooser; selection is bold + inset ring + fill, not colour alone. Tap targets of the line buttons are 46 px high.
- The classical text is in traditional characters while hexagram names are simplified (as the pack states); consistent with the pack, but visible side by side.

## Notes for others

- After choosing a method or spread with a select, the card chooser is not focused (the keyboard user has to Tab). The specs focus it explicitly; a person starting from a remembered method lands focused.
- The wizard keeps a draft per device (`seshatlas:draft:new:<kind>`): specs that switch method in one browser must clear it (`openWizard` does).
