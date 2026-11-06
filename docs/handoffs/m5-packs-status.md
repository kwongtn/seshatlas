# M5 stream P status: packs and data (2026-11-05)

Done. ADR: [0038](../adr/0038-m5-packs-content.md). Tests: `packages/packs/m5-packs.test.ts`, `apps/server/src/packs/packs.test.ts`.

## Paths

| Pack | Directory | Installed as |
|---|---|---|
| Petit Lenormand | `packages/packs/decks/petit-lenormand-36/` | deck `petit-lenormand-36@1.0.0`, `system: lenormand` |
| Playing cards | `packages/packs/decks/playing-cards-52/` | deck `playing-cards-52@1.0.0`, `system: playing-cards` |
| Elder Futhark | `packages/packs/decks/elder-futhark/` | deck `elder-futhark@1.0.0`, `system: runes` |
| I Ching | `packages/packs/methods/iching/` | method `iching@1.0.0`, `adapter: iching`, `input_kind: cast` |

`@seshatlas/packs` now also exports `methodsDir`. Built-ins install at boot (`apps/server/src/packs/builtin.ts`). Fixtures for the
oracle deck and an unknown-adapter method already existed (`fixtures/packs/valid/tidal-garden-oracle`, `invalid/method-adapter-unknown`).

## Deck facts the adapters, server and web can rely on

- Card `key`s: Lenormand `"01"`..`"36"` (quoted strings); playing cards `hearts-a`, `hearts-2`.. `spades-k`, `joker-red`, `joker-black`;
  runes `fehu`..`othala`, `blank`. `canonical` is set on every card (`lenormand:NN`, `playing:<suit>:<rank>`, `rune:elder:<key>`).
- Lenormand: `number` 1..36, `correspondences.inset` = a `playing-cards-52` card key (`hearts-9`). 28 is the Man, 29 the Woman.
- Runes: `correspondences` = `{ glyph, sound, aett }` (`aett` is `freyr`, `hagal` or `tyr`); `reversible: false` on gebo, hagalaz, nauthiz,
  isa, jera, eihwaz, sowilo, ingwaz, dagaz and blank; `blank` has `tags: [optional]`, no number, no glyph, no meaning. The `reversed`
  orientation label is "Merkstave".
- Playing cards: `suit`, `rank` on 52 cards; the jokers have neither and are `structure.extras`. **No meanings at all** (both locale files are `cards: {}`).
- None of the three has images (`images` absent, `image_url: null` in the API). The web must render a text card face for them.
- Orientation: Lenormand and playing cards `none`; runes `binary`. Meanings: Lenormand and runes have `en` only; `zh-CN` files exist but are empty.

## Hexagram row shape (`packages/packs/methods/iching/hexagrams.yaml`)

`method.yaml` `data:` lists `./hexagrams.yaml` then `./trigrams.yaml`; the loaded form is `LoadedMethod.data` keyed by that relative path.

```yaml
schema: seshatlas/method-data/v1
method: iching
hexagrams:
  - number: 3                              # King Wen 1..64
    canonical: "iching:hex:03"
    name: { zh: "屯", en: "Sprouting; difficulty at the start" }   # zh Simplified, en an original gloss
    pinyin: "Zhūn"
    lines: [1, 0, 0, 0, 1, 0]              # bottom to top, 1 yang, 0 yin = lower trigram lines ++ upper trigram lines
    trigrams: { lower: zhen, upper: kan }  # keys of trigrams.yaml (qian dui li zhen xun kan gen kun)
    judgment_zh: "屯：元亨，利貞。勿用有攸往，利建侯。"            # 卦辞, traditional characters, source text
    lines_zh: ["初九：…", "六二：…", "六三：…", "六四：…", "九五：…", "上六：…"]   # 爻辞, index 0 = bottom line
    extra_line_zh: "用九：…"               # hexagrams 1 and 2 only (用九 / 用六)
```

`trigrams.yaml` rows: `{ key, name: {zh,en}, symbol, lines: [3 x 0/1 bottom to top], attribute: {zh,en}, family: {zh,en} }` (SPEC 7.7).
Cast to hexagram: line values 7 and 9 are yang (1), 6 and 8 are yin (0); 6 and 9 are changing; the relating hexagram flips the changing
lines; look the 6-bit pattern up in `hexagrams.yaml` (it is a bijection, tested). Text for a changing line is `lines_zh[i]` (and
`extra_line_zh` when all six lines of hexagram 1 or 2 change). Show source text as source text, never as the app's own words (P2).

`lines_zh` is the name `describeCast` in `@seshatlas/core` reads (`changing_texts`); `extra_line_zh`, `pinyin` and `judgment_zh` are not read by core yet
(the web may show `judgment_zh` and `pinyin`). `m5-packs.test.ts` runs the real table through `mergeMethodData` and `describeCast`.

## Prompt blocks

`method.runes-core`, `method.playing-cards-core`, `method.oracle-core` were added in `scripts/generate-packs/prompts.ts` and
`prompts.yaml` was regenerated. `method.lenormand-core` and `method.iching-core` already existed and were not changed. The composer
picks them by `methods: [lenormand | runes | playing-cards | iching | oracle]`.

## For the others

- Stream C: the `iching` bundle section is yours; `bundle.md.hbs` is a placeholder. `runes` must reject `reversed` on a card with `reversible: false`.
- Stream W: decks without images; the Lenormand deck's `reading_conventions.notes` is available per locale.
- Owner: zh-CN names, glosses and the traditional-character classical text are flagged in ADR-0038.
