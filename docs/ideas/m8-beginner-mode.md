# M8 Beginner mode: ideas and plan

Status: **Owner confirmed all defaults on 2026-11-06 (section 9, every question: default a). Not started** (the owner said to wait). Written as ideation, 2026-11-06 for the owner. Counts come from `grep` and `ls`
over `apps/web/src`, `packages/packs` and `schemas/` on 2026-11-06 (the tree was moving). No code was run or changed. Facts about
history in section 6 are from general knowledge and are **not checked against sources**: they say what a drafter would research, not
what the app may print. Appendix A lists what was read.

## 1. Summary and recommendation

- **What:** one switch, "Beginner mode". On: small (i) buttons open a short explanation of the term beside them, and cards, decks,
  spreads and methods show a collapsed "Background" (history and sources) where a pack has one. Off: the app looks as it does today.
- **Recommendation:** build it as **content in packs, behind one small accessible component**.
  1. A new pack kind, `guide` (YAML, per locale, validated, replaceable, several per area, the person chooses), holds the glossary
     of tradition terms and the backstories. The existing deck, spread and method manifests do not change.
  2. Explanations of **the app itself** (bundle, redaction, scopes, pending) stay in the UI catalogs, like every other app string.
  3. The (i) is a **toggletip**: a button that opens a small popover on click, tap, Enter or Space; Esc closes it. No hover-open, no
     HTML `title`. This keeps WCAG 1.4.13 simple and works on touch.
  4. The P2 line (section 5): a guide may say **what a term is** and **where a thing comes from**, with sources. It never says what
     anything **means for this person**. That stays the pack author's `meanings`.
- **Size:** about 351 distinct terms (118 about the app, 233 about traditions) and about 111 backstories. About 35 to 45 agent-days
  in seven slices (section 7); the useful cut without backstories and without chart terms is about 19 to 24. Medium-low confidence:
  the unknown is content volume (about 30,000 words of English, then the same in zh-CN) and how much of it the owner will review.
- **Biggest risks:** (1) wrong or invented history, (2) too many (i) icons, (3) the owner is the review bottleneck for about 460 entries
  in two languages, (4) the SPEC needs an Appendix A addition by the owner before the new pack kind can have a schema (ADR-0002).

## 2. Inventory: where an (i) is wanted

"U" = about the app (catalog text). "G" = about a tradition (guide-pack text). "Placements" = rough number of places an (i) would
show, with one (i) per term per screen, not per table row. Terms are distinct ids; the same term shows on several screens.

| # | Area (screens) | Examples | U | G | Placements |
|---|---|---|---|---|---|
| 1 | Reading wizard, picker, dial, extras (`readings/new`, `edit`) | orientation, upright/reversed, bands, snap, rotation degrees, significator, extra card, clarifier, querent, reader, card language, draft | 6 | 16 | 22 |
| 2 | Library and card pages (`library/*`, `cards/[card]`, review list) | arcana, suit, court, pip, correspondence, keywords, meaning layers (pack/overlay/personal), orientation model, pack version | 8 | 22 | 20 |
| 3 | Method panels (Lenormand, runes, playing cards, I Ching) | house, adjacency, Grand Tableau, inset, aett, merkstave, hexagram, trigram, changing line, relating hexagram, Judgment | 2 | 60 | 35 |
| 4 | Chart tab: 紫微斗数 | 命宫, 身宫, 十二宫, 主星, 辅星, 杂曜, 四化, 五行局, 亮度, 大限/小限/流年, 三方四正, 真太阳时 | 2 | 45 | 30 |
| 5 | Chart tab: 八字 | 四柱, 日主, 十神, 藏干, 纳音, 十二长生, 大运, 起运, 节/立春, 真太阳时, 晚子时 | 2 | 38 | 25 |
| 6 | Chart tab: Western natal | sign, house, house systems (8), tropical/sidereal, ayanamsa (6), Ascendant, Midheaven, nodes, Lilith, aspects, orb, transit | 2 | 52 | 35 |
| 7 | Settings > Charts (shares terms with 4 to 6) | the same options; school, "Not set", chart-data pack | 4 | 0 | 30 |
| 8 | Statistics and People | expected count, ratio to expected, binomial p, multiple comparisons, n, pool, balance, heatmap; entity kinds, aliases, mentions, consent flags | 22 | 0 | 26 |
| 9 | LLM loop: export, composer, paste-back, follow-ups | bundle, redaction `none`/`pseudonymize`, horizon, context toggles, trailer, token estimate, export record, template, block, variable, channel, pending/accepted, prediction, open loop | 30 | 0 | 34 |
| 10 | Connected apps, permissions, audit | MCP, OAuth consent, scope, risk level, step-up, pending queue, redirect URI, loopback | 16 | 0 | 20 |
| 11 | Backups, data, packs | backup, age encryption, mirror, trash, purge, ICS feed, sessions, pack import, licence, `share_pack` | 16 | 0 | 18 |
| 12 | Shell, search, timeline, loops | search syntax, tags, saved filters, open loop, offline | 8 | 0 | 8 |
| | **Total** | | **118** | **233** | **303** |

