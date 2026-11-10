# ADR-0078: Beginner mode, the switch and the (i) toggletip (M8.0)

Status: accepted, 2026-11-08. Step M8.0 of `docs/ideas/m8-beginner-mode.md` (sections 3, 4.1, 5, 7); owner defaults of 2026-11-06 (decision 27 b: default off, ask once at the end of
first-run setup, toggletip only, two tiers). Builds on [ADR-0045](0045-pluggable-method-packs.md) and [ADR-0075](0075-chart-style-packs.md) (optional settings groups that old documents
and clients never notice), [ADR-0044](0044-traditional-chinese-interface.md) (zh-TW is generated). SPEC.md, README.md, `schemas/` and `packages/packs` were not touched.

## What shipped

- **Two optional keys in the settings document:** `beginner_mode?: boolean` and `help_asked_at?: string` (an RFC 3339 instant), in the hand-written Zod of
  `packages/core/src/domain/settings.ts`. Absent means off and never asked, so old documents, mirrors and clients are unchanged. `PUT /api/settings` already keeps a top-level
  key the client left out (N12, `keepAbsentGroups` walks `SettingsInput.shape`), so an older client cannot erase them; a wrong type is a 422. No migration, no route, no SQL.
- **One function, three places.** `beginner.set(on)` (`apps/web/src/lib/help/beginner.svelte.ts`) saves the whole document with the key changed and announces "Beginner mode on/off"
  through the toast host (an `aria-live` region, WCAG 4.1.3). The Settings switch (Help and learning), the header toggle (a new `lightbulb` icon, next to the theme button, `aria-pressed`)
  and the first-run question all read `beginner.on`, so they stay in step. A failed save says so and leaves the mode as it was.
- **The first-run question** is asked once, at the end of setup only: `Setup` raises `firstRun.ask` before it opens the session, and the layout shows `FirstRunQuestion` (two buttons of
  equal weight, none preselected, nothing to get wrong) instead of the app until the answer is saved with `help_asked_at`. An install that already exists is never asked (nothing
  writes `help_asked_at` for it and nothing else asks). A reload between setup and the answer loses the question on purpose; Settings has the switch.
- **`<Hint term="app:bundle" />`** and the **resolver** `resolveTerm(id, locale)`, below.
- **Tier U texts:** the lazy catalog area `help` (en, zh-CN, generated zh-TW): five app terms (bundle, redaction, scope, pending, export record) and the popover's own words.

## Why a toggletip, not a tooltip

A tooltip opens on hover or focus, and WCAG 1.4.13 then asks that it be dismissible, hoverable and persistent; it does not exist on a touch screen; and a bare HTML `title` is read
inconsistently and not at all by keyboard users. A toggletip is a button that opens a small box on click, tap, Enter or Space, so none of that applies and one control serves mouse,
keyboard, touch and screen reader. Hover and focus do not open it. There is no `title` on it.

- **Native Popover API** (`popover="auto"`), declaratively: the button has `popovertarget`, so the browser owns the top layer, Esc, light dismiss, one-open-at-a-time and the
  toggle-versus-light-dismiss race (a click on the button while its popover is open closes it once, instead of closing and reopening). `aria-expanded` and `aria-controls` are written
  explicitly and kept in step from the popover's `toggle` event. Focus stays on the button; Tab goes on into the popover (Close, More, the text region and any link), Esc from inside
  returns to the button. Opening is an overlay: nothing moves (the e2e compares the button's box and the page height before and after).
- **Placement is computed**, not CSS anchor positioning (not baseline everywhere we support): below the button, flipped above when there is no room, clamped to the viewport, and it follows
  the button on scroll and resize. Below 40rem it is pinned to the bottom edge (`inset-inline: 1rem`, safe-area padding, `width: auto`, so the window less 2rem; see ADR-0088), and the page is scrolled so the sheet
  never covers its own button (WCAG 2.4.11). It stays invisible until placed, then fades in (fade only, none under `prefers-reduced-motion`).
- **Screen readers:** the name is "About {term}" (`help.open`); a visually hidden `role="status"` region next to the button receives "{term}. {short}" when the popover opens and is
  emptied when it closes, because focus does not move. **This is not verified with a screen reader** (no VoiceOver, NVDA or TalkBack was available); axe cannot judge it. See the status file.
- **Targets and contrast:** 24 by 24 CSS px (2.5.8); on `pointer: coarse` the hit area grows to 44 px through a pseudo-element, without moving the text. The glyph uses `--c-ink-muted`
  (the app's text colour, well above 3:1). A transparent border makes the button and the open state visible in forced-colors mode.
- **Never** inside a `<label>` or an `<option>`; a `Hint` that is given a term nobody knows, or is rendered while the mode is off, draws nothing at all (no empty (i)).
- `lang` is set on the title, short text and body when the text is not in the interface language (a Chinese term in an English popover; English shown to a Chinese reader because the locale
  has no text for the term, which the catalog tier reports itself).

## The resolver seam (what M8.1 plugs into)

`resolveTerm(id, locale) -> { term, short, body?, from, lang? } | undefined` asks `termTiers` in order and the first tier that knows the id wins. M8.0 has one tier, `appTermTier`: ids of the
form `app:<slug>` read `help.app.<slug>.term|short|body` from the `help` area, and a term English does not hold does not exist. M8.1 puts the guide-pack tiers (the person's chosen guide
for the scope, then the built-in guide, both marked in `from`) IN FRONT of it by `termTiers.unshift(...)`. `<Hint>` only ever calls `resolveTerm`, so it does not change; the component test
already adds a stub tier in front to prove it.

`body` goes through `HintMarkdown.svelte`: the shared lexer and link check of `lib/llm/markdown.ts`, but a smaller subset: paragraphs, emphasis, strong, lists, quotes, links with `http` and
`https` (no `mailto`, `rel="noopener noreferrer"`). Headings, images, tables, code, raw HTML and other schemes are shown as the plain text they are, never as elements, and nothing uses `{@html}`.

## Nothing loads while the mode is off (and P7)

The `help` area is fetched by the first mounted `Hint` of a person whose mode is on, never otherwise. For zh-TW this needed one change to the locale loader: the generated `zh-TW/help.ts` is
kept out of the glob that loads every zh-TW area with the locale (`LAZY_ZH_TW` in `catalogs.ts`) and is fetched by `loadArea('help')`; until it arrives the zh-CN text is converted on the
spot, as for any key the generator has not written. The e2e finds the built chunks that hold the help texts and asserts that no route requests them with the mode off. Beginner mode adds
nothing to bundles, exports or MCP responses and sends nothing out: it is a setting that changes what a screen draws (P7). The texts describe the APP; they never say what a card, chart or
reading means (P2), a lint-like unit test refuses predictive and value words in them, and nothing in them is chosen at random or rotated (P1).

## Consequences and what is not here

- Three existing browser specs that create the diary through the form (`auth`, `a11y`, `mirror`) now answer the first-run question (`answerFirstRun` in `e2e/harness/ui.ts`).
- `/design` is a development-only page (`import.meta.env.DEV`), so the production build the e2e suite serves does not have it. The Hint is shown there for developers, and the browser tests use the
  two real (i) buttons that Settings > Help and learning shows while the mode is on ("Try one: Bundle (i) Redaction (i)"); that line is the only placement in M8.0.
- Not built: the `guide` pack kind and its schema (M8.1, waits for the owner's SPEC text), the 118 app-term placements (M8.2), tradition glossaries, backstories, the glossary page, the
  density budget beyond its e2e count, any change to the chart SVGs (M8.4 and M7's `data-term` contract).
