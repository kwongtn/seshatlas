# Attribution: I Ching method pack

Pack `iching`, version 1.0.0, licence `CC0-1.0`. The adapter code is in `@seshatlas/core`; this pack is data only. The person
records a cast (six line values); nothing is cast, drawn or interpreted by the app.

## What is in it

- `trigrams.yaml` and `cast.schema.json` are copied from SPEC 7.7.
- `hexagrams.yaml`: the 64 hexagrams in King Wen order. Each row has `number`, `canonical` (`iching:hex:NN`), `name.zh`
  (Simplified Chinese name), `name.en` (a short English gloss), `pinyin`, `lines` (bottom to top, 1 yang, 0 yin) and
  `trigrams.lower` / `trigrams.upper`, plus the classical texts below.
- **English glosses are original**: short labels the pack author wrote from the meaning of each Chinese name. They are
  deliberately not taken from Wilhelm/Baynes, Legge or any other translation, and they are for finding a hexagram, not for
  interpreting it. Flagged for the owner's review (see ADR-0038).
- **Classical texts** (`judgment_zh` = 卦辞, `lines_zh` = 爻辞 bottom to top, `extra_line_zh` = 用九 / 用六 for
  hexagrams 1 and 2) are copied from Chinese Wikisource, "周易" and its 64 sub-pages
  (https://zh.wikisource.org/wiki/周易, text retrieved 2026-11-05; page revisions are listed below). The 卦辞 and 爻辞 are
  public-domain classical text (c. 1000 BCE); the Wikisource transcription adds no copyright to it. Only the base text is
  taken: Wikisource's markup, notes, 彖, 象 and 文言 are not. Where Wikisource shows alternative readings (48 places, shown
  as 另 notes) the main reading is kept. One stray space in the 同人 judgment is removed. The text is in **traditional
  characters**, as in the source (the pack's `name.zh` is Simplified, as in `trigrams.yaml`). No text was written or
  completed from memory.

## How the table was checked

For all 64 hexagrams the lower and upper trigram from Chinese Wikisource ("X下Y上") equal the inner and outer trigram of the
English Wikipedia list (https://en.wikipedia.org/wiki/List_of_hexagrams_of_the_I_Ching). Each `lines` pattern is built from
the trigram lines in `trigrams.yaml`; the 64 patterns are distinct; and every 爻辞 label agrees with its line (九 = yang,
六 = yin, position 初 二 三 四 五 上). `packages/packs/m5-packs.test.ts` repeats these checks, with a pinned
lower/upper table and spot checks (1, 2, 3, 11, 12, 29, 30, 63, 64).

## Known gaps

- No translation is shipped, and no commentary (Ten Wings). English readers see only the short glosses.
- `bundle.md.hbs` is a minimal placeholder (`{{facts.primary}}`); the real bundle section is rendered in TypeScript by the
  `iching` adapter.
- No Simplified Chinese rendering of the classical text yet.

## Wikisource page revisions used (page: revision id)

中孚 10647425; 乾 2404991; 井 10645240; 兌 2404993; 剝 10645800; 升 10646879; 同人 10645635; 否 10645603; 咸 10646450; 噬嗑 10645753; 困 10647032; 坎 10646381; 坤 2404999; 大壯 10646529; 大有 10645712; 大畜 10646304; 大過 10645184; 夬 2405003; 姤 10646826; 家人 2405005; 小畜 10645530; 小過 10643238; 履 10647513; 屯 10643482; 巽 10644966; 師 2405011; 復 10643037; 恒 10646486; 損 10646704; 旅 10647234; 无妄 10645038; 既濟 2572417; 明夷 10644507; 晉 10646579; 未濟 10647450; 歸妹 10647182; 比 10645543; 泰 2106138; 渙 10647580; 漸 2560535; 益 10646726; 睽 10646622; 節 2405027; 臨 2106146; 艮 10647135; 萃 10647546; 蒙 10645379; 蠱 2106145; 觀 10645159; 解 10646666; 訟 10645409; 謙 2106142; 豐 10645290; 豫 10645735; 賁 2405035; 蹇 2405036; 遯 10645108; 隨 10645020; 離 10646424; 需 10643261; 震 10644930; 革 10643173; 頤 10643091; 鼎 10647086