What exists today (read, not run):
- **No tooltip component.** `grep -rn "Tooltip"` finds nothing. The HTML `title` attribute appears in a few places only: `IconButton` (a copy of its
  `aria-label`), the statistics column-chart bars (value on hover only; `DataTable` is the alternative) and the composer drag grip. M8 does not add more.
- **Visible help text is everywhere.** About 244 English catalog keys are named hint, lead or help (`Field` has a `hint` prop and wires `aria-describedby`;
  `Switch`, `Select`, `TextArea` do the same). Settings > Charts already gives each house system a one-sentence hint
  (`charts.house.<id>.hint`) and every option "says in a sentence what it changes". **Beginner mode must not move these behind the
  toggle**: a form hint is an instruction (WCAG 3.3.2), not a beginner extra.
- `Icon.svelte` already has `info` (used for About), so a new glyph is needed for the toggle. `Dialog.svelte` (native `<dialog>`,
  modal and sheet) exists; `Field` has an `aside` snippet in the label row; `Provenance.svelte`, `ReviewBadge.svelte` and the
  annotation layer (ADR-0043) exist and are reusable.
- A sanitised Markdown renderer exists (`lib/llm/markdown.ts`, marked `Lexer` to Svelte elements, never `{@html}`, links http/https/mailto).
- Pack fields already present and mostly un-shown as "explanation": spread `description` and `instructions`, position `meaning`,
  deck `reading_conventions.notes`, card `correspondences`, per-card `notes`. Part of (ii) is just surfacing these (M8.3).
- No field named background, lore, history or sources exists in any pack schema. `deck.v1.json` and `spread.v1.json` have
  `additionalProperties: false`. `needs_owner_review` (spread) was a review flag that ADR-0053 retired: a precedent for `review` below.

## 3. UX design

### 3.1 The switch

| Question | Recommendation |
|---|---|
| Where | **Settings > Help and learning** (new section, one `Switch` plus one line) and a quick toggle in the shell header next to the theme button (`IconButton` with `pressed`, new "book" or "lightbulb" icon, not `info`). Toggling announces "Beginner mode on/off" through the toast host (`aria-live`, WCAG 4.1.3). |
| Stored | Per user, server side, in the existing settings document: `beginner_mode?: boolean` (optional, so old documents and clients are unchanged; same trick as `method_packs`, ADR-0045). It follows the person across devices and fits multi-user: `settings` is one row per `user_id`. Device-only state (nothing needed at first) would be `localStorage`, namespaced per user (MU.3). |
| Default | **Off.** Existing installs see no change after upgrade. |
| First run | Setup ends with one calm question: "Are you new to divination or to this app? Beginner mode adds small (i) buttons that explain terms. You can change this any time in Settings." Two buttons of equal weight, none preselected, no dark pattern. Answered once; `help_asked_at` is stored so it never repeats. |
| Not doing | Product tours, spotlight overlays, "tip of the day", progress or level tracking (privacy P7; also a "tip of the day" would be a random pick near the divination domain), badges that pulse. |

### 3.2 The (i) component: `<Hint term="tarot:arcana" />`

One Svelte component, one place for the accessibility work. Props: `term` (namespaced id), optional `label` override, optional
`placement`. It renders nothing when Beginner mode is off, **and nothing when the term cannot be resolved** (no empty (i), no dead end).

- **Pattern: toggletip, not tooltip.** `<button type="button" aria-expanded aria-controls>` plus a popover that opens on click, tap, Enter
  or Space. Not opened by hover or focus. That keeps the control out of WCAG 1.4.13 (content on hover or focus) and works on touch,
  where hover does not exist. If hover-open is ever added, it must be hoverable, dismissible (Esc) and persistent, with a test.
