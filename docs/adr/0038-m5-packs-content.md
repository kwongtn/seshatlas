# ADR-0038: M5 packs and content (Lenormand, playing cards, Elder Futhark, I Ching)

Status: accepted, 2026-11-05 (stream P of [m5-plan](../handoffs/m5-plan.md)). No schema change, no new dependency, no change
to `docs/ATTRIBUTION-deps.md`. All data is `CC0-1.0`, `publisher: builtin`, no images. Nothing here draws, casts or interprets
(P1, P2): the packs are lookup tables and short keyword texts, and the person records what was drawn or cast.

## What ships

| Pack | Contents |
|---|---|
| `decks/petit-lenormand-36` | 36 cards, `key` `"01"` to `"36"`, `lenormand:NN`, names `en` + `zh-CN`, `correspondences.inset` (Game of Hope), orientation `none`, `reading_conventions` as SPEC 7.3, `en` keyword meanings (3 to 5 keywords each, no `by_orientation`). |
| `decks/playing-cards-52` | 52 cards (`hearts-a` .. `spades-k`) + `joker-red`, `joker-black` (extras, `optional`), names `en` + `zh-CN` (红心A, 方块10, ...), `playing:<suit>:<rank>`, orientation `none`. **No meanings.** |
| `decks/elder-futhark` | 24 runes (`fehu` .. `othala`) in the three aettir (`freyr`, `hagal`, `tyr`) with glyph, sound and aett in `correspondences`, orientation `binary` (Upright / Merkstave), the nine symmetric runes `reversible: false`, plus an optional `blank`. `en` keywords, with a merkstave text only for reversible runes. |
| `methods/iching` | `method.yaml`, `cast.schema.json` and `trigrams.yaml` as SPEC 7.7, `hexagrams.yaml` (64 rows), a minimal `bundle.md.hbs`. |
| `prompts/default-prompts` | Three new method blocks: `method.runes-core`, `method.playing-cards-core`, `method.oracle-core` (en bodies, en + zh-CN titles). |

Registration: `packages/packs/index.ts` exports `methodsDir`; `apps/server/src/packs/builtin.ts` installs
`[decksDir, spreadsDir, methodsDir, promptsDir]` at boot, through the same path as user packs. The install path already handled
method packs. `GET /api/packs` lists `iching@1.0.0` with `kind: method`.

## Decisions and deviations

1. **Hand-written data, not generated.** RWS is generated because it needs downloads and image work. These packs are small,
   stable tables, so the YAML is the source of truth and the README says so. The only generated file touched is `prompts.yaml`:
   it is drift-tested against `scripts/generate-packs/prompts.ts`, so the blocks were added to the generator and the file
   regenerated (additive: no existing block changed).
2. **Prompt block ids.** The brief named `method.lenormand` and `method.iching`, but `method.lenormand-core` and
   `method.iching-core` already existed. They were kept and not duplicated. The new blocks follow the existing `-core` naming,
   and the composer selects by the block's `methods:` list (`compose.ts`), so the id does not matter to it.
3. **Hexagram row shape** is SPEC 7.7 plus three fields: `pinyin`, `lines_zh` (the six 爻辞, bottom to top) and
   `extra_line_zh` (用九 / 用六, hexagrams 1 and 2 only). See [m5-packs-status](../handoffs/m5-packs-status.md).
4. **Fixtures.** `fixtures/packs/valid/tidal-garden-oracle` (SPEC 7.4, three cards), `valid/method` and
   `invalid/method-adapter-unknown` already existed and are walked by `fixtures.test.ts`; nothing was added. No oracle deck
   is shipped as a built-in.

## Sources and how each was verified (checked 2026-11-05)

- **Lenormand insets**: all 36 compared in code with the table in the German Wikipedia article "Lenormandkarten" (Skat-deck
  column) and they equal the SPEC 7.3 list. English Wikipedia has no such article; web searches found only shop pages.
- **Elder Futhark**: glyph order and transliteration checked against English Wikipedia "Elder Futhark". The nine
  non-reversible runes are Gebo, Hagalaz, Nauthiz, Isa, Jera, Eihwaz, Sowilo, Ingwaz, Dagaz: the SPEC 7.5 list, which equals
  the nine "immutable" runes of the Thorsson tradition (a rune-magic blog states exactly these nine, 180-degree symmetric).
  Othala is reversible. The brief's own list (with Othala, without Nauthiz and Sowilo) was a mistake and was not used.
- **Hexagrams**: the lower/upper trigram of each of the 64 rows was checked against two independent sources (English Wikipedia's
  list and Chinese Wikisource's "X下Y上"), the `lines` are built from `trigrams.yaml`, and every 爻辞 label (九 / 六, 初 .. 上)
  agrees with its line, which is a third check on all 384 lines. `m5-packs.test.ts` repeats this against a pinned table and
  the spot checks 1, 2, 3, 11, 12, 29, 30, 63, 64.
- **Classical text (卦辞, 爻辞)**: copied by script from Chinese Wikisource (page revisions are recorded in the pack's
  `ATTRIBUTION.md`), only the base text, main reading where Wikisource notes variants, traditional characters as in the source.
  Nothing was written or completed from memory.

## Deliberately left empty or minimal

- Playing cards: no meanings (systems disagree; nothing verifiable). Prompt block says to say so.
- Lenormand and runes: `zh-CN` meanings empty (SPEC 7.10: no machine translation). Runes have no `zh-CN` locale at all (SPEC 7.5).
- Blank rune: no meaning, flagged as a modern addition.
- I Ching: no translation, no Ten Wings, no Simplified rendering of the classical text; `bundle.md.hbs` is a placeholder
  (`{{facts.primary}}`) because the bundle section is rendered in TypeScript by the adapter.

## For the owner's review

Like 侍从 and 隐士 in the RWS deck, these Simplified Chinese strings were chosen by the agent and are not yet approved:

- Lenormand names: all of SPEC 7.3's list, of which only 骑士, 三叶草, 船 were approved by name. The rest (房屋, 树, 云, 蛇,
  棺材, 花束, 镰刀, 鞭子, 鸟, 孩子, 狐狸, 熊, 星星, 鹳, 狗, 高塔, 花园, 山, 十字路口, 老鼠, 心, 戒指, 书, 信, 男人, 女人, 百合, 太阳,
  月亮, 钥匙, 鱼, 锚, 十字架) are open.
- Playing cards: suit words 红心, 方块, 梅花, 黑桃 and the jokers 鬼牌（红）/ 鬼牌（黑）, as in SPEC 7.6 (some say 大王 / 小王 instead).
- I Ching: the 64 Simplified names (遁 for 遯, 恒 for 恆, ...), and the English glosses ("Heaven; the strong", "Sprouting;
  difficulty at the start", ...), which were written from the meaning of each name and not taken from any translation.
- The classical text is in traditional characters while `name.zh` is Simplified. Say if you want a Simplified rendering.