- Popover: the native Popover API (`popover="auto"`) for top layer, light dismiss and Esc; focus **stays on the button** (no focus trap,
  nothing to return). Closes on Esc, outside click or pressing the button again; only one is open at a time. Overlay, so **no layout shift**.
  Placement is computed (flip above/below, clamp to the viewport) because CSS anchor positioning may not be baseline in every browser we
  support; check current support when building (our knowledge of it may be stale, AGENT-RULES).
- **Name:** localised "About {term}" (`help.open`), never a bare "Info". Content is also written into a visually hidden `role="status"`
  region on open, so a screen reader announces it while focus stays put. This must be tested with VoiceOver, NVDA and TalkBack; axe cannot.
- **Content:** `short` (plain text, at most 200 characters), then, if the entry has one, "More" which expands `body` inside the popover (max
  height, scrolls inside) and a "Glossary" link to the entry on the glossary page. Footer in small print: "From the guide: {name}. This
  explains a term. It is not a reading of your cards." (`help.footer`).
- **Mobile (below 40rem):** the popover is pinned to the bottom edge (`inset-inline: 1rem`, safe-area padding), not anchored to a tiny target
  that may sit under the keyboard or off screen. Width `auto` between those insets, the window less 2rem (ADR-0088); `overflow-wrap: anywhere`; no horizontal scroll at 320 px
  (1.4.10) or with increased text spacing (1.4.12).
- **Target size (2.5.8):** 24 x 24 CSS px minimum, 44 px on `pointer: coarse` (the app's own rule). Visible glyph about 18 px; the hit
  area is padding, not a bigger icon, so it does not push text around. Contrast 3:1 for the glyph (1.4.11); `currentColor` plus a visible
  outline so it survives forced-colors mode. Not obscured when focused (2.4.11): the popover never covers its own button.
- **Language (3.1.2):** Chinese terms inside an English popover carry `lang="zh-Hans"` / `zh-Hant`; classical quotations keep their script.
- **Motion:** fade only, none under `prefers-reduced-motion`.
- **Do not** put an (i) inside a `<label>` or an `<option>` (it would pollute the control's name or be unreachable). Put it in the label
  row (`Field` `aside`), after a table header text, or after an inline term. For a `Select` whose options are explained, the existing
  per-option hint line stays, and the (i) sits on the field label with the concept ("House system").

### 3.3 Density: not an (i) on everything

Rules, enforced by a test where possible:
1. First occurrence per screen, not per row. A table gets an (i) in the column header, never in the cells.
2. Only terms a newcomer will not know: jargon, foreign terms, statistics words, and app concepts that carry risk (scopes, redaction).
3. Nothing next to a field whose visible hint already says the same thing. Nothing on plain verbs ("Save").
4. **Budget: at most 8 visible (i) per route at 1280 px, 6 at 390 px**; an e2e test counts `[data-hint]` per route and fails with a list.
5. In a dense chart or tableau the (i) becomes a **legend**: one button "What do these symbols mean?" that opens the used subset.

### 3.4 Glossary page

`/library/glossary`: always reachable (Library, and the popover link), also with Beginner mode off, because a page is not an overlay.
Entries grouped by guide scope, client-side filter, deep links `#tarot:arcana`, `lang` attributes, the same Markdown subset, the same
footer. No account data; it works offline once the guide is cached.

### 3.5 Backstories in the UI

With the switch on, a collapsed `<details>` "Background" appears under the meaning on the card page, the deck, spread and method pages,
and the wizard's card panel. It has its own heading and the line "History and sources. Not a reading of your cards." Each entry shows a
certainty label (words and icon, never colour alone: "Well documented", "Traditional account", "Disputed", "Origin unknown"), its sources,
and a "Draft, not yet reviewed" badge (reuse `ReviewBadge`) until the owner signs off. It is **never inside** the Meaning panel.

### 3.6 Interaction with M7 (SVG charts for 紫微 and Western natal)

- Land `<Hint>` (M8.0) **before** M7 ships its SVG, so M7 does not invent a second popover.
- Term ids are namespaced `kind:id`: `planet:mars`, `sign:aries`, `aspect:trine`, `house-system:placidus`, `ziwei-palace:命宫`,
  `ziwei-star:紫微`, `bazi-ten-god:正官`. M7 only has to put a `data-term="..."` on the glyph or palace `<g>`.
- In Beginner mode, a marked `<g>` becomes a focusable button (`role="button"`, `tabindex="0"`, name "About {term}") that opens the same
  popover. One delegated handler on the SVG, not one per glyph (a natal wheel has about 40 glyphs). The data tables that M6 already
  provides stay the text alternative; the legend (3.3 rule 5) lists the symbols used in this chart.
- If M7 lands first: M7 adds only the `data-term` attributes and a no-op hook; nothing else is lost.

## 4. Content model: packs, not app text

### 4.1 Two tiers

| Tier | Content | Lives in | Why |
|---|---|---|---|
| U | The app's own concepts (bundle, redaction, scope, pending, mirror) | New lazy catalog area `help` in `en`, `zh-CN`, `zh-TW` (`LAZY_AREAS`) | It describes the app, not a tradition; type-checked parity, zero network, offline at once. |
| G | Terms of a tradition and backstories | `guide` packs | Traditions disagree on definitions; the person can swap or add a guide (Marseille, Thoth, a school of 紫微). |

`<Hint term>` resolves in this order: the person's chosen guide for the scope, then the built-in guide for that scope (marked with its
source), then the `help` catalog; if none, no (i).

### 4.2 The `guide` pack kind (recommended)

A directory or zip with `guide.yaml` plus `terms/<locale>.yaml` and `background/<locale>.yaml`. A `pack.yaml` can ship a deck and its guide
together (SPEC 6.1 already allows `contents`). **No existing manifest changes**, so no third-party pack breaks.

Alternative, not recommended: an inline `background` block in `deck.yaml`, `spread.yaml`, `method.yaml` (and per card in
`meanings/<locale>.yaml`). It keeps lore next to the deck, but it needs edits to four schemas with `additionalProperties: false`, and the
person cannot swap the lore without swapping the deck. A deck author can still get this with the `pack.yaml` bundle above.

Either way the **owner must add the schema to SPEC Appendix A** (`schemas/*.json` are extracted from it, ADR-0002; nobody else may edit SPEC.md).

| Field | Where | Rule |
|---|---|---|
| `schema`, `id`, `version`, `name`, `license`, `publisher` | `guide.yaml` | As every pack (SPEC 6.1). `license.spdx` required. |
| `scope` | `guide.yaml` | One of `app`, `tarot`, `lenormand`, `runes`, `playing-cards`, `iching`, `ziwei`, `bazi`, `western-astrology`, `spreads`, or a custom id. The person picks one active guide per scope: `settings.guide_packs.active[scope]` (same shape as `method_packs`). |
| `locales[]`, `targets[]` | `guide.yaml` | `targets`: `{ kind: deck/spread/method, id, range? }` the backgrounds are about. A missing target is a validator **warning**. |
| `terms.<id>` | `terms/<locale>.yaml` | `term` (at most 80 chars), `short` (1 to 200, plain text), `body?` (at most 1,200, Markdown subset), `aliases[]`, `see[]` (ids that must exist), `sources[]`, `review`. |
| `entries[]` | `background/<locale>.yaml` | `target` `{ kind: deck/card/spread/position/method/term, ... }`, `title` (at most 80), `body` (at most 2,000), `kind`, `certainty`, `sources[]` (at least 1), `review`. |
| `kind` | entry | `history`, `provenance`, `culture`, `iconography` (what is drawn), `etymology`, `method` (how the tradition lays or casts). Not `meaning`, not `advice`. |
| `certainty` | entry | `documented`, `traditional` (told, not shown), `disputed`, `unknown`. Shown to the person. |
| `sources[]` | both | `cite` (at most 300), `url?` (https only), `accessed?` (date, with a URL), `quote?` (at most 300, public domain or `quote_licence` given). |
| `review` | both | `status: draft/reviewed`, `drafted_by: agent/human`, `checked_by?`, `date`. `reviewed` needs a date and a name. |

Markdown subset (existing renderer, tightened for packs): paragraphs, emphasis, strong, lists, blockquote, links with `http`, `https`
(no `mailto` in packs). **No** HTML, headings, images, tables, autolinks to other schemes. The validator rejects `<` tags; the renderer
never uses `{@html}`; links get `rel="noopener noreferrer"`; `short` is plain text. Guide files obey the pack limits (text file at most
4 MiB). zh-TW: the same rule as ADR-0044. Write `en` and `zh-CN`; Simplified is converted for display, and an optional `zh-TW` file wins
(needed for classical quotations, which stay in their original script).

Validator checks (errors block install, warnings do not): unique ids, lengths, subset, `https` only, `see` and `target` resolve, sources
present for backgrounds, `disputed` has a source that names the dispute, locale parity (warning: an id in `en` missing in `zh-CN`), and a
**P2 lint (warnings only, a heuristic, not a proof)**: second person ("you", "your", 你), predictive modals ("will", "should"), and
value words ("lucky", "favourable", 吉, 凶) from a replaceable word list per locale. Built-in guides must pass with zero warnings.

### 4.3 Example (illustrative; wording not verified)

```yaml
# background/en.yaml in guide "lenormand-background" (scope: lenormand)
schema: seshatlas/guide-background/v1
guide: lenormand-background
locale: en
entries:
  - target: { kind: deck, id: petit-lenormand-36 }
    title: "Where the deck's name comes from"
    kind: provenance
    certainty: disputed
    body: |
      The 36-card pack now called Petit Lenormand goes back to a card game, *Das Spiel der Hoffnung* (the Game of Hope), published in
      Nuremberg in 1799. Marie Anne Lenormand (1772 to 1843) was a well-known Paris fortune-teller. Her name was attached to the deck
      later; no source known to the pack author shows that she designed it.
    sources:
      - { cite: "Pack ATTRIBUTION.md, petit-lenormand-36 (Hechtel, Nuremberg, 1799)" }
      - { cite: "German Wikipedia, 'Lenormandkarten'", url: "https://de.wikipedia.org/wiki/Lenormandkarten", accessed: 2026-11-05 }
    review: { status: draft, drafted_by: agent, date: 2026-11-06 }
```

## 5. The P2 boundary

| | (a) Glossary | (b) Backstory | (c) Interpretation |
|---|---|---|---|
| Answers | What is this word or sign? | Where did this come from? Who made it? How was it used? | What does it mean for this person, now? |
| True of | Any chart or reading | The thing, in the past or in a tradition | This person's cards, chart or question |
| Who may write it | Guide pack author (agent drafts allowed, section 5.2) | Guide pack author, with sources | A person; a deck's `meanings` (pack author); never the app, never an agent into the record (P10) |
| Example | "Reversed: a card laid upside down, or rotated into the reversed band." | "Smith drew the scenes of the minor cards, which earlier decks did not have." (if sourced) | "Reversed cards mean blocked energy." **Forbidden.** |
| UI label | Popover header "About {term}"; footer "explains a term, not a reading" | Section "Background", line "History and sources. Not a reading of your cards.", certainty, sources | Existing "Meaning" panel with provenance (pack / overlay / personal); interpretations with author and status |

### 5.1 Tests a writer applies to each sentence

1. Would it be equally true for anyone who draws or charts this? If it changes with the person, it is (c).
2. Does it say "will", "should", "signals", "indicates for you", "good", "bad", "strong" or "weak" about a card, star or placement? Then (c).
3. Is it a claim about the past or a tradition, with a source? Then (b), and it needs the source.
4. Symbolism: allowed only as an **attributed report** ("Waite wrote that the dog stands for ...", with citation), never in the app's voice, and only if
   the symbolism is itself history (what the designer said). What a symbol "means in a reading" is (c).
5. Names: the **literal gloss of a name** is (a) ("夫妻宫: the 'spouse palace'"). The **traditional subject matter** of a house or palace
   ("the 7th house governs partnerships") is the tradition's interpretation, so (c): leave it to the pack author's `meanings` unless the owner says otherwise (this is the default; question 7).
6. Stars and planets: category, position rules and calculation only ("a 主星, placed by the 紫微 chain"). Not their "nature".

Other lines kept: **P1**, nothing suggests or orders cards (no "learn about a random card", no rotating tip; the P1 guard still passes);
**P7**, guide text is never added to bundles, exports or MCP responses, and Beginner mode sends nothing out; **P10**, there is no write path for
guide text from MCP, and nothing in a guide is `pending` (it is reference content, not the person's record).

### 5.2 May an AI assistant draft the built-in backstories? Yes, under these rules

1. **Never invent history.** Every sentence rests on a source the drafter actually read. No source means the sentence is deleted, not softened.
2. **Cite precisely** (edition, page or section; or URL with access date). Prefer primary or scholarly sources; an encyclopaedia is a pointer to
   them, not the source. Do not copy a published text: own words, short quotations only, public domain or licensed (SPEC 7.10 already says so).
3. **Label certainty** on every entry. For disputed topics (below) state both positions and who holds them. Give no verdict.
4. **Prefer well-documented facts**: dates, makers, editions, named texts. Skip anything that needs "it is said that" more than once.
5. **Ship as `draft`** (`drafted_by: agent`). The UI shows "Draft, not yet reviewed" until the owner signs off. Release gate for M8: the owner has seen
   every entry or accepted the draft badge in writing.
6. **A second, independent pass** checks each citation resolves and supports its sentence; it is a different agent run with the sources, not the
   drafter marking its own work. Record `checked_by`.
7. **zh-CN is written from the sources, not translated from the English**, and is `draft` too; it joins `docs/WORDING-REVIEW.md`. For Chinese topics
   (紫微, 八字, 周易) Chinese sources come first. This differs from SPEC 7.10 ("do not machine-translate" meanings); question 6.
8. Record each guide's sources and licences in its `ATTRIBUTION.md`, like every built-in pack. Use Sonnet-class drafters (AGENT-RULES), not Opus.

## 6. Candidate scope for built-in guides

"BG" = backstory entries, "GL" = glossary entries (tradition terms, G in section 2). Each is written in `en` and `zh-CN`; zh-TW comes from
conversion, so "x 3" below means three rendered locales but **two authored**. Reported-as-documented means a drafter should expect to
find sources; it is not verified here.

| Tradition | Well documented (expected) | Disputed or uncertain (label it) | BG | GL | Authored (en + zh-CN) |
|---|---|---|---|---|---|
| RWS tarot (`rws-1909`) | the 1909 deck, its makers and publisher, Waite's *Pictorial Key*, the Strength/Justice numbering choice, four suits and court ranks, early game origin of tarot | Egyptian or ancient origin (a claim of the 1780s, rejected by historians); whether Smith drew on the Sola Busca; Golden Dawn attributions | 29: deck, 4 suits, majors, courts, 22 majors | 30 | 118 |
| Petit Lenormand | the Game of Hope (1799), the playing-card insets (already cited in the pack), the deck's fixed order | attribution to Marie Anne Lenormand; origin of the Grand Tableau layout | 6 | 16 | 44 |
| Elder Futhark | 24 characters, earliest inscriptions, Elder vs Younger futhark, the rune poems (and that they cover other futharks), aett order | that Elder Futhark names are **reconstructed**; whether runes were used for divination in the period (Tacitus is about marked twigs, not named runes); modern divination dates from the 20th century; political misuse (sensitive) | 31: deck, 3 aett, 24 runes, 3 notes | 12 | 86 |
| Playing cards | arrival in Europe, suits and their changes, jokers, cartomancy from the 18th century | popular claims about 52 = weeks, suits = seasons (unfounded); early Chinese origin | 8 | 6 | 28 |
| I Ching (`iching`) | *Zhouyi* layer and later commentaries (Ten Wings), King Wen order, Mawangdui manuscript, Shao Yong's arrangement, Leibniz and binary, Legge (public domain) | who wrote which layer; dating of the coin method vs yarrow stalks; attribution of the Wings to Confucius | 8 | 26 | 68 |
| Spreads (10 built-in) | Waite's description of the Celtic Cross, Lenormand lines and Grand Tableau use | the "Celtic" and "ancient" labels; **no known origin** for single, three-card, horseshoe, cross: the honest entry says so | 10 | 8 | 36 |
| 紫微斗数 | the texts and schools as books (not dates), school split the app already offers (中州派 and others) | ascription to 陈抟 (tradition; earliest surviving texts are much later); origin of the 四化 system | 6 | 45 | 102 |
| 八字 | 子平 method and its textual line (渊海子平 and later), the 日主 convention, calendar and solar terms | ascription to 李虚中 and 徐子平 | 5 | 38 | 86 |
| Western astrology | precession, tropical vs sidereal, house systems and who proposed them, ayanamsa and Lahiri's adoption, the Swiss Ephemeris (the app's own source) | Babylonian vs Hellenistic origin details; any claim of validity (the app does not make one) | 8 | 52 | 120 |
| **Total** | | | **111** | **233** | **688** |
| App help (tier U) | | | | 118 | 236 |

- Authored entries (BG + GL + U) are about 924 items; rendered in three locales about 1,390. Word count: roughly 8,800 words for short
  texts, 6,000 for glossary bodies, 17,000 for backstories: about 32,000 English words, the same again in zh-CN.
- **Ship backstories in two tranches**: deck, spread, method and group level first (about 50); per-card majors and per-rune entries (about 55)
  only after the owner has reviewed the first tranche, so a wrong habit is fixed once.
- Minor arcana, the 36 Lenormand cards and the 52 playing cards get **no per-card backstory** in this plan: there is little independent,
  documented lore, and a templated sentence per card would be filler. Hexagram "stories" are skipped because they drift into meaning.
- Sensitive items for the owner: political misuse of runes, claims that tarot or astrology predict, the lack of scientific support. Recommended:
  one neutral, sourced sentence at deck or method level where the history requires it; the README's existing disclaimer stays the place for validity.

## 7. Slicing

Effort is agent-days. Each slice runs `corepack pnpm check` plus the tests listed; every UI string exists in `en`, `zh-CN`, `zh-TW`.

| Step | Scope | Acceptance | Effort |
|---|---|---|---|
| **M8.0 Switch and (i)** | `beginner_mode`, `help_asked_at` in the settings document; Settings section; header toggle; first-run question; `<Hint>` (toggletip, popover, status region); `help` catalog area with 5 sample terms; demo on `/design`; Markdown subset component | axe clean in all states; keyboard e2e (Tab, Enter/Space, Esc, focus stays, one open); touch viewport tap; toggle off: zero `[data-hint]` and zero guide requests on every route | 3-4 |
| **M8.1 Guide pack kind** | schemas (after the owner adds Appendix A text), validator and P2 lint, installer, registry, `GET /api/guides/...` (ETag per pack), `guide_packs.active`, Settings > Packs > Guides (like `MethodPacks`), glossary page, resolver with fallbacks, `seshatctl pack validate`, fixtures valid and invalid | invalid fixtures each give their code; built-in sample passes with zero warnings; fallback chain test; zip limits; mirror and backup carry the pack | 6-8 |
| **M8.2 App help (tier U)** | all 118 app terms on their screens; density budget test; `Field` `help` prop | per-route budget test; `catalogs.test.ts` parity; `i18n:zh-tw --check` | 4-5 |
| **M8.3 Tradition glossaries (cards)** | built-in guides for tarot, Lenormand, runes, playing cards, I Ching, spreads (98 terms); wizard, library, method panels; surface existing pack fields (spread instructions, position meaning, conventions) | validator green; locale-parity test over built-ins; e2e of the three journeys in three locales | 6-7 |
| **M8.4 Chart glossaries** | 紫微, 八字, Western (135 terms); Settings > Charts help; `data-term` contract for M7; legend | axe on chart tabs; table text alternative unchanged; M7 hook test with a stub SVG | 5-6 (+1-2 when M7 lands) |
| **M8.5 Backgrounds, tranche 1** | `Background` section on card, deck, spread, method pages and the wizard card panel; certainty, sources, draft badge; about 50 entries; citation check script | content validator tests; section absent when off; every entry has a source and a certainty | 6-8 |
| **M8.6 Backgrounds, tranche 2 and sign-off** | about 55 to 60 per-card and per-rune entries; independent check pass; owner sign-off tooling (`seshatctl pack validate` lists drafts); full a11y sweep (3 locales, light and dark, forced colors, 320 px, 200% zoom); ADRs | no unchecked citation; manual screen-reader pass noted in the PR; no open accessibility finding | 5-7 |
| **Total** | | | **35-45** |

Thinnest useful cut: M8.0, M8.1, M8.2, M8.3 (about 19 to 24 days): Beginner mode with (i) on every app and card-tradition term, a
glossary page, swappable guides, no backstories and no chart terms. Cheaper and worse: everything in catalogs (about 12 to 15 days); it
loses the swappable guides the owner wants.

Test families used above: axe (`@axe-core/playwright` is already in `e2e`); keyboard e2e; **toggle-off sweep** (loops the route table, asserts no
`[data-hint]`, no Background, no guide network call); density budget; validator fixtures and the P2 lint; i18n parity (en and zh-CN keys,
`i18n:zh-tw --check`, guide locale parity); resolver and fallback unit tests; a manual VoiceOver, NVDA and TalkBack checklist (cannot be automated).

Multi-user (docs/ideas/multi-user.md): the switch and `guide_packs.active` are per user in `settings`; guide packs are installed per instance
(admin-only import after MU.3), read-only to members; guide text is not personal data, so MU.0's matrix needs one row for the new routes
(session required, nothing user-specific). Device storage, if any, uses the MU.3 per-user namespace.

## 8. Risks and unknowns

| Risk | Why it matters | Mitigation |
|---|---|---|
| Tooltip overload | Clutter, noise for screen-reader users, harder than the diary it decorates | Density rules and budget test (3.3); legend instead of many (i); off by default |
| Wrong or invented history | The worst failure: honest-copy promise broken | Section 5.2 rules, certainty labels, independent check, draft badge, owner sign-off, tranches |
| Review bottleneck | About 460 entries, two languages | Short entries; tranches; sample first; drafts visible but labelled |
| Translation volume and quality | 32,000 words per language; zh-CN agent-written | Authored in two locales only; zh-TW converted; native review via WORDING-REVIEW; classical quotations untouched |
| Mobile clutter | Small screens, keyboards, tiny targets | Bottom-pinned popover, 44 px targets, density budget at 390 px |
| P2 drift | "Glossary" slowly becomes meaning | Writer tests (5.1), lint warnings, human review; the boundary table is part of the pack authors' guide |
| Schema dependency | New schema needs the owner's SPEC Appendix A edit | Ask first (question 1); M8.0 and M8.2 do not need it |
| Duplication | Existing hints already explain options | Keep hints; (i) explains concepts; check each screen before adding |

Unknowns: how VoiceOver, NVDA and TalkBack actually announce the toggletip (needs a real device pass); browser support for CSS anchor
positioning in our target browsers; whether the service worker should pre-cache guide data (offline reading of the last 90 days implies yes
for the active guides); how many of the 111 backstories survive source checking (some will become "no known origin"); whether zh-TW conversion
is acceptable for glossary text of Chinese terms of art (ADR-0044 trade-offs apply); legal status of quoting rune-poem and *Zhouyi* translations
(only public-domain ones, e.g. Legge).

## 9. Questions for the owner (answer "defaults ok" if you agree)

**Answered 2026-11-06: the owner accepted all defaults. Every question below is marked [x], default a. M8 is not started.**

1. [x] **Architecture.** (a) A new `guide` pack kind; existing deck, spread and method manifests unchanged; you add its schema to SPEC Appendix A. (b) Inline `background` fields in four existing schemas.
2. [x] **Default and first run.** (a) Off for everyone; ask once at the end of first-run setup with two equal buttons; no change for existing installs.
3. [x] **Tooltip behaviour.** (a) Toggletip only (click, tap, Enter, Space; Esc closes); no hover-open and no `title`.
4. [x] **Two tiers.** (a) App explanations stay in the UI catalogs; tradition terms and backstories live in swappable guide packs.
5. [x] **Draft policy.** (a) An agent may draft built-in glossary and backstories under section 5.2; they ship visible with a "Draft, not yet reviewed" badge until you sign each tranche off. (b) Hidden until reviewed.
6. [x] **zh-CN wording.** (a) An agent writes zh-CN glossary and backstories from sources (not translated from English), flagged draft and added to WORDING-REVIEW; zh-TW stays converted. This relaxes SPEC 7.10's "no machine translation" for guides only, not for `meanings`.
7. [x] **Glossary limits.** (a) Literal name glosses and structure only; no "traditional subject matter" of houses or palaces and no star "natures" (those are interpretation). (b) Allow one neutral line of conventional subject matter.
8. [x] **Order and sensitive history.** (a) Build M8.0 first, even before M7, so M7 uses the same (i); charts glossary (M8.4) after M7; include sensitive history (such as political misuse of runes) as one short, sourced, neutral line at deck level, and you may strike any entry.

## Appendix A. What was read, and what was not

Read: `docs/AGENT-RULES.md`, `docs/IMPLEMENTATION.md`, SPEC sections 2, 6.1 to 6.9, 7.10 (headings elsewhere), `docs/ideas/multi-user.md`, ADR-0043,
0044, 0045, 0053, `docs/CHART-DATA-PACKS.md`, `docs/WORDING-REVIEW.md` (head), `apps/web` components (`Field`, `IconButton`, `Dialog`, `Switch`, `Icon`),
`lib/i18n/catalogs.ts` and `index.svelte.ts`, the English catalogs (key counts), `settings.svelte.ts`, `domain/settings.ts`, the settings page, `llm/markdown.ts`,
the built-in pack manifests and meanings (heads), `schemas/*.json` field lists. Not done: no app run, no screen-reader test, no web research, no
count of every `<Hint>` placement (the placement column is an estimate from catalogs and routes), no check of any historical statement in section 6,
no look at M7 (no plan was available in the tree).
