# Wording review: zh-CN and other text still waiting for the owner

Prepared 2026-11-05 for the owner. Each row is a string or pack entry that a document flags. Rows marked "found while
collecting" were noticed in the repo while checking; no document flags them. Nothing here is translated or changed. The
Status column records what the documents say today. Chinese terms are quoted in the prose.

## What is approved

- "侍从" (Page) and "隐士" (The Hermit) in the RWS deck: approved by you on 2026-11-01 (`docs/AGENT-RULES.md`, decision 1).
  `packages/packs/decks/rws-1909/ATTRIBUTION.md` says the same. ADR-0038 still calls them "not yet approved"; see contradiction 2.
- "骑士" (Rider), "三叶草" (Clover) and "船" (Ship), the Lenormand names: approved by name (ADR-0038).
- Horseshoe-7 and cross-6 were "unconfirmed" (decision 2); on 2026-11-05 you confirmed their position meanings as built-in packs (ADR-0053). That is a status decision, not an approval of the Chinese names.
- Not wording approvals: decision 4 (card names follow the interface language) is a rule; decision 3 (licence) is not about wording.

## What is not approved

Every other row in this file. The Status column says "pending" unless it says otherwise. No listed source flags a Settings
string, so the Settings section is empty.

Not listed, because no source flags them: the RWS names other than 侍从 and 隐士, the RWS zh-CN meanings (empty by design),
and zh-CN text outside the M5 areas.

Already changed, no action needed unless you disagree: ADR-0042 (L13) changed the Lenormand significator from 所问之人牌 to
代表牌, and the composer's "Duplicate" from 复制 to 创建副本.

## Contradictions between documents (read first)

1. **aett: 组 or 氏族?** The catalogs use both. `chooser.aett` (zh-CN `reading.ts`) says 弗雷尔氏族（Freyr）, 哈加尔氏族（Hagal）
   and 提尔氏族（Tyr）, that is 氏族. `facts.col.aett` says 组（aett）, `facts.cap.aetts` says 各组符文（aett）, and
   `facts.aettNone` says 无所属组（空白符文）, that is 组 (`zh-CN/methods.ts`). `m5-web-status.md` flags "aett as 氏族". The M5 review
   (`docs/security-review.md`, "Not verified") says the catalog uses 组（aett） while the handoff says 氏族, but it misses that
   `chooser.aett` already says 氏族. Its question 4 writes the term as 組/氏族 (traditional 組). Pick one term for all four keys.
2. **侍从 and 隐士.** ADR-0038 ("For the owner's review") says that, like 侍从 and 隐士, the strings "are not yet approved".
   AGENT-RULES decision 1 (2026-11-01) approves both. This file treats them as approved. The ADR sentence is stale.
3. **Your SPEC against ADR-0038.** The Lenormand names (SPEC 7.3), the suit words and joker names (SPEC 7.6), and the playing-card
   names (SPEC 7.10 item 4) are written in `SPEC.md`. ADR-0038 calls all of them unapproved, except 骑士, 三叶草 and 船. Decide
   whether SPEC text counts as your approval. This file treats them as pending.
4. **Runes and zh-CN.** `m5-packs-status.md` says the runes' zh-CN files "exist but are empty". There is no zh-CN file for the
   Elder Futhark: `packages/packs/decks/elder-futhark/` has only `meanings/en.yaml`, and `deck.yaml` says `locales: [ en ]`. ADR-0038
   says the same. The Lenormand does have an empty `meanings/zh-CN.yaml`. The handoff is wrong; the pack is right.
5. **代表牌 (significator).** ADR-0042 treats the change to 代表牌 as a fix. `m5-web-status.md` still flags 代表牌 for your review, so
   it stays pending. The Lenormand deck's zh-CN reading note still uses 所问之人 (see the Lenormand section). ADR-0042 did not reach it.

## Cards and decks

| Where | Current wording | Concern or question | Suggested alternative | Status |
|---|---|---|---|---|
| spread `horseshoe-7`, zh name (`scripts/generate-packs/spreads.ts`) | 马蹄形（7张） | Position meanings are placeholders (SPEC 7.9, SPEC 17 question 4). | None given. | Name pending. Positions confirmed 2026-11-05 (ADR-0053). |
| spread `cross-6`, zh name (same file) | 十字（6张） | Same as horseshoe-7. | None given. | Name pending. Positions confirmed 2026-11-05 (ADR-0053). |
| `petit-lenormand-36` and `playing-cards-52`, `meanings/zh-CN.yaml` | empty (`cards: {}`) | Empty on purpose (SPEC 7.10; ADR-0038). The UI falls back to English. | None given. | Pending (deliberate gap). |

## I Ching

All 64 rows are in `packages/packs/methods/iching/hexagrams.yaml`, keys `name.zh` and `name.en`. ADR-0038 says the Simplified names
and the English glosses were written from the meaning of each name, not from a translation, and are not yet approved. The M5 reviewer
compared the pinyin with what they know and found nothing wrong. In the rows below, "as above" in the Concern column means the
note at the top of this section, and "none given" means the source offers no alternative.

| Where | Current wording (zh / en / pinyin) | Concern or question | Suggested alternative | Status |
|---|---|---|---|---|
| hexagram 1 | 乾 / Heaven; the strong / Qián | as above | none given | pending |
| hexagram 2 | 坤 / Earth; the yielding / Kūn | as above | none given | pending |
| hexagram 3 | 屯 / Sprouting; difficulty at the start / Zhūn | as above | none given | pending |
| hexagram 4 | 蒙 / Veiled; the inexperienced / Méng | as above | none given | pending |
| hexagram 5 | 需 / Waiting / Xū | as above | none given | pending |
| hexagram 6 | 讼 / Dispute / Sòng | as above | none given | pending |
| hexagram 7 | 师 / The army; a host led / Shī | as above | none given | pending |
| hexagram 8 | 比 / Drawing close; alliance / Bǐ | as above | none given | pending |
| hexagram 9 | 小畜 / Small restraint / Xiǎo Xù | as above | none given | pending |
| hexagram 10 | 履 / Treading; conduct / Lǚ | as above | none given | pending |
| hexagram 11 | 泰 / Flourishing; things open / Tài | as above | none given | pending |
| hexagram 12 | 否 / Blockage; things closed / Pǐ | as above | none given | pending |
| hexagram 13 | 同人 / Fellowship / Tóng Rén | as above | none given | pending |
| hexagram 14 | 大有 / Great possession / Dà Yǒu | as above | none given | pending |
| hexagram 15 | 谦 / Humility / Qiān | as above | none given | pending |
| hexagram 16 | 豫 / Gladness; readiness / Yù | as above | none given | pending |
| hexagram 17 | 随 / Following / Suí | as above | none given | pending |
| hexagram 18 | 蛊 / Decay and its repair / Gǔ | as above | none given | pending |
| hexagram 19 | 临 / Approaching; overseeing / Lín | as above | none given | pending |
| hexagram 20 | 观 / Observing / Guān | as above | none given | pending |
| hexagram 21 | 噬嗑 / Biting through / Shì Kè | as above | none given | pending |
| hexagram 22 | 贲 / Adornment / Bì | as above | none given | pending |
| hexagram 23 | 剥 / Peeling away / Bō | as above | none given | pending |
| hexagram 24 | 复 / Return / Fù | as above | none given | pending |
| hexagram 25 | 无妄 / Without presumption; the unexpected / Wú Wàng | as above | none given | pending |
| hexagram 26 | 大畜 / Great restraint / Dà Xù | as above | none given | pending |
| hexagram 27 | 颐 / The jaws; nourishment / Yí | as above | none given | pending |
| hexagram 28 | 大过 / Great excess / Dà Guò | as above | none given | pending |
| hexagram 29 | 坎 / Water; the pit / Kǎn | as above | none given | pending |
| hexagram 30 | 离 / Fire; clinging / Lí | as above | none given | pending |
| hexagram 31 | 咸 / Mutual influence / Xián | as above | none given | pending |
| hexagram 32 | 恒 / Persistence / Héng | as above. ADR-0038 gives 恒 as the Simplified form of 恆. | 恆 (the traditional form, per ADR-0038) | pending |
| hexagram 33 | 遁 / Withdrawal / Dùn | as above. ADR-0038 gives 遁 as the Simplified form of 遯. | 遯 (the traditional form, per ADR-0038) | pending |
| hexagram 34 | 大壮 / Great strength / Dà Zhuàng | as above | none given | pending |
| hexagram 35 | 晋 / Advancing / Jìn | as above | none given | pending |
| hexagram 36 | 明夷 / Brightness wounded / Míng Yí | as above | none given | pending |
| hexagram 37 | 家人 / The household / Jiā Rén | as above | none given | pending |
| hexagram 38 | 睽 / Estrangement / Kuí | as above | none given | pending |
| hexagram 39 | 蹇 / Halting; difficulty / Jiǎn | as above | none given | pending |
| hexagram 40 | 解 / Release / Jiě | as above | none given | pending |
| hexagram 41 | 损 / Decrease / Sǔn | as above | none given | pending |
| hexagram 42 | 益 / Increase / Yì | as above | none given | pending |
| hexagram 43 | 夬 / Resolve; breaking through / Guài | as above | none given | pending |
| hexagram 44 | 姤 / Encounter / Gòu | as above | none given | pending |
| hexagram 45 | 萃 / Gathering / Cuì | as above | none given | pending |
| hexagram 46 | 升 / Ascending / Shēng | as above | none given | pending |
| hexagram 47 | 困 / Confinement; exhaustion / Kùn | as above | none given | pending |
| hexagram 48 | 井 / The well / Jǐng | as above | none given | pending |
| hexagram 49 | 革 / Shedding the old; radical change / Gé | as above | none given | pending |
| hexagram 50 | 鼎 / The cauldron / Dǐng | as above | none given | pending |
| hexagram 51 | 震 / Thunder; shaking / Zhèn | as above | none given | pending |
| hexagram 52 | 艮 / Mountain; stopping / Gèn | as above | none given | pending |
| hexagram 53 | 渐 / Gradual advance / Jiàn | as above | none given | pending |
| hexagram 54 | 归妹 / The bride goes home / Guī Mèi | as above | none given | pending |
| hexagram 55 | 丰 / Abundance / Fēng | as above | none given | pending |
| hexagram 56 | 旅 / The traveller / Lǚ | as above | none given | pending |
| hexagram 57 | 巽 / Wind; penetrating / Xùn | as above | none given | pending |
| hexagram 58 | 兑 / Lake; joy / Duì | as above | none given | pending |
| hexagram 59 | 涣 / Dispersing / Huàn | as above | none given | pending |
| hexagram 60 | 节 / Measure; limits / Jié | as above | none given | pending |
| hexagram 61 | 中孚 / Sincerity at the centre / Zhōng Fú | as above | none given | pending |
| hexagram 62 | 小过 / Small excess / Xiǎo Guò | as above | none given | pending |
| hexagram 63 | 既济 / Already across; completed / Jì Jì | as above | none given | pending |
| hexagram 64 | 未济 / Not yet across; unfinished / Wèi Jì | as above | none given | pending |
| all 64: `judgment_zh`, `lines_zh`, `extra_line_zh` (hexagrams 1 and 2) | Classical text in traditional characters (source text) | The classical text is traditional while `name.zh` is Simplified. ADR-0038 asks whether you want a Simplified rendering. | A Simplified rendering, if you want one (not written here) | pending (question open) |

## Lenormand

Names are the `name.zh` values in `packages/packs/decks/petit-lenormand-36/deck.yaml`, card keys "01" to "36". ADR-0038 says only
骑士, 三叶草 and 船 were approved by name. The other 33 come from the SPEC 7.3 list and are pending. None of the names has an
alternative in the sources.

| Where | Current wording (zh-CN, English name) | Concern or question | Suggested alternative | Status |
|---|---|---|---|---|
| card "01" | 骑士 (Rider) | Approved by name | none given | approved |
| card "02" | 三叶草 (Clover) | Approved by name | none given | approved |
| card "03" | 船 (Ship) | Approved by name | none given | approved |
| card "04" | 房屋 (House) | Not approved (ADR-0038) | none given | pending |
| card "05" | 树 (Tree) | Not approved (ADR-0038) | none given | pending |
| card "06" | 云 (Clouds) | Not approved (ADR-0038) | none given | pending |
| card "07" | 蛇 (Snake) | Not approved (ADR-0038) | none given | pending |
| card "08" | 棺材 (Coffin) | Not approved (ADR-0038) | none given | pending |
| card "09" | 花束 (Bouquet) | Not approved (ADR-0038) | none given | pending |
| card "10" | 镰刀 (Scythe) | Not approved (ADR-0038) | none given | pending |
| card "11" | 鞭子 (Whip) | Not approved (ADR-0038) | none given | pending |
| card "12" | 鸟 (Birds) | Not approved (ADR-0038) | none given | pending |
| card "13" | 孩子 (Child) | Not approved (ADR-0038) | none given | pending |
| card "14" | 狐狸 (Fox) | Not approved (ADR-0038) | none given | pending |
| card "15" | 熊 (Bear) | Not approved (ADR-0038) | none given | pending |
| card "16" | 星星 (Stars) | Not approved (ADR-0038) | none given | pending |
| card "17" | 鹳 (Stork) | Not approved (ADR-0038) | none given | pending |
| card "18" | 狗 (Dog) | Not approved (ADR-0038) | none given | pending |
| card "19" | 高塔 (Tower) | Not approved (ADR-0038) | none given | pending |
| card "20" | 花园 (Garden) | Not approved (ADR-0038) | none given | pending |
| card "21" | 山 (Mountain) | Not approved (ADR-0038) | none given | pending |
| card "22" | 十字路口 (Crossroads) | Not approved (ADR-0038) | none given | pending |
| card "23" | 老鼠 (Mice) | Not approved (ADR-0038) | none given | pending |
| card "24" | 心 (Heart) | Not approved (ADR-0038) | none given | pending |
| card "25" | 戒指 (Ring) | Not approved (ADR-0038) | none given | pending |
| card "26" | 书 (Book) | Not approved (ADR-0038) | none given | pending |
| card "27" | 信 (Letter) | Not approved (ADR-0038) | none given | pending |
| card "28" | 男人 (Man) | Not approved (ADR-0038) | none given | pending |
| card "29" | 女人 (Woman) | Not approved (ADR-0038) | none given | pending |
| card "30" | 百合 (Lily) | Not approved (ADR-0038) | none given | pending |
| card "31" | 太阳 (Sun) | Not approved (ADR-0038) | none given | pending |
| card "32" | 月亮 (Moon) | Not approved (ADR-0038) | none given | pending |
| card "33" | 钥匙 (Key) | Not approved (ADR-0038) | none given | pending |
| card "34" | 鱼 (Fish) | Not approved (ADR-0038) | none given | pending |
| card "35" | 锚 (Anchor) | Not approved (ADR-0038) | none given | pending |
| card "36" | 十字架 (Cross) | Not approved (ADR-0038) | none given | pending |
| `reading_conventions`, zh-CN note (`deck.yaml`, line 23) | 紧邻所问之人（男人或女人牌）的牌会修饰它。 | Found while collecting. It uses 所问之人 for the querent card, while the code now uses 代表牌 for the significator (ADR-0042). | none given | pending (disagrees with ADR-0042's term) |

## Runes

| Where | Current wording | Concern or question | Suggested alternative | Status |
|---|---|---|---|---|
| `elder-futhark` deck, `locales` | no zh-CN names at all (glyph and English name only) | Deliberate (ADR-0038; SPEC 7.5). The owner may want Chinese names. Until then the UI falls back to English (decision 4). | none given | pending (deliberate gap) |
| `elder-futhark`, `orientation_model`, reversed label (en) and `facts.orientation` (zh-CN) | Merkstave; zh-CN shows 逆位（Merkstave） | An English term inside Chinese text. Flagged in `m5-web-status.md`. | none given | pending |
| `elder-futhark`, key `blank` | Blank (Wyrd), no meaning | ADR-0038 flags the blank rune as a modern addition with no meaning. Keep or drop is the owner's call. | none given | pending |
| `chooser.aett`, `facts.col.aett`, `facts.cap.aetts`, `facts.aettNone` (zh-CN `reading.ts`, `methods.ts`) | 氏族 (chooser) / 组（aett） (facts) | Two terms for one thing. See contradiction 1. | none given; pick one term | disagreement between documents |

## Playing cards

| Where | Current wording | Concern or question | Suggested alternative | Status |
|---|---|---|---|---|
| `playing-cards-52`, `suit_names` (hearts, diamonds, clubs, spades) | 红心 / 方块 / 梅花 / 黑桃 | ADR-0038 has them pending. The same words are in SPEC 7.6 and 7.10 (see contradiction 3). | none given | pending |
| `playing-cards-52`, 52 card names (keys `hearts-a` to `spades-k`) | for example 红心A, 红心10, 黑桃J, 黑桃Q, 黑桃K | ADR-0038 has them pending. A, J, Q and K are letters, as in SPEC 7.10 item 4. | none given | pending |
| `playing-cards-52`, keys `joker-red` and `joker-black` | 鬼牌（红） / 鬼牌（黑） | ADR-0038: "some say" 大王 / 小王 instead. | 大王 / 小王 (ADR-0038) | pending |

## Interface: reading page

| Where | Current wording (zh-CN / en) | Concern or question | Suggested alternative | Status |
|---|---|---|---|---|
| `cast.title` | 易经起卦 / I Ching cast | Flagged in `m5-web-status.md`. | none given | pending |
| `cast.classical` | 经文（公有领域，来自方法包，并非 Seshatlas 所写） / Classical text (public domain, from the method pack; not written by Seshatlas) | Flagged in `m5-web-status.md`. | none given | pending |
| `cast.derived` and `facts.lead` (the lead line) | 推导出的事实（不是解读） / Derived facts (not an interpretation) | Flagged: the lead line "derived facts, not an interpretation". | none given | pending |
| `iching.lineName` | 第{n}爻, then （最下） or （最上） chosen by `pos` / Line {n}, then (bottom) or (top) | Flagged in `m5-web-status.md`. | none given | pending |
| `hexagram.relating` and `hexagram.nuclear` | 变卦 / 互卦 (English: Relating hexagram / Nuclear hexagram) | Flagged: the mapping of 互卦 and 变卦 to nuclear and relating. | none given | pending |
| `hexagram.noChanging` | 无 / none | Flagged in `m5-web-status.md`. | none given | pending |
| `detail.warn.*` (5 keys, the "notes on this reading" list), for example `detail.warn.hexagramTable`: 这里没有安装卦表，所以卦只显示编号。 | as shown | Flagged as new zh-CN wording. | none given | pending |
| `layout.scrollHint` | 左右滑动可查看全部 {cols} 列 / Scroll sideways to see all {cols} columns | Flagged as new zh-CN wording. | none given | pending |
| `wizard.significatorName` | 写下代表牌 / Name the significator | Flagged: "Name the significator" wording. | none given | pending |
| `wizard.role.significator`, `wizard.addRole.significator`, `facts.cap.significator` | 代表牌, 添加代表牌, 代表牌（由你指定） / Significator | Flagged: 代表牌 for significator. See contradiction 5. | none given | pending |
| `llm.export.role` (`reader`) and `browse.filter.author` | 解读者 / did the reading; Interpretation by | Flagged: the reader labels (解读者). | none given | pending |

## Interface: facts panel

| Where | Current wording (zh-CN / en) | Concern or question | Suggested alternative | Status |
|---|---|---|---|---|
| `facts.col.house`, `facts.cap.houses`, `layout.house`, `layout.houseOnly` | 宫位, 第 {house} 宫 / House, House {house} | Flagged: 宫位 for house. | none given | pending |
| `facts.col.chebyshev` and `facts.col.manhattan` | 切比雪夫距离（斜走算一步）, 曼哈顿距离（只走直线） / Chebyshev (diagonal counts one step), Manhattan (straight steps only) | Flagged: the two distance names. | none given | pending |
| `facts.repeat` (`triple`, `quad`) | 三张同点, 四张同点 / Three of a kind, Four of a kind | Flagged: the two repeat names. | none given | pending |
| `facts.orientation` (`merkstave`) | 逆位（Merkstave） / Merkstave | Flagged in `m5-web-status.md` as new zh-CN wording. | none given | pending |

## Interface: composer

| Where | Current wording | Concern or question | Suggested alternative | Status |
|---|---|---|---|---|
| `persona.reflective-guide` title (`packages/packs/prompts/default-prompts/prompts.yaml`, line 26; generator `scripts/generate-packs/prompts.ts`, line 50) | 反思型解读者（适用于任何方法） / Reflective reader (any method) | Found while collecting. New in M5 (ADR-0041). It uses 解读者 like the reader labels above. | none given | pending (follows the reader-label decision) |

No composer string is flagged in the sources. ADR-0042 already changed 复制 to 创建副本.

## Interface: settings

None. No listed source flags a Settings string.

## Other

| Where | Current wording | Concern or question | Suggested alternative | Status |
|---|---|---|---|---|
| `library.inputKind`, value `chart` (`zh-CN/methods.ts`) | 命盘 / chart | Flagged in `m5-web-status.md` ("命盘"). | none given | pending |
| `packages/packs/methods/iching/trigrams.yaml`, all 8 rows (names, attributes, families, zh and en) | e.g. 乾 / Heaven, attribute 健 / strong, family 父 / father | Found while collecting. No document flags them. They come from the same agent-written pack as the hexagram names (ADR-0038). | none given | pending (not reviewed) |

## zh-TW (machine converted, unreviewed)

ADR-0044. Every zh-TW UI string is generated from zh-CN (`apps/web/src/lib/i18n/zh-TW/`, OpenCC `s2twp` plus the curated terms
in `zh-TW/overrides.ts`), and Simplified-only pack text is converted character by character for display. No native reader has
looked at either. Taiwan versus Mainland choices worth a look; change the term in `overrides.ts` and run
`corepack pnpm i18n:zh-tw`:

| Meaning | zh-CN | zh-TW now | Other option | Status |
|---|---|---|---|---|
| token (access token) | 令牌 | 令牌 | 權杖 | pending |
| redaction ("脱敏") | 脱敏 | 遮蔽 | 去識別化 | pending |
| trash | 回收站 | 垃圾桶 | 資源回收筒 | pending |
| mirror (the Markdown copy) | 镜像 | 鏡像 | 映像 | pending |
| view / open / connect / project | 查看, 打开, 连接, 项目 | 檢視, 開啟, 連線, 專案 | 查看, 打開, 連接, 項目 | pending |
| import / export, add, create, default | 导入/导出, 添加, 创建, 默认 | 匯入/匯出, 新增, 建立, 預設 | 導入/導出, 添加, 創建, 默認 | pending |
| access, configuration, quality, client | 访问, 配置, 质量, 客户端 | 存取, 設定, 品質, 用戶端 | 訪問, 配置, 質量, 客戶端 | pending |
| quotation marks | “…” | 「…」 | “…” | pending |
| Pentacles, Cups (suit names, converted from the pack) | 星币, 圣杯 | 星幣, 聖杯 | 錢幣, 聖盃 | pending |
| Page, Hermit (approved in decision 1) | 侍从, 隐士 | 侍從, 隱士 | none | approved as zh-CN; zh-TW is the same words in Traditional characters |

Also unreviewed: card-language names for decks (a deck that ships no `zh-TW` entry shows converted text), the lunar terms
(農曆, 閏月, 節氣), and the hexagram names the I Ching pack writes in Simplified (既济 shows as 既濟). The classical judgment
and line texts are not converted.

## Chart language (ADR-0058, 2026-11-06)

New zh-CN text, written by an agent and not yet read by you. zh-TW is generated from it.

| Where | Current wording | Concern or question | Suggested alternative | Status |
|---|---|---|---|---|
| `charts.lang.label` (control on the Birth charts section) | 排盘语言 | "排盘" is the word the Charts settings already use for "chart". | 命盘语言 | pending |
| `charts.lang.auto` | 与界面相同 | Short for the narrow control; "界面" is the interface word used elsewhere. | 跟随界面语言 | pending |
| `charts.lang.note.ziwei` | 英文的星曜与宫位名称是排盘库的意译，中文名称才是通行的叫法。 | "通行的叫法" (the standard names) is a claim about usage. | 英文的星曜与宫位名称是排盘库的意译；以中文名称为准。 | pending |
| `charts.lang.note.bazi` | 八字术语本身就是中文，所以这里保持中文；英文只为十神和五行加上注释。 | "注释" for a gloss; 十神 and 五行 are the terms the chart already uses. | none given | pending |
| `charts.lang.note.western` | 正在使用的排盘数据包里，部分星体或相位没有这种语言的名称，这些名称显示为英文。 | "数据包" is the pack word of Settings, Packs. | none given | pending |
| `charts.lang.setHint` | 用于排盘中的文字（星曜与宫位名称、行星与星座、八字术语、表头和说明）…… | Long; lists what changes on purpose. | none given | pending |
| `charts.copy.langAuto` | 与排盘语言相同 | Replaces 界面语言: the copy now follows the chart language. | none given | pending |

## How to resolve an item

1. Find the row. The "Where" column gives the file and key. For a hexagram, the number is in `hexagrams.yaml`. For a card, it is the
   card key in `deck.yaml`.
2. Catalog keys: edit `apps/web/src/lib/i18n/zh-CN/<area>.ts`. If the English changes too, edit the same key in
   `apps/web/src/lib/i18n/en/<area>.ts`. Keep the ICU argument names the same as in English (ADR-0011).
3. Hand-written pack data: `packages/packs/decks/<deck>/deck.yaml`, `packages/packs/decks/<deck>/meanings/*.yaml`,
   `packages/packs/methods/iching/hexagrams.yaml` and `trigrams.yaml`. Generated files, such as
   `packages/packs/prompts/default-prompts/prompts.yaml` and the spreads under `packages/packs/spreads/`, come from
   `scripts/generate-packs/`. Change the generator and regenerate. A direct edit to a generated file is overwritten the next time
   the generator runs.
4. Run `corepack pnpm check` and fix what it reports. Do not run a formatter over `docs/*.md`, `SPEC.md` or `README.md`.
5. Change the Status here, and tell the agent so that ADR-0038 can be updated.

## Beginner mode help texts (M8.0 and M8.2, 2026-11-08)

New zh-CN text, written by an agent from the meaning of the English and not yet read by you. zh-TW is generated from it. Each row is one term of the (i) buttons: its title, then its short text (the longer "More" text is in `apps/web/src/lib/i18n/zh-CN/help.ts`). The texts say what a word in the app means; none of them says what a card, a chart or a person means.

| Where | Current wording | Concern or question | Suggested alternative | Status |
|---|---|---|---|---|
| `help.open` (the popover) | 关于“{term}” | none given | none given | pending |
| `help.close` (the popover) | 关闭 | none given | none given | pending |
| `help.more` (the popover) | 更多 | none given | none given | pending |
| `help.less` (the popover) | 收起 | none given | none given | pending |
| `help.moreOf` (the popover) | 更多关于“{term}” | none given | none given | pending |
| `help.from` (the popover) | 来源：{from}。 | none given | none given | pending |
| `help.from.app` (the popover) | 本应用 | none given | none given | pending |
| `help.footer` (the popover) | 这里只解释词语，不解读你的牌。 | none given | none given | pending |
| `help.app.bundle` | 导出内容: 从一次占卜整理出来的文字，方便你自己粘贴给 AI 助手。 | none given | none given | pending |
| `help.app.pending` | 待确认: 应用提出、正等你决定的文字。你确认之前，它在任何地方都不算数。 | none given | none given | pending |
| `help.app.orientation` | 朝向: 抽到牌时它摆放的方式，以旋转的度数记录。哪些度数叫什么名字（例如正位），由牌组决定。 | "朝向" and "区间" (band) follow the existing dial strings. The body says 0° is upright and the angle grows clockwise: check that this is how you picture the dial. | none given | pending |
| `help.app.method` | 占卜方法: 你记录的占卜种类，例如塔罗、雷诺曼、扑克牌、卢恩符文或易经。每种方法有自己录入牌或起卦结果的方式。 | The screens call the field 方法 and the pack kind 占卜方法; the term uses 占卜方法 in its title. | none given | pending |
| `help.app.revision` | 修订: 一次占卜记录的带编号的旧版本。修改时间、地点、问题、牌组、牌阵、牌或起卦结果时，会保留一个修订。 | none given | none given | pending |
| `help.app.interpretation` | 解读: 针对一次占卜写下的文字：可以是你自己写的，是从 AI 助手那里粘贴来的回复，也可以是某个应用提出的。每一条都记着作者。 | none given | none given | pending |
| `help.app.calendar-context` | 历法与天象: 根据占卜的时间推算出来的事实，例如农历日期和月相。它们是计算结果，不是解读。 | none given | none given | pending |
| `help.app.meaning-layers` | 含义从哪里来: 一张牌的含义由几层叠成：牌组自带的文字、牌义叠加包，以及你自己的笔记。每一部分都会标明它来自哪一层。 | none given | none given | pending |
| `help.app.pack` | 卡包: 给应用增加内容的一组文件：牌组、牌阵、牌义、提示词或占卜方法。其中一些是内置的。 | none given | none given | pending |
| `help.app.licence` | 许可协议: 卡包作者对使用其中文件所给出的条件，用简短的 SPDX 代码表示，例如 MIT 或 CC0-1.0。应用显示的是卡包自己声明的内容。 | none given | none given | pending |
| `help.app.position-stack` | 可叠放: 同一个牌阵位置上是否可以放不止一张牌。 | none given | none given | pending |
| `help.app.stats-pool` | 牌池: 放在一起统计的牌。同一种方法、牌数相同的牌组共用一个牌池，所以牌名对得上的两副牌会算作一个。 | 牌池 follows `stats.freq.title` and the pool line. | none given | pending |
| `help.app.stats-expected` | 期望值: 如果牌池里每张牌的机会均等，每张牌应出现的次数：统计的牌数除以整副牌的张数。 | none given | none given | pending |
| `help.app.stats-ratio` | 与期望值之比: 一张牌出现的次数除以它的期望值。1 表示和平均分布一样多，2 表示是平均分布的两倍。 | none given | none given | pending |
| `help.app.stats-p-value` | p 值: 假设每张牌机会均等，一个次数有多不寻常；用精确的双侧二项检验算出。数值越小，这个次数越不寻常。 | none given | none given | pending |
| `help.app.stats-n` | 样本量 (n): 这个牌池里统计的牌数：所选占卜里摆出的每一张牌，重复出现的牌每次都算。 | none given | none given | pending |
| `help.app.reading-roles` | 问卜者、占卜者、被提及: 一个条目和一次占卜的关联方式。问卜者：这次占卜是为谁做的。占卜者：由谁来占卜。被提及：在文字里用 @ 点了名。 | 问卜者 / 占卜者 / 被提及 follow `entities.role`. | none given | pending |
| `help.app.tokens` | Token: 语言模型计算文字量的单位，大致相当于一个短词或几个字母。Token 预算是你给导出内容设定的篇幅上限。 | "Token" stays in Latin letters, as in the label "Token 预算". | none given | pending |
| `help.app.template` | 提示词模板: 放在导出内容开头的指令，由若干指令块按你选的顺序组成。内置模板不会被改动，你可以保存自己的副本。 | none given | none given | pending |
| `help.app.trailer` | 尾注: AI 回复末尾的一小段 JSON，以 seshatlas_trailer 标记，用应用能读取的格式列出回复的摘要、主题和预测。 | Called 尾注 here, as the built-in prompt blocks do (JSON 尾注); the paste screen says "末尾的结构化部分". | none given | pending |
| `help.app.open-loop` | 待回顾: 还在等你记录结果的预测。它的回顾日期一过，或在未来七天内，就会出现在这里。 | none given | none given | pending |
| `help.app.ics-feed` | 日历订阅: 一个私密的网址，日历应用可以订阅它。每条等待回顾的预测，在里面都是一个 30 分钟的日程。 | none given | none given | pending |
| `help.app.follow-up` | 后续记录: 你事后补写的一条记录，说明实际发生了什么，包含你自己对结果的判断，还可以打分。只有你自己能写。 | Uses 后续记录, the existing word of the filters and the statistics table. | none given | pending |
| `help.app.export-record` | 导出记录: 每次有导出内容离开应用，应用都会留下一条记录：何时、去了哪里（复制、下载，或发给已连接的应用）、哪种导出内容、用了哪种脱敏和哪个模板。 | none given | none given | pending |
| `help.app.prediction` | 预测: 你或 AI 助手写下的一句话（可带时间范围），留作日后核对。Seshatlas 自己从不做预测。 | none given | none given | pending |
| `help.app.redaction` | 脱敏: 导出内容离开应用之前，先隐去其中人物的名字。已保存的占卜不会被改动。 | Written in M8.0. The Export page labels the same control 隐私处理 and Settings says 脱敏; both are in use. | none given | pending |
| `help.app.mcp` | MCP: 模型上下文协议：AI 程序向服务器查询信息、并向它提交文字的一种通用方式。Seshatlas 可以为你批准的程序充当这样的服务器。 | The short text spells MCP out as 模型上下文协议. Is the expansion wanted, or only the letters? | none given | pending |
| `help.app.risk-level` | 风险级别: 一项权限让应用能看到或做到多少：低、中等或高。高风险的权限不会替你预先勾选。 | The body repeats 低风险 / 中等风险 / 高风险 from `mcp.risk.label`. | none given | pending |
| `help.app.scope` | 权限: 应用可以申请的一种访问，例如读取你已确认的解读。给哪些由你决定。 | Titled 权限 because that is the screens' word; English calls it "Permission (scope)". | none given | pending |
| `help.app.redirect-address` | 回调地址: 你回应连接请求之后，浏览器被送回的地址。它是应用注册时提供的。 | none given | none given | pending |
| `help.app.age-encryption` | age 加密: 一种小巧、通用的文件加密方式，用一对密钥锁住文件。新的备份用你的公钥加密，只有你的私钥能打开。 | Written "age 加密", as the backups line says "age 密钥". | none given | pending |
| `help.app.mirror` | 纯文件镜像: 把你的日记存成数据文件夹里普通的 Markdown 和 YAML 文件，按需写出，夜间任务也会写。不用 Seshatlas 也能读。 | none given | none given | pending |
| `help.app.search-words` | 搜索如何匹配: 你输入的每个词都必须出现在这次占卜里，顺序不限。词的一部分也算匹配，没有任何特殊语法。 | none given | none given | pending |
| `help.app.tags` | 标签: 你给一次占卜贴上的简短标记，方便以后找到它。输入后按回车或逗号即可添加。 | none given | none given | pending |
| `help.app.saved-filter` | 已保存的筛选: 你用一个名字保存下来的一组时间线筛选条件。它出现在时间线上方，点一下就能再次套用同样的条件。 | Uses 已保存的筛选, the existing section title. | none given | pending |

## Tarot glossary, the built-in guide (M8.3 pilot, 2026-11-08)

New zh-CN text in `packages/packs/guides/tarot-glossary/terms/zh-CN.yaml`: 31 terms, written by an agent from the same sources as the English (not translated from it), draft and not yet read by you. zh-TW is generated from it. No Chinese
book on tarot terms could be opened, so the established wording below rests on the app's own words, the deck pack's Chinese card names and the Chinese Wikipedia articles (a pointer only: the 塔罗牌 article carries a
warning about poor translation). Each row is a rendering that is **not settled**; the headword used in the glossary is in the second column, and every other form is listed as an alias so that a search finds it.

| Where | Current wording | Concern or question | Suggested alternative | Status |
|---|---|---|---|---|
| `tarot:arcana`, `tarot:major-arcana`, `tarot:minor-arcana` | 阿卡纳, 大阿卡纳, 小阿卡纳 | The app uses 大阿卡纳 (`browse.ts`, `reading.ts`) and also 大阿卡那 and 小阿卡那 (`stats.ts`); the Chinese Wikipedia titles say 大阿尔克那 and 小阿尔克那. Three spellings of one word. | Pick one for the app and the glossary; 阿卡纳 is the form most of the interface uses. | pending |
| `tarot:trump` | 主牌（trump） | Chinese Wikipedia lists 主牌 and 王牌 as names for the major arcana and uses 主牌 for the trump of bridge; 将牌 is the other common word for a trump but no source read here uses it. 王牌 also means "ace" or "best card". | 主牌 for the card-game sense, 大阿卡纳 for the 22 cards. | pending |
| `tarot:suit` | 花色 | `stats.ts` writes 牌组 for the suits (`part, select, ... suits {牌组}`), while 牌组 means a whole deck everywhere else (`wizard.deck`, `wizard.step.deck`). One word, two meanings in the interface. | Use 花色 for a suit in `stats.ts`. | pending |
| `tarot:pentacles` | 星币 | Chinese Wikipedia and most Chinese tarot text write 钱币 or 金币; 星币 is the deck pack's name (SPEC anchor). The glossary lists both. | Keep 星币 in the pack and say so in the glossary, or change the pack. | pending |
| `tarot:page` | 侍从 | Approved by you on 2026-11-01 (侍者 rejected). The glossary says "Seshatlas 的中文牌名用“侍从”" and lists 侍者 as an alias. | None. | approved |
| `tarot:court-card` | 宫廷牌 | `stats.ts` says 宫廷牌, while `methods.ts` says 人头牌 for the J, Q, K of playing cards. The glossary keeps 宫廷牌 for the tarot and lists 人头牌 as an alias. | Keep the two words apart. | pending |
| `tarot:ace` | 首牌 | The deck pack writes 权杖首牌; Chinese Wikipedia writes 权杖A. | Keep 首牌. | pending |
| `tarot:rank` | 点数 | The word the interface uses for the rank of a playing card (`点数加花色`). For a tarot court card 点数 reads oddly (the Page has no "points"); 等级 is the alternative and is an alias. | 点数, or a word for "place in the suit". | pending |
| `tarot:pip-card` | 数字牌 | The usual Chinese phrase, but none of the sources read uses it (Chinese Wikipedia says 编号由 Ace 至 10). | Keep. | pending |
| `tarot:querent`, `tarot:reader` | 问卜者, 占卜者 | The interface words (`entities.ts`). Chinese Wikipedia uses 占卜师 and 解牌师 for the person who reads; those are aliases. | Keep the interface words. | pending |
| `tarot:significator` | 代表牌 | Already flagged in `m5-web-status.md`; the glossary follows the interface. | Keep. | pending |
| `tarot:clarifier` | 澄清牌 | The interface word. Waite has no such card, so there is no classical rendering to compare with. | Keep. | pending |
| `tarot:spread`, `tarot:position`, `tarot:layout`, `tarot:draw` | 牌阵, 牌位, 摆放, 抽牌 | 牌阵 and 牌位 are the interface words. 摆放 is chosen for "layout" because the interface says 自由摆放; 抽牌 is natural usage that no source read defines. | Keep. | pending |
| `tarot:spread` (Waite's methods) | 凯尔特法 | Waite's *Ancient Celtic Method* is rendered 凯尔特法 here; the spread most people know is the 凯尔特十字牌阵. The built-in spread pack is called 凯尔特十字. | Say 凯尔特十字 where the pack's spread is meant. | pending |
| `tarot:correspondence` | 对应 | Alternatives: 配属 (used in writing about the Golden Dawn), 对应表. | Keep 对应. | pending |
| `tarot:golden-dawn` | 黄金黎明协会 | The Chinese Wikipedia form. 协会 renders "Order"; some writers use 教团. | Keep. | pending |
| `tarot:rws`, `tarot:page`, `tarot:golden-dawn` and others | 韦特, 莱德, 史密斯 | 韦特 is the deck pack's form; Chinese Wikipedia also writes 伟特, and 莱德 for Rider. The given names Pamela, William, Samuel, Israel and the surnames Westcott, Mathers, Regardie, Gaudet and Court de Gébelin are left in Latin letters because no settled Chinese form was found (克劳利 for Crowley is the Chinese Wikipedia form). | Decide a transliteration policy for names. | pending |
| `tarot:correspondence` | decan | Left in Latin letters: no settled Chinese form was found for a ten-degree division of a sign. | A Chinese term from the 占星 glossary (M8.4). | pending |
| `tarot:trump` | 吃墩游戏 | The Chinese for "trick-taking game", natural usage that no source read defines. | Keep. | pending |

## M8 guides and Beginner mode wording (2026-11-08)

Copied word for word from the status files in `docs/handoffs/`; the file's own numbering is kept. Nothing here is translated, judged or merged. The three sections after the guides hold strings that agents wrote and that no person has read.

### Lenormand and playing cards

Source: `docs/handoffs/m83-lenormand-playing-status.md`

Lenormand:

- 1. **雷诺曼** as the headword for the deck is the app's word ("雷诺曼（36张）"). 勒诺曼, 雷诺曼卡 and 雷诺曼牌 are common elsewhere; none was in a source I could read. **Marie Anne Lenormand** and every author named in the text (Riding, Wen, Greer, Labyrinthos, Prisma Visions, McLeod, Decker, Depaulis, Dummett, Hechtel, Bieling, Steinbach) stay in Latin letters.
- 2. **希望之戏** for *Das Spiel der Hoffnung / Game of Hope* is my rendering; no Chinese source was found. Alternatives: 希望游戏, 希望之局.
- 3. **扑克牌对应** for *inset* is the app's phrase; the tradition's word is not settled in Chinese. The card chooser says 扑克牌对应; the deck description says 其扑克牌对应.
- 4. **大牌阵** for *Grand Tableau* is the app's spread name. No Chinese source seen.
- 5. **宫位** / **第 n 宫** for *house* is the app's word. It is also the word for the houses of Western astrology and the palaces of 紫微斗数; the three guides will use it for three different things. Decide whether the Lenormand houses need a different word (for example 牌位 or 屋).
- 6. **在自己的宫位** is the app's column name.
- 7. **代表牌** for *significator / signifier* is the app's word and matches the tarot glossary. Riding's other names (charged card, key card, focus card, theme card, topic card, person card) are left in English. "Charging" is explained, not translated.
- 8. **牌对**, **相邻牌对**, **对角牌对**, **马步（骑士步）**, **镜像** are the app's captions. "走 L 形" for the shape of the knight's move is my wording. 马步 in Chinese chess is the horse's move; the app's own pairing 马步（骑士步）was kept.
- 9. **雷诺曼九宫格** for the 3x3 box is the app's spread name; 九宫格 is also used for other nine-cell grids. The centre position's name is left as **Focus** (the spread has no Chinese label for it).
- 10. **Card names in the text** (骑士, 三叶草, 船, 十字架, 男人, 女人) are the deck pack's; ADR-0038 says only 骑士, 三叶草 and 船 were approved by the owner by name.
- 11. The **names of the two Wikipedias and the "small" and "large" deck** (“小”/“大”牌组) are my rendering of German Wikipedia's „kleine" and „große".

Playing cards:

- 12. **纸牌占卜** for *cartomancy* is taken from Chinese Wikipedia's list of divination methods and from the deck pack's description. 扑克牌占卜 and 牌卡占卜 are also seen; no source read settles the choice.
- 13. **花色**, **点数**, **人头牌** are the app's words. The aliases **红桃**, **草花**, **小丑牌**, **百搭牌** are from Chinese Wikipedia (which gives 红心 as the main name and 红桃 as another). The German suit names **栎果, 绿叶, 红心, 铃铛** are Chinese Wikipedia's traditional forms converted to Simplified by me.
- 14. **K, Q, J** are written as letters because no source read settles 国王 / 王后 (皇后) / 侍从 (杰克) for the playing-card ranks.
- 15. **鬼牌** (deck card names "鬼牌（红）" and "鬼牌（黑）") against **大小王** (the facts-table row). Chinese Wikipedia says 大王 is the coloured joker and 小王 the single-colour one; the app's jokers are red and black, and the match is not stated anywhere. One word, or both, for the whole app?
- 16. **法国牌** for *French cards* is Chinese Wikipedia's literal gloss of *jeu de cartes français*.
- 17. **一对、三张同点、四张同点** as one headword is a list of the app's three words; **超过四张** is the app's “More than four”.

### Runes and spreads

Source: `docs/handoffs/m83-runes-spreads-status.md`

Runes (taken from Chinese Wikipedia 盧恩字母 and 萌娘百科 where a rendering exists there):

- **氏族（aett）** as the headword, **组** as an alias. The catalogs use both (`chooser.aett` says 氏族, `facts.col.aett` says 组); WORDING-REVIEW contradiction 1 already asks the owner to pick one. No Chinese source for the term was found; the word stays in Latin letters beside it.
- **符文** (headword) with 卢恩, 卢恩字母, 卢恩文字, 如尼文, 路尼字母 as aliases: Chinese Wikipedia lists 盧恩字母, 路尼字母, 如尼字母 and says 盧恩符文 is the usual name in divination and games. The app uses 卢恩符文 (the scope) and 符文 (the method). Which one the owner prefers is open.
- **弗萨克 / 古弗萨克 / 后弗萨克 / 弗托克**: Chinese Wikipedia writes 弗薩克文, 古弗薩克文, 後弗薩克文, 弗托克文; 萌娘百科 writes 古弗萨克, 后弗萨克. The gcores article uses 早期弗萨克字母 for the Younger Futhark, which is not followed. The alias 老弗萨克 is mine.
- **逆位（Merkstave）** and **无法逆位的符文**: the app's own interface words (`facts.orientation`, `facts.cap.nonReversible`); the aliases 倒位, 不可逆位的符文 and 对称符文 are mine.
- **卢恩诗**: Chinese Wikipedia 盧恩詩; the alias 符文诗 is mine.
- **符文名称** (rune name) and **空白符文** (blank rune): my own renderings; no Chinese source found. The app shows the blank rune only as "Blank (Wyrd)".
- **构拟** (reconstruct): the usual word in Chinese historical linguistics, but Chinese Wikipedia's 原始日耳曼语 article says 重构. Used 构拟 for the noun and 重建 for the verb.
- **铭文** (inscription): Chinese Wikipedia's 卢恩石刻 uses 銘文; no rune-specific source. **转写** from Chinese Wikipedia's 字母转写.
- **Left in Latin letters** because no settled rendering was found in a source: long-branch, short-twig, bind-rune, bracteate, Vadstena, Abecedarium Nordmannicum, Codex Sangallensis, Hickes, Wulfila, Gundarsson, Zoëga, Thorsson, Blum, Runeworker, RunicHub, Franks Casket, Golden Horn, Charnay, Kragehul, Gallehus, dark stave (the gloss of *merkstave*), immutable.

Spreads (all headwords are the zh-CN names in the spread packs; no Chinese source for any of them was found):

- **牌阵 / 牌位 / 宫位**: the app's words; 牌阵 is also Chinese Wikipedia's 牌陣. The alias 方法 for 牌阵 follows the tarot glossary.
- **单张, 三张, 十字（6张）, 马蹄形（7张）, 凯尔特十字（10张）, 一列, 大牌阵, 雷诺曼九宫格**: the pack names, used with the card count where the pack writes it. A hint may want the shorter form (十字, 马蹄形, 凯尔特十字); those are listed as aliases. 凯尔特法 (alias) comes from the tarot glossary.
- **大牌阵（9×4）** and **大牌阵（8×4＋4）**: the pack names; the glossary term is 大牌阵 with both as aliases. 九宫格 for the 3x3 box is the pack's.
- **十字 and 杖** for Labyrinthos's *cross* and *staff* in the Celtic Cross entry: my own renderings, each followed by the English word in brackets; no settled rendering.
- **Left in Latin letters**: Golden Dawn is written 黄金黎明协会 as in the tarot glossary; Occult Encyclopedia, Florence Farr, Labyrinthos, Ladybug Dawn, Kenner, Carroll, Waite.

### I Ching

Source: `docs/handoffs/m83-iching-status.md`

Columns in the source table: Term id | zh-CN used | Concern or question | Alternatives seen.

- i-ching and zhouyi | 易经 and 周易 | The app uses both: `cast.title` says 易经起卦, the method's name is 周易. Two entries keep them apart (the whole book against the core text). | one entry 易经 with 周易 as alias
- hexagram | 卦（六十四卦） | The app says only 卦 (第{n}卦, 六十四卦) and 卦象 for the figure. 卦 alone also names a trigram. | 六十四卦; 卦象
- trigram | 八卦 | The interface has no word for a trigram by itself (only 下卦, 上卦). | 经卦 (Zhouli); 三爻卦
- lower-upper-trigram | 下卦与上卦 | App words are 下卦 and 上卦; 内卦 and 外卦 are listed as aliases from Legge and the 泰 commentary. | 内卦、外卦 as headword
- line-position | 爻位 | Not in the app, which says 第{n}爻（最下）. | 爻的位置
- nine-six | 九与六 | Not an app word. | 爻题 (not found in a source read)
- hexagram-name | 卦名 | Not an app word; taken from Theobald's 卦名. | 卦的名称
- image | 象传 | Not an app word. 象传 chosen for the Wing; 象 is both the Wing and the ordinary word. English headword "Image" is the glossary's own and Legge says Symbolism, Theobald appearance. | 象; 大象、小象
- ten-wings | 十翼 | Not an app word. | 易传
- king-wen-sequence | 文王序 | The app writes 文王序 in the library caption. | 通行本卦序
- yarrow-stalk-method | 蓍草法 | The app's technique label is 蓍草; 法 added. | 蓍草; 筮法
- three-coin-method | 三枚铜钱 | The app's label is 三枚铜钱; sources say 以钱代蓍 and 钱卜. | 铜钱法 (not found in a source read)
- changing-line | 变爻 | App word; 动爻 listed from the Huozhulin. | 动爻
- primary-hexagram, relating-hexagram, nuclear-hexagram | 本卦, 变卦, 互卦 | App words. English "primary / relating / nuclear" are the app's and are not attested in a source read. | 之卦 (alias of 变卦); 互体
- old-yin, old-yang, young-yin, young-yang | 老阴, 老阳, 少阴, 少阳 | App words; 太阳 and 太阴 listed from the Huozhulin. | 太阳、太阴
- judgment | 卦辞 | App word. "Judgment" is the app's English word; no translator's English book was opened. | 彖辞
- yong-jiu-yong-liu | 用九、用六 | App wording. |
- nuclear-hexagram (body) | Zhong Hui in Latin letters | The Chinese name contains 会, which the P2 lint flags in a body. The name is in `sources[].quote`. Rephrasing keeps it from being silenced. | 钟会
- every body | Tze-Ki Hon, Ulrich Theobald, James Legge in Latin letters | No transliteration policy yet (the pilot's question 3). | 韩子奇 and others, none found in a source
- three-coin-method | "两背一面为拆 ... 三枚皆面为交" | The terms 背 (back) and 面 (face) of a coin follow Zhao Yi; which side is which differs between writers, and the entry says so. |
- changing-line | "老的到了极处就变，少的守着常态" | My paraphrase of Zhu Xi's 老极而变，少守其常; the line itself is in `sources`. | 老极而变，少守其常

### Western astrology

Source: `docs/handoffs/m84b-western-status.md`

Headword = the app's own interface word; the other forms are aliases.

- 1. **黄道 / 黄道带 (zodiac).** The app writes 黄道 for the Zodiac setting (and 回归黄道, 恒星黄道); astronomy and Chinese Wikipedia use 黄道带 for the zodiac and 黄道 for the ecliptic. The glossary uses 黄道 for `ecliptic`, 黄道带 for `zodiac`, and says so in the entry.
- 2. **岁差值（ayanamsa）.** The app's word; Chinese Wikipedia transliterates 阿亚纳姆萨; 岁差 alone already means precession. The ayanamsa entry carries a note on all three.
- 3. **天顶 / 中天 / 上中天 (Midheaven).** The app and one Chinese Wikipedia article say 天顶 (or 上中天); another says 中天 (Medium Coeli); astronomy's 天顶 is the zenith. The headword is the app's 天顶 with a note. 天底 for the IC is shared by both sources.
- 4. **宫头 (cusp).** The app's word; no Chinese source read uses it (the sources say 宫位 and 宫位系统).
- 5. **过运 / 行运 (transit).** 过运 is the app's word; no Chinese source on it was read. 行运 is listed as an alias on common usage only.
- 6. **半容许度 and 利利 (moiety, Lilly).** The app writes 利利半容许度. No Chinese source on moieties was read; the Chinese text restates Lilly's own words and the pack.
- 7. **十二分之五相 (quincunx).** The app's literal fraction; Chinese Wikipedia has 梅花相位 and 补十二分相. **双五分相 (biquintile)** is the app's, Chinese Wikipedia says 倍五分相. **补八分相, 半六分相, 半四分相, 五分相** agree with it.
- 8. **House system names.** The app's 普拉西德制, 科赫制, 整宫制, 等宫制, 波菲利制, 雷格蒙塔努斯制, 坎帕努斯制, 站心制 against Chinese Wikipedia's 普拉西德宫位制, 科赫宫位制, 整宫制, 均分制, 阿卡比特司宫位制, 芮吉欧蒙塔那司宫位制. The app's 雷格蒙塔努斯 is not what the Chinese article prints. 波菲利, 坎帕努斯 and 站心 (alias 波利奇-佩奇) were not found in any Chinese source read.
- 9. **Lunar nodes.** The app's 北交点 and 南交点; Chinese Wikipedia says 升交点 and 降交点. Both are aliases.
- 10. **The ayanamsa names in Chinese**: 拉希里, 法根-布拉德利, 拉曼, 克里希那穆提 are the app's transliterations; no Chinese source for any of the six was read, and 角宿一 for Spica is from general usage (the Swiss docs say Spica/Citra).
- 11. **Sign names.** The headwords are the app's 白羊座 ... 双鱼座 (`sky.sign.*`). Chinese Wikipedia's 宫 forms are aliases, with 室女宫 and 人马宫 as it prints them (the app says 处女 and 射手).
- 12. **The IAU and the committee** are written in Latin letters (IAU, ICRC, "Indian Calendar Reform Committee") because the P2 lint flags 会 inside 联合会 and 委员会. A person who reads the Chinese may prefer the full Chinese names; this needs a lint exception in `packages/core/src/guides/p2-words.ts` (not touched here).
- 13. **Names of people and places** (Walter Koch, Cyril Fagan, Donald Bradley, B. V. Raman, K. S. Krishnamurti, N. C. Lahiri, Placidus de Titis, Johannes Müller, Giovanni di Campani, William Lilly) stay in Latin letters, as in the pilot.
- 14. **黑月莉莉丝 / 暗月 / 莉莉丝.** The app's long form against Chinese Wikipedia's 暗月 and 莉莉丝; all three are used.

### Ziwei

Source: `docs/handoffs/m84b-ziwei-status.md`

Chinese (zh-CN):

- All Chinese is Simplified and uses the key words the chart's own payload and the app's catalogs use. Variant spellings are listed as aliases only: 命宮, 來因宮, 閏月, 晚子時 ... (the app converts for zh-TW).
- 夫妻 and 仆役 are the app's names; the 全书 text writes 妻妾 and 奴仆, Chinese Wikipedia also lists 交友, 事业, 福寿, 相貌 as other names. They are aliases, not headwords.
- **紫微系 / 天府系**: the iztro docs say 紫微队 and 天府队 (a team); Chinese Wikipedia says 紫微系 and 天府系. I used 系 ("chain" in English).
- **岁**: the glossary says 虚岁 once (大限) and "岁" elsewhere in the age sense; the app's catalog says 虚岁.
- **福德**'s literal gloss quotes the dictionary ("福禄功德", "福利"); the owner may prefer a gloss without 福.
- Quotation script: the Wikisource transcription of the 全书 is mostly Simplified, so the quotations are Simplified (spelled as the transcription has them), not Traditional as the brief expected. No zh-TW file was written.

English:

- **Term format** `汉字 (Pinyin, gloss)` for the palace and star entries, `汉字 (Pinyin, gloss)` or `汉字 (gloss)` for the others: the app's catalog writes `汉字 · gloss` (`命主 · soul star`) and `Hua Lu`; I put pinyin without tone marks in the headword so a reader of English charts who sees only Chinese characters can find it. Pinyin without ü: **Zinv** (子女), **Ji'e** (疾厄).
- Glosses of the palace names are the dictionary's literal senses; the library's English charts say something else for several (疾厄 "health", 迁移 "surface", 仆役 "friends", 福德 "spirit", 官禄 "career"). The entries report both and say the library's word is a free translation.
- **命宫**: three English words are in use: "Life" (the picture), "soul" (the library), "life palace" (the headword). 命主 is "soul star" in the app's catalog while 命宫 is "soul" in the library.
- 财帛 "wealth and cloth", 田宅 "fields and dwellings", 疾厄 "illness and hardship" are my renderings of the dictionary's senses.
- "chain" for 紫微系 and 天府系; "twelve-god groups" for the 神煞 groups; "moving stars" for 流曜 (the library says period stars or horoscope stars); "surrounding palaces" in the 三方四正 headword; "flying transformations" for 飞化; "decadal period" for 大限 (the app's word); "nominal age" for 虚岁 (the app's word).
- 四化 is "four transformations" (the app's catalog) although the library's identifiers say "mutagen".
- 斗君 and 五虎遁 are left in Chinese.

### BaZi

Source: `docs/handoffs/m84b-bazi-status.md`

- 1. **English `term` convention.** The brief asks for pinyin plus gloss with the Chinese in `aliases`. I wrote `Sizhu (Four Pillars)`, `Zhengguan (Direct Officer)`, `Nayin (sound element)`, with the Chinese and the tone-marked pinyin in `aliases`. The app's own English chart words are mixed (`四柱 · the four pillars` in rows, `Nayin`, `Luck Cycles (大运)`, `Seven Killings`). The owner should confirm the convention before the other chart guides copy it.
- 2. **Ten-god English glosses** (Friend, Rob Wealth, Eating God, Hurting Officer, Indirect Wealth, Direct Wealth, Seven Killings, Direct Officer, Indirect Resource, Direct Resource) are the app's own (`bazi-render.ts`), not a standard; other English books use other names (Companion, Output, Power, Resource ...). Not verified in any book.
- 3. **偏印 / 枭神 / 倒食, 七杀 / 偏官, 正印 / 印绶, 劫财 / 败财**: the entries use the app's default names and list the others as aliases, with the 渊海子平 table as the source for the older ones. Whether 偏印 or 枭神 should be the headword is the owner's call.
- 4. **"明代一部命理书" in the zh bodies** stands for the 《三命通会》, only because the P2 lint's `会` rule hits the title (a false hit that cannot be silenced). The title is in the `sources`. A person may prefer another way, such as a footnote style.
- 5. **Tone-marked pinyin** is mine (for example `shíchen` for 时辰, `shí'èr chángshēng`). Not checked against a dictionary I opened.
- 6. **日元** (alias of 日主) and **命主**: from the Chinese Wikipedia article 八字命学, which cites a 2019 book I could not open.
- 7. **十二宫 and 寄生十二宫** as aliases of 十二长生: the 三命通会 calls the twelve names "五行寄生十二宫"; the word "十二宫" alone is also used for the 紫微 palaces, so the alias may confuse. Candidate to drop.
- 8. **"传统" for the second ten-god table** is the app's `classic` table, shown as "Classical ten god names" in the English settings; the 渊海子平 is the source of the older names, not of the label.
- 9. **流派** for "school": the app's own Chinese word for a school preset. The built-in presets are not historical schools, and the entry says so; the owner may want a different Chinese word.
- 10. **晚子时 / 子初换日 / 子正换日 / 夜子时 / 早子时** are the names the sources use (Chinese Wikipedia; 大统历志 for 夜子); which of 晚子时 and 夜子时 the app's catalogs prefer is mixed (`晚子时` in the settings).

### Guides in Settings and the Glossary (M8.1b)

- 术语表
- 指南
- 草稿，尚未审核
- 审核人

### Tradition hints (M8.3b)

- 关于这个牌阵
- 关于这个牌组
- 来自卡包：{name}
- 由卡包作者撰写，原文照录，不是 Seshatlas 写的

### Chart symbol legend (M8.4a and M8.4c)

Source: `docs/handoffs/m84a-status.md` and `docs/handoffs/m84c-status.md`.

- 这些符号是什么意思？
- 行星与日月
- 轴点
- 视运动
- About {mark} (see {group})

M8.4a lists those four strings and then "...", so the other legend strings and the 20 group names are not written out there. M8.4c gives `About {mark} (see {group})` as the name of the (i) in English and lists no zh-CN wording for "see {group}".

Every guide item above is an agent draft; `docs/handoffs/m8-citation-check.md` (when it exists) lists the citation findings.

## M8 first batch of backgrounds and the Background section (2026-11-08)

Copied from the status files of the four content agents and the Background section, under each source's heading. The wording is the agents' own; nothing here is translated or judged. Table rows are written as bullets, cell by cell.

### Tarot and Western astrology

Source: `docs/handoffs/m85-bg-tarot-western-status.md`.

- **Names of people left in Latin letters:** Antoine Court de Gébelin (Chinese Wikipedia prints 安托万·考特), Etteilla (Chinese Wikipedia: 让-巴蒂斯特·阿利埃特, which is the name Alliette), Éliphas Lévi, William Wynn Westcott, Kenneth Mackenzie, Anna Sprengel, Israel Regardie, Franco Pratesi, Robert M. Place, Giordano Berti, Sherryl E. Smith, John McLeod, Cyril Fagan, Donald Bradley, N. C. Lahiri, M. N. Saha, S. B. Dixit, Dieter Koch, Alois Treindl, Steve Moshier, Placidus de Titis, Johannes Müller (Regiomontanus), Giovanni di Campani, Walter Koch, Friedrich Zanzinger, Heinz Specht, Wendel Polich, A. P. Nelson Page, John P. Britton, Holden, J. D. North, Filippo Maria Visconti.
- **Names used in Chinese because a source prints them:** 喜帕恰斯 (Hipparchus), 托勒密 (Ptolemy), 《天文学大成》 (the Almagest), 帕梅拉·科尔曼·史密斯 appears only as 史密斯 plus Latin letters, 威廉·莱德父子公司 (Chinese Wikipedia; the first-tranche term says 莱德), 索拉·布斯卡 (Chinese Wikipedia), 维斯孔蒂 (Chinese Wikipedia prints both 维斯孔蒂 and 维斯康蒂) and 斯福扎 (Chinese Wikipedia prints 斯福扎; I first wrote 斯福尔扎).
- **Standard Chinese names not found in any source read:** 马穆鲁克, 佛罗伦萨, 贝加莫, 巴塞尔, 孟菲斯, 迦勒底人, 赫尔墨斯, 旬星 (decan), 角宿一 (Spica), 马球杖 (polo sticks), 塞琉古, 柯尼斯堡, 措利孔 (Zollikon).
- **Terms of art:** 主牌 (not 王牌) for trumps, to match the headword `tarot:trump`; 吃墩游戏 (trick-taking game); 入宫图 for ingress charts (my rendering; no source read); 角秒 for arcseconds; 二十七宿 for the nakshatras (the report's Sanskrit term is in Latin letters in the English text); 释述本 for the Greek paraphrase of Proclus.
- **Institutions in Latin letters because the lint refuses 会:** Calendar Reform Committee, Council of Scientific and Industrial Research (the same decision as the Western pilot's IAU and ICRC; a lint exception for 委员会, 理事会 and 联合会 would let the full names stand). 多明我会 is written Dominican for the same reason.
- **Titles of works in Latin letters:** *Le Monde primitif*, *Tetrabiblos*, *Suryasiddhanta*, *Indian Astronomical Ephemeris*, *Occult Review*. 《塔罗图解关键》 is offered as the usual rendering of *The Pictorial Key to the Tarot* in `pictorial-key` (no source read prints it).
- **岁差值 / 阿亚纳姆萨:** the entries use the app's 岁差值 and the first tranche's 拉希里岁差值; Chinese Wikipedia's 阿亚纳姆萨 is cited for the usage only.

### Chinese traditions (iching, ziwei, bazi)

Source: `docs/handoffs/m85-bg-chinese-status.md`.

- **Where:** iching `shao-yong-arrangement` · **zh-CN used:** 先天卦序 · **Concern:** The English headword "Earlier Heaven order" is mine; the sources say 先天图 or 先天卦序, Bouvet's editors say "Preceding Heaven". · **Alternatives:** 先天图, 伏羲六十四卦次序
- **Where:** iching `king-wen-sequence` · **zh-CN used:** 文王序 · **Concern:** The app's caption word; the sources do not use it. Entry title: "文王序：通行卦序与它的名称". · **Alternatives:** 通行本卦序
- **Where:** iching `leibniz-binary` · **zh-CN used:** 《二进制算术阐释》 · **Concern:** My short rendering of "Explication de l'arithmétique binaire"; Chinese Wikipedia has a longer one ("论只使用符号0和1的二进制算术，兼论其用途及它赋予伏羲所使用的古老图形的意义"). · **Alternatives:** the long form
- **Where:** iching, several · **zh-CN used:** Western names and titles in Latin letters: Hon, Theobald, Shaughnessy, Maitre, Legge (the Chinese name 理雅各 is from Chinese Wikipedia), Regis, McClatchie, Zottoli, Mohl, F. Max Müller, Clarendon Press, Sacred Books of the East · **Concern:** No transliteration policy yet (the pilot's question 3). Left in Latin letters where no source read gives a Chinese form. · **Alternatives:** 雷孝思, 东方圣书, 克拉伦登出版社 (not found in a source read)
- **Where:** iching `leibniz-binary` · **zh-CN used:** 白晋, 莱布尼茨 · **Concern:** Chinese forms read in Chinese Wikipedia (二进制, 戈特弗里德·莱布尼茨).
- **Where:** iching `leibniz-binary`, `shao-yong-arrangement` · **zh-CN used:** "Swarthmore 学院莱布尼茨—白晋通信项目" · **Concern:** My rendering of the project's English name.
- **Where:** iching `mawangdui-manuscript` · **zh-CN used:** 《二三子问》《易之义》《要》, 刘大钧《帛易初谈》 · **Concern:** The first three are the names in the Chinese abstract of Shaughnessy's paper (《二三子問》《易之義》《要》); the fourth is read from the note's pinyin and Chinese title 帛易初談.
- **Where:** iching `authorship-of-the-layers` · **zh-CN used:** 易博士 (in `layers-and-wings`: 淳于俊) · **Concern:** Office name as in the *Sanguozhi*.
- **Where:** iching, English · **zh-CN used:** Chong Fang (种放), Chao Shuozhi (晁说之), Hanshang yijie (汉上易解), Zhu Zhen, Wang Shi (王湜), Huang Zongyan, Zhu Yizun, Hempen-Robe Daoist (麻衣道者), Xu Yansheng (徐彥升 in the Siku, 徐彦昇 in the *Xushi bijing*), Zuixingzi (醉醒子) · **Concern:** Pinyin without tone marks by me; two written forms of Xu Yansheng's name exist and the entries keep the one in each source.
- **Where:** ziwei `schools-the-app-offers` · **zh-CN used:** 流派预设 · **Concern:** The app's catalog word is 流派; "预设" for preset is mine. · **Alternatives:** 流派选项
- **Where:** ziwei, English · **zh-CN used:** Sanhe, Flying Stars, Self-transformation (三合, 飞星, 自化) · **Concern:** My renderings of Chinese Wikipedia's four systems.
- **Where:** ziwei `texts-as-books` (English) · **zh-CN used:** "the order of work" for 论次序; "write the transformations (化曜)"; "write the 喜忌 (xi ji)" · **Concern:** Mine; 化曜 and 喜忌 are the text's own words, left in Chinese where a gloss would take a side.
- **Where:** bazi, zh bodies · **zh-CN used:** 明代一部命理书 · **Concern:** Stands for the 《三命通会》 only because the P2 lint hits 会 in the title (as in the M8.4b status, item 4). The Siku abstract names the author as Wan Minying (万民英).
- **Where:** bazi, English · **zh-CN used:** "five-phases class" for 五行类; "fixed terms" for 定气; "Yixing the Chan master" · **Concern:** Mine.
- **Where:** bazi `day-master-convention` · **zh-CN used:** 日主 for the day master; 年柱, 月柱 as in the app · **Concern:** App words.
- **Where:** all three · **zh-CN used:** Section names of books ("论日为主" and the like) · **Concern:** Given in Chinese in the zh cites and in pinyin in the English cites.

### Lenormand and runes

Source: `docs/handoffs/m85-bg-lenormand-runes-status.md`.

Lenormand (no Chinese source behind any of it):

- **希望之戏** for *Das Spiel der Hoffnung* is carried from the first-tranche term (my rendering; alternatives 希望游戏, 希望之局). **纽伦堡** for Nuremberg and **大英博物馆** for the British Museum are the usual Chinese names (the first is already in the term); **拿破仑** for Napoleon is the usual name and is in no source I read.
- **雷云** for the leaflet's *Thundercloud* (card 6); the deck pack's Chinese name for card 6 is 云.
- **彩池**, **筹码**, **棋子** for the pot, the stakes (*marks*) and the marker of the leaflet's race game; **竞走游戏** for race game; **占卜游戏** for the leaflet's *game of oracles*. All mine.
- **processional cross** is left in English with my gloss 行进队列中举的十字架 (the catalogue's words; no settled Chinese).
- **Left in Latin letters** because no settled rendering is in a source: Marie Anne Lenormand (as in the terms), Johann Kaspar Hechtel, Bieling, Reiff, Coblenz, Reutlingen, Lady Charlotte Schreiber, O'Donoghue, Riding, Wen, Greer, McLeod, Etteilla, the German pack words *Daus*, *Skat*, *Zigeuner* and *Kipper*, and the German phrase *entspricht im Skatblatt*.
- **扑克牌对应** (inset), **大牌阵** (Grand Tableau), **宫位** (house) are the app's words, as in the terms (the open question about 宫位 is already in the first-tranche notes).

Runes:

- **古弗萨克 / 后弗萨克 / 氏族（aett）** are the glossary's words; **氏族 or 组** is still the owner's open choice (WORDING-REVIEW contradiction 1). **构拟** for *reconstruction* and **卢恩诗** follow the glossary.
- **塔西佗** and **《日耳曼尼亚志》** (Chinese Wikipedia; the article's canonical title is the simplified 日耳曼尼亚志); **notae** is left in Latin.
- **原始北欧语** for *urnordisk* / Proto-Norse (the Swedish heritage board's word; my rendering), **瑞典国家文物局** for the Riksantikvarieämbetet (my rendering), **色雷斯** for Thracian (not in any source), **古意大利字母** for Old Italic (Chinese Wikipedia's infobox), **伪符文** for *pseudo-runes* (my rendering), **符文石** / **符文片** for rune stones / ceramic counters, **神谕** for *oracle*, **掷符文** for rune casting, **正位 / 逆位** as the app's words.
- **党卫队**, **新纳粹**, **白人至上主义** are the usual Chinese terms (the first two are in Chinese Wikipedia's 盧恩字母 lead); **Anti-Defamation League** and **Schutzstaffel** stay in Latin letters beside 党卫队.

### Spreads and playing cards

Source: `docs/handoffs/m85-bg-spreads-cards-status.md`.

Spreads:

- **古老的凯尔特占法** for Waite's *An Ancient Celtic Method of Divination*: my rendering, marked as such in the text. The glossary and the pack use 凯尔特十字. **代表牌** for *Significator* follows the tarot glossary.
- **塔罗读牌人** (a tarot reader, for Amber's blog) and **牌戏史学者** (a historian of playing cards, for Depaulis): my wording. **黄金黎明协会** follows the tarot glossary.
- Left in Latin letters: Waite, Etteilla, Florence Farr, Occult Encyclopedia, Cameron M. Bailey, Amber, Helen Riding, Benebell Wen, Mary K. Greer, Corrine Kenner, Wilma Carroll, Llewellyn, Berkley, Mystic Ryst, Tarotoo, Aeclectic Tarot, John Melton and *Astrologaster*, Thierry Depaulis.

Playing cards:

- **马穆鲁克** (Mamluk), **多明我派** (Dominican; avoids the lint word 会), **加泰罗尼亚语**, **巴塞尔**, **佛罗伦萨**, **皮埃蒙特**, **伊斯坦布尔**, **纽卡斯尔**, **达勒姆**, **布鲁塞尔**, **阿姆斯特丹**: usual Chinese forms, none from a source read.
- **Suit names of the early packs:** 钱币、杯、剑、马球棍 (Mamluk and Latin) and 权杖、短棒、棍棒 (sceptre, baton, cudgel) are my renderings of the IPCS words; the tarot glossary uses 星币, 圣杯, 宝剑 for the tarot suits, so the two guides now use different words for coins, cups and swords. Decide one family.
- **栎果、绿叶、红心、铃铛** (German suits) come from Chinese Wikipedia via the earlier term; the IPCS says *hawk bells* and the text writes 铃铛. **矛头、心、三叶草、方块** are my rendering of the IPCS's *spearheads, hearts, trefoils, squares*.
- **鲁昂图样** (the Rouen pattern) is Chinese Wikipedia's 魯昂圖樣; **巴黎图样** is mine. **国际扑克牌协会** is the form in a Chinese Wikipedia reference. **鬼牌** is the app's word; **百搭牌** (wild card) follows the earlier term.
- **点子牌** for *Teen-tsze-pae* (dotted cards), **钱牌** (money cards, the title of a Chinese Wikipedia category) and **骨牌** (dominoes): the first is mine. Chatto's *Ching-tsze-tung* and *Seun-ho* are left in his spelling because the Chinese title and reign name were not checked (they may be the 《正字通》 and 宣和 of 1119 to 1125; not claimed).
- **特许** (a royal *privilège*), **版画商** (print seller), **职业看牌人**, **小册子** (chapbook), **抽签书** (a lot-book), **神谕书**, **命运书**: my renderings. **墩** (a trick) is the usual card-game word.
- **最大的王牌** (the highest trump) for the best bower; *Best Bower*, *Imperial Bower*, *Euchre*, *bower*, *poker*, *rummy* are left in Latin letters. **J** is written as a letter for the jack, as in the earlier terms.
- Left in Latin letters: Thierry Depaulis, René Alleau, Mary K. Greer, John McLeod, Pagat, The World of Playing Cards, Michael Dummett, Thomas F. Carter, Casanova, Etteilla and Jean-Baptiste Alliette, Court de Gébelin, Chatto, Petrarch, Boccaccio, Chaucer, Topkapi, all the names on the court cards (Charles, David, Caesar, Alexander, Judith, Pallas, Rachel, Argine, La Hire, Ogier, Hector, Judah Maccabee, Charlemagne, Ragnel, Aulus Hirtius, Argeia), *naibi*, *naipes*, *naibbe*, *naip*, *na'ib*, *ganjifa*, *Perpetual Almanack*.

### Background section (UI strings)

Source: `docs/handoffs/m85-background-ui-status.md`.

- `background.title` · **en:** Background · **zh-CN:** 背景
- `background.lead.cards` · **en:** History and sources. Not a reading of your cards. · **zh-CN:** 历史与出处，不是对你的牌的解读。
- `background.lead.chart` · **en:** History and sources. Not a reading of your chart. · **zh-CN:** 历史与出处，不是对你的命盘的解读。
- `background.position` · **en:** Position: {name} · **zh-CN:** 位置：{name}
- `background.kind.history` · **en:** History · **zh-CN:** 历史
- `background.kind.provenance` · **en:** Provenance · **zh-CN:** 来历
- `background.kind.culture` · **en:** Culture · **zh-CN:** 文化
- `background.kind.iconography` · **en:** Iconography · **zh-CN:** 图像 (zh-TW override: 圖像)
- `background.kind.etymology` · **en:** Etymology · **zh-CN:** 词源
- `background.kind.method` · **en:** Method · **zh-CN:** 方法
- `background.certainty.documented` · **en:** Well documented · **zh-CN:** 文献确凿
- `background.certainty.traditional` · **en:** Traditional account · **zh-CN:** 传统说法
- `background.certainty.disputed` · **en:** Disputed · **zh-CN:** 有争议
- `background.certainty.unknown` · **en:** Origin unknown · **zh-CN:** 来源不明
- `background.accessed` · **en:** accessed {date} · **zh-CN:** 查阅于 {date}
- `background.quote` · **en:** Quotation (licence: {license}) · **zh-CN:** 引文（许可：{license}）
- Reused from the Glossary (already in the review list): `glossary.review.draft`, `glossary.review.reviewed`, `glossary.sources`, `glossary.from`.
- Worth a native reader's eye: 文献确凿 for "Well documented" and 来历 for "Provenance".

### Questions that need the owner's eye (from the content agents)

- tarot/Western: whether sola-busca-link is 'disputed' or 'unknown'
- tarot/Western: whether to strike the Westcott/Sprengel invention claim
- tarot/Western: whether egyptian-origin reads as a verdict
- tarot/Western: whether to add 委员会, 理事会, 联合会 and 多明我会 to the Chinese lint exceptions
- Lenormand/runes: keep or strike runes-in-political-symbols
- Lenormand/runes: whether the leaflet's start-card rule (card 29 for a woman, 28 for a man) in grand-tableau-leaflet reads as history or as a significator rule
- spreads/cards: chinese-origin-claims (the Liao shi date conflict and the reading of Ouyang Xiu is the agent's own, needs someone who reads classical Chinese)
- spreads/cards: the title 'a story, not a source' on calendar-numerology-claims may be too strong
- spreads/cards: the tarot glossary uses 星币/圣杯/宝剑 while the playing-card entries use 钱币/杯/剑 (pick one family)
- spreads/cards: whether The World of Playing Cards (a collectors' site) is acceptable as the survey source for arrival-in-europe
- Chinese: the I Ching has no spread-level entry for iching-cast (no source found)

Every entry of these guides is an agent draft (checked_by empty). docs/handoffs/m8-citation-check.md lists the mechanical citation findings.

## M8 second batch of backgrounds, the 22 major arcana and the 24 runes (2026-11-10)

### Tarot major arcana (docs/handoffs/m86-bg2-tarot-status.md)

- 教皇琼 (Pope Joan, title of the High Priestess entry; 女教皇 is also used for the card in some decks).
- 嘉布遣修士 (the Capuchin, chosen without 会 to pass the lint).
- 斯芬克斯 (sphinx), 丘比特 (Cupid), 亚当和夏娃, 以西结 (Ezekiel), 巴别塔, 启示录, 鹰身女妖 (harpy), 博洛尼亚 (Bologna).
- 金星 and 水星 for "the symbol of Venus" and "the sign of Mercury" (glyph or goddess is not clear in Waite).
- 带环十字 (Crux ansata), 日轮十字 (solar cross), 宗主教区的十字 (the cross of the patriarchal see), 卍字形 (fylfot), 凯旋战车 (currus triumphalis), 信标灯 (beacon), 生命符号 (the symbol of life), 生命之水 (Water of Life), 神秘的玫瑰 (Mystic Rose), 生命树 and 知识善恶树, 审慎 (Prudence), 希望之星 (the Star of Hope), "慈悲的一侧" (the side of mercy), 大阿卡纳 for "Trumps Major" with the English given once.
- Kept in Latin letters because I found no settled Chinese: septenary, Tora, Shin, Jod, Simulacrum fidei, Hierophant.

### Runes (docs/handoffs/m86-bg2-runes-status.md)

- 哥特语表 (the Gothic list of the Salzburg Codex); *Salzburg Codex*, *Abecedarium Nordmannicum*, *Bituale of Durham*, *Ingaevones*, *Ingwine*, *AM 687 d 4°* left in Latin letters.
- 词符 (grammalogue, a sign written for a whole word); 始祖名 (eponym); 速记符号 (shorthand sign); 肯特方言 (Kentish); 《贝奥武甫》 (Beowulf); 塔西佗 (as tranche 1).
- Chinese glosses added in brackets after single-word English glosses, chosen by me: 牲畜, 财富, 原牛, 巨人, 怪物, 神, 骑行、旅程, 疖 (boil), 溃疡 (ulcer), 礼物, 慷慨, 喜悦, 极乐 (bliss), 冰雹, 需要, 苦难, 烦难 (trouble), 冰, 年, 收成, 夏, 紫杉 (yew), 麋鹿, 麋鹿莎草, 灯芯草, 太阳, 桦树, 杨树, 马, 男人, 人, 水, 液体, 日、白天, 继承物, 家业, 田产, 大洋, 海, 荆棘, 火炬, 棋子, 卒子. Multi-word glosses ("livestock, loose wealth, gold", "need, distress, constraint", "giant, troll, demon") are left in English.
- "Hole 符文石", "Kylver 石碑" (as tranche 1), "Salzburg Codex 里的 fech" (the Latin-letter name in a Chinese sentence); "原始日耳曼语", "构拟", "转写", "音值" follow tranche 1 and the terms file.

### Questions that need the owner's eye (from the consolidators)

- (1) the Paris-cards/Gringonneur sentence appears in 16 of the 22 tarot entries and the Baldini sentence in 7: keep on every card or move to one group entry;
- (2) the High Priestess entry is labelled disputed (Court de Gébelin against Waite, both reported with holders, no verdict): keep or make documented;
- (3) thin tarot entries: The Empress, The Magician, The Tower (Waite gives no picture text for it), The Hermit, Justice;
- (4) the 24 reconstructed Proto-Germanic rune names all rest on one English Wikipedia table cell with no reference of its own (Barnes 2012 and Page 2005 were not opened);
- (5) the rune entries cite the Unicode character names with quote_license 'Unicode-3.0': confirm that licence identifier;
- (6) algiz and ingwaz are labelled disputed, perthro unknown;
- (7) in the deck pack the keys of kenaz, nauthiz, eihwaz and berkano differ from the table's reconstructed names, and each entry says so;
- (8) the zh-CN texts keep rune names in Latin letters.

Every entry of these guides is an agent draft (checked_by empty). docs/handoffs/m8-citation-check.md lists the mechanical citation findings; the batch 2 consolidators ran the same script and found no missing quotation.

## M8.5 first wave: controls kit wording and open questions (2026-11-10)

Copied from `docs/handoffs/m85-l4-status.md` (the wording flags), and merged from the open questions of the five first-wave status files (L0, L2a, L3a, L4 and A1). Nothing here is translated or judged. Table rows are written as bullets, cell by cell, as in the sections above. A question that two files raise is listed once.

### Wording flags (M8.5 L4, controls kit)

Source: `docs/handoffs/m85-l4-status.md`, "Wording flags for the owner's review". The file lists these rows as "not obviously neutral". Where it gives no reason for a row, the row says "none given".

- `learn.gran.extensionNote` (required wording) · **English:** Not in common use: an extension by analogy, with no classical source. It shows how the rule repeats; it is not a claim that it is valid or invalid. · **简体中文:** 并非通行做法：这是按类比做出的延伸，没有古典出处。它只演示这条规则如何重复，并不表示它成立或不成立。 · **Why flagged:** none given (the key is marked "required wording")
- `learn.gran.extension` · **English:** Show 流分 and 流秒 · **简体中文:** 显示流分和流秒 · **Why flagged:** none given
- `learn.reason.birthTimeUnknown` · **English:** A 紫微 chart needs the birth double-hour (时辰). None is guessed: enter a birth time or choose a double-hour. · **简体中文:** 紫微命盘需要出生时辰。不做猜测：请输入出生时间，或选择一个时辰。 · **Why flagged:** none given
- `learn.reason.baziNoSlices` · **English:** 八字 stops at the hour pillar: this app defines nothing finer for it. · **简体中文:** 八字到时柱为止：本应用没有为它定义更细的层。 · **Why flagged:** none given
- `learn.reason.planetsGeocentric` · **English:** Planets are measured from the centre of the Earth, so the place changes nothing here. · **简体中文:** 行星以地球中心为基准测算，所以这里地点不起作用。 · **Why flagged:** none given
- `learn.unit.shichen` · **English:** Double-hour (时辰) · **简体中文:** 时辰（2 小时） · **Why flagged:** the existing chart catalog says "时辰 · hour"; "double-hour" is the kit's gloss, please confirm
- `learn.unit.slice10m`, `learn.unit.slice50s` · **English:** 10-minute slice (流分), 50-second slice (流秒) · **简体中文:** 10 分钟段（流分）, 50 秒段（流秒） · **Why flagged:** none given
- `learn.fact.gender` (in "This view needs: a gender.") · **English:** a gender · **简体中文:** 性别 · **Why flagged:** none given
- `learn.live.freezeHint` · **English:** Turns the live time into a fixed time, so a shared link opens at this moment. · **简体中文:** 把实时时间变成固定时间，分享的链接就停在此刻。 · **Why flagged:** none given
- `learn.motion.hint` · **English:** Changes apply at once, with no sweeps or fades. This switch overrides the system setting in either direction. · **简体中文:** 变化立即生效，没有扫动或渐变。此开关优先于系统设置，两个方向都一样。 · **Why flagged:** none given

### Questions for the owner

Source: the open-question sections of `docs/handoffs/m85-l4-status.md`, `m85-l2a-status.md`, `m85-l3a-status.md`, `m85-l0-status.md` and `m85-a1-status.md`. Each line gives the slice that raised it and the default the file gives, if any.

1. Is "Double-hour" the right English gloss of 时辰 in the unit labels? The existing chart catalog says "时辰 · hour". [L4] Default: none given; the file asks for confirmation.
2. Should the Reduce motion switch be remembered on the device, or keep resetting on reload? [L4, for L8] Default: none given.
3. Should `baziFacts` stop refusing a birth without a time, so the natal chart and the flow agree, or stay as ADR-0026 says? [L2a] Default: none given; the flow does not wait for the answer.
4. Should the lab move the 大运 change to the 起运 anniversary (the exact 交运 date) instead of the library's year-based change? It would differ from `baziFacts`' `da_yun_index`. [L2a] Default: none given.
5. Should 紫微 apply 真太阳时 to its as-of 时辰 as 八字 does (this changes `ziweiFacts`), or should 八字 follow 紫微? [L2a and L3a] Default: none given; the flow matches `ziweiFacts` for now.
6. When `fix_leap` is false, is it acceptable that `horoscope()` still moves the 流月 at the 16th of a 闰月, or does the owner want a 流月 override (new code)? [L3a] Default: none given.
7. Under `late_zi_next_day: false`, should the 流分 walk count across midnight, as the plan's table says, or restart at each 流时 span (12 slices of 5 minutes)? [L3a] Default: the plan's table, as implemented.
8. Does the L6 scrubber want the 童限 years and the twelve 大限 as units (flagged by `kind`)? [L3a] Default: none given.
9. Should the lab show 飞化 from the layer stem, from the natal palace stem, or both? [L3a] Default: none given; the flow gives the layer stem's.
10. Should a pack file for the slice rule (`slices.yaml`) be added? It waits for the owner's SPEC edit. [L3a] Default: none given; the `SliceRule` type is the shape it would take.
11. Which M7 amendments, A1 to A6, are adopted? [L0] Default: A1 (recommended; the A1 status says the owner adopted it as decision 30). A2, A3 and A4 are not worth their days; A6's overlay skip only if cheap.
12. Should the window response tag each node with `used` and `mode` so the client calls `findBreaks`, or send break flags? [L0] Default: none given; "either works with the core module".
13. Should L1 return raw, unrounded numbers for the exact tick, since a payload rounds to 0.01 degrees? [L0] Default: yes, L1 returns them unrounded (the file's recommendation).
14. Should the ghost's learner words ("committed chart", "moved +3 deg 12 min") get glossary terms in M8.4's list? [A1] Default: none given; the file leaves it to L5 and L7.

### Plan facts that turned out different

Source: `docs/ideas/m8-5-learners-section.md`, checked against the ADR named on each line.

- The plan's 4-minute house step is too coarse at high latitude. The step is 4 minutes up to 60 degrees of absolute latitude, 2 minutes from 60 to 66, and 1 minute above 66 (ADR-0089, decision 2).
- The plan's cap of about 60,000 numbers stays as a response limit, and a cap of 6,000 Swiss calls per request is added (ADR-0089, decision 3). L0's open question 2 says the 6,000-call cap replaces the 60,000-number cap; the ADR keeps both.
- Edge (a) of plan 5.4 is true only on an ordinary day. The plan says the walk skips one palace at 00:00 under `current`. On iztro the 流时 palace jumps by the 流日 step at 00:00: 1 on an ordinary day, 8 or 9 at some month ends, 2 at 闰二月 15 to 16 (ADR-0091). The plan also calls `current` the default; ADR-0091 calls `late_zi_next_day` the default.
- The decadal axis lists the 童限 years first, then the twelve 大限 that iztro lists, one per palace. The plan said ten (ADR-0091, decision 7).

Nothing in this section is decided. Each question waits for the owner.

## M8.5 second wave: labs, stacks, shell and the accessibility sweep (2026-11-11)

Copied from the five second-wave status files: `docs/handoffs/m85-l5-status.md`, `m85-l6a-status.md`, `m85-l6b-status.md`, `m85-l8a-status.md` and `m85-l8b-status.md`. Nothing here is translated or judged. Left out: the L4 controls kit flags, and anything the first wave already lists (where a slice changes a first-wave question, the question says so). A question that two files raise is listed once. A bracket gives the agent's own default or as-built choice, and only where its handoff states one.

### Wording flags (by slice)

- **L5 Western lab** (`m85-l5-status.md`, en | zh-CN, zh-TW is machine converted; the handoff gives a reason only where shown)
  - `tag.interpolated` / `tag.exact` · **English:** interpolated / exact · **简体中文:** 插值 / 精确
  - `band.tight`, `band.medium`, `band.wide` (an orb as a fraction of its limit) · **English:** tight, medium, wide · **简体中文:** 紧, 中, 宽 · **Why flagged:** please confirm; a single character each
  - `motion.applying`, `motion.separating` · **English:** applying, separating · **简体中文:** 入相, 离相 · **Why flagged:** the usual terms are 入相位 / 出相位; please confirm
  - `ghost`, `commit` · **English:** Show the committed chart (ghost); Commit this chart as the ghost · **简体中文:** 显示固定下来的星盘（幽灵层）; 把当前星盘设为幽灵层
  - `sandbox` · **English:** A sandbox: Sampleton is an invented place and the chart belongs to nobody. · **简体中文:** 沙盒：...是虚构的地点，星盘不属于任何人。
  - `known.off` · **English:** With only the date, the chart is read at 12:00 on the place's clock and has no place: planets only, no houses or angles. · **简体中文:** 只有日期时，星盘按地点钟面 12:00 读取且没有地点：只有行星，没有宫位和轴点。
  - `lat.polar` · **English:** Beyond 66.56 degrees north or south, Placidus and Koch are not defined and Porphyry is shown. · **简体中文:** 南北纬 66.56 度以外，Placidus 和 Koch 宫位制无定义，改显示 Porphyry。
  - `note.houseBreak`, `note.break` · **English:** The lab does not interpolate across a jump / a change of data set ... · **简体中文:** 实验室不在跳变处插值 ...
  - `options.packNote` · **English:** The lab reads aspects, orbs and names from the built-in data; the active pack's own lists are not loaded here. · **简体中文:** (see the open questions) · **Note:** the handoff's zh-CN cell is only this pointer
  - `say.*` · **English:** Ascendant 12 deg Cancer 34 min; Moon now in house 5; 2 aspects formed, 1 lost · **简体中文:** 上升点 巨蟹12度34分；月亮进入第 5 宫；形成 2 个相位，失去 1 个
  - `ramc`, `moonBand` · **English:** Local sidereal time ...; right ascension of the Midheaven (RAMC) ... degrees. The houses turn with it. / With only the date known, the Moon moves from ... to ... over the day · **简体中文:** 地方恒星时 ...; 中天赤经（RAMC）... 度。宫位随它转动。 / 只知道日期时，月亮在这一天里从...移动到...
- **L6a 紫微 stack** (`m85-l6a-status.md`, en | zh-CN, zh-TW is machine converted from zh-CN; the handoff gives no reasons)
  - `learn.zw.layer.*` (the glosses are literal) · **English:** 大限 (decade), 小限 (age), 流年 (year), 流月 (month), 流日 (day), 流时 (double-hour), 流分 (10-minute slice), 流秒 (50-second slice) · **简体中文:** 大限（十年）, 小限（岁）, 流年（年）, 流月（月）, 流日（日）, 流时（时辰）, 流分（10 分钟段）, 流秒（50 秒段）
  - `learn.zw.fine.clockOnly` · **English:** These two layers read the civil clock only: no sunrise, sunset or latitude enters, and the true solar time option is not applied to them. · **简体中文:** 这两层只读取民用时钟：不涉及日出、日落或纬度，真太阳时选项也不应用于它们。
  - `learn.zw.fine.finer` · **English:** 流秒 is finer than any recorded birth minute. · **简体中文:** 流秒比任何记录下来的出生分钟都更细。
  - `learn.zw.sandbox` · **English:** Sandbox: an invented person born in an invented place ({place}). Nothing here is a real person. What is typed here is sent only to this app’s own server, to be calculated, and is stored nowhere. · **简体中文:** 沙盒：一个虚构的人，出生在虚构的地方（{place}）。这里没有真实的人。此处输入的内容只发送给本应用自己的服务器用于计算，不保存在任何地方。
  - `learn.zw.options.fixLeap` · **English:** The leap-month option follows the calculation library: it changes the natal chart and the month list, while the 流月 moves at the 16th of a leap month either way. · **简体中文:** 闰月选项遵循计算库：它改变本命盘和月份列表，而流月无论如何都在闰月十六日移动。
  - `learn.zw.unit.childhood` · **English:** 童限, age {age}, {ganzhi} · **简体中文:** 童限，{age} 岁，{ganzhi}
  - `learn.zw.col.flowing` · **English:** Flowing stars (流耀) · **简体中文:** 流耀
  - `learn.zw.table.origin` · **English:** (命宫 of the layer) · **简体中文:** （本层命宫）
  - `learn.zw.live.note` · **English:** The stack opens at day steps and follows the clock from the double-hour step down, until a control is taken hold of. Freeze keeps this moment in the link. · **简体中文:** 时间层以“日”为步长打开；从时辰步长起跟随时钟，直到某个控件被操作。“固定此刻”把此刻写入链接。
  - `learn.zw.asof.viewer`, `learn.zw.asof.birth` · **English:** This device’s clock ({zone}) / Clock of the birth zone ({zone}) · **简体中文:** 本机时钟（{zone}）/ 出生地时区的时钟（{zone}）
  - `learn.zw.err.BIRTH_TIME_UNKNOWN` · **English:** A 紫微 chart needs the birth double-hour. None is guessed. · **简体中文:** 紫微命盘需要出生时辰。不做猜测。
- **L6b 八字 stack** (`m85-l6b-status.md`, "Wording flags"; the handoff quotes English only, plus the zh-CN terms below; left out: "Double-hour (时辰)", first wave `learn.unit.shichen`)
  - **Layer names:** "大运 (10-year cycle)", "小运 (by age)", "流年 (year)", "流月 (month)", "流日 (day)", "流时 (double-hour)"; column heads "小运 (age)" and so on. **Note:** literal glosses; "cycle" for 运 (the charts catalog says "luck cycles").
  - "起运: counted backward / forward, from age 4": 逆 and 顺 as "backward" and "forward" (the chart tab says the same).
  - "Per the calendar library, a 大运 is a run of whole 流年, from one 立春 to another, so it changes at a 立春 and not on the day of the 起运." and "The 大运 changes with the 流年 (the calendar library's rule), not on the anniversary of the 起运." **Note:** a stated convention (ADR-0090 convention 2, owner question 8 of ADR-0096), not a claim about practice. The convention itself is first-wave question 4.
  - "A 节 month is not 30 days, and the year turns at 立春" (the keys line) · **Note:** a fact about the calendar, said once.
  - "True solar time: off. It applies to the birth pillars only; the flowing layers read the civil clock of {zone}." · **Note:** the superseded convention 4 in words (see question 8).
  - "八字 stops at the hour pillar (流时): this app defines no 流分 or 流秒 for it." and the kit's reason on the two disabled slices · **Note:** an owner decision, said plainly; first-wave `learn.reason.baziNoSlices` says the same idea in other words.
  - "No birth time: the hour pillar is not shown, and the start of the first 大运 is approximate (read at 12:00 on the birth date). Nothing is guessed."
  - **zh-CN terms:** 命理数据包 for "chart-data pack", 流派 for "school", 起运算法, 盘 for "chart", 单位滑块 for "unit scrubbers", 第一步大运 for "the first 大运". **Note:** the P2 lint caught two uses of 会 and they were rewritten.
  - **Sandbox:** "an invented person born in an invented place (Sampleton)", copied in shape from the 紫微 stack.
- **L8a shell and person flow** (`m85-l8a-status.md`, en | zh-CN, zh-TW is machine converted; the P2 lint refuses the second person in the `learn` area, hence "this device" and "this app's own server"; the handoff gives no reasons)
  - `nav.learn` · **English:** Learn · **简体中文:** 学习
  - `learn.shell.intro` · **English:** A sandbox for moving values and watching a chart change. Nothing here is saved, and nothing leaves this device except the calculations that this app's own server does. It explains how a chart is worked out. It never says what anything means. · **简体中文:** 这一部分是一个沙盒，用来改动数值、观察星盘变化。这里做的一切都不保存；除了本应用自己的服务器所做的计算，没有任何内容离开本设备。它只讲解星盘是怎样算出来的，从不说明任何结果意味着什么。
  - `learn.shell.sample` · **English:** The sandbox starts from a fictional person and an invented place, called Sampleton. Nobody real. · **简体中文:** 沙盒从一位虚构的人物和一个虚构的地点（Sampleton）出发，与任何真实的人无关。
  - `learn.shell.person.banner` · **English:** Showing the birth data of {name}, read from the records. It is held in this tab's memory only: not saved, not in the address, and sent only to this app's own server to be calculated. · **简体中文:** 正在显示{name}的出生数据，读自已有的记录。它只保存在本标签页的内存中：不保存，不在网址里，只发往本应用自己的服务器用于计算。
  - `learn.shell.person.hidden` · **English:** the loaded person · **简体中文:** 已载入的人物
  - `learn.shell.person.note.*` · **English:** No birth time is recorded. The labs show what the date alone allows and guess nothing. / No gender of female or male is recorded: the 紫微 and 八字 charts need one, and none is guessed. / The recorded gender is not female or male, which are the only two the 紫微 and 八字 calculations read. None is guessed. · **简体中文:** 没有记录出生时间。实验室只显示仅凭日期能算出的内容，不做猜测。/ 没有记录女或男的性别：紫微和八字命盘需要它，这里不做猜测。 / 记录的性别不是女或男，而紫微和八字的计算只读这两种。这里不做猜测。
  - `offline.learn` (in the eager shell area) · **English:** This section needs your server: the charts are calculated there. The last chart stays readable. · **简体中文:** 这一部分需要你的服务器：星盘在那里计算。上一张星盘仍可阅读。
  - `learn.west.note.zoneClash` · **English:** The browser and the server disagree about the UTC offset of {zone} at this moment: the browser says {browser}, the server says {server}. The instant above was worked out with the browser's offset; the sky is the server's for that instant. · **简体中文:** 浏览器与服务器对{zone}此刻的 UTC 偏移看法不一致：浏览器是{browser}，服务器是{server}。上方的时刻按浏览器的偏移算出；天空是服务器针对该时刻算出的。
  - `help.app.learn-*` (8 terms, titles) · **English:** Sandbox; Following the clock; Ghost chart; Interpolated and exact numbers; What-if UTC offset; Layers (大限 to 流时); Layers (大运 to 流时); 流分 and 流秒 · **简体中文:** 沙盒；跟随时钟；幽灵层；插值与精确数字；假设的 UTC 偏移；层（大限至流时）；层（大运至流时）；流分与流秒
  - `help.app.learn-settle.body` · **English:** ... the difference is under a thousandth of a degree for bodies and under two thousandths for the angles and house cusps. · **简体中文:** ... 天体的差异小于千分之一度，轴点和宫头小于千分之二度。
  - `help.app.learn-bazi-layers.body` · **English:** ... Its 十神 names how its stem relates to the day master. A 节 month is not 30 days and the year turns at 立春 ... · **简体中文:** ... 它的十神说明它的天干与日主之间的关系。按节划分的月份不是 30 天，年在立春更替 ...
- **L8b sweep:** none flagged. The handoff adds four strings without quoting them (the skip link and the three tab words): `learn.shell.skip`, `learn.west.tabs.label`, `.chart`, `.readout`. Their wording is not in the handoff.

### Questions for the owner

1. Should a route return the active pack's bodies, orbs and aspects to the Western lab, as the plan asks ("bodies, orbs, aspects follow the person's packs")? Until then the lab uses the built-in lists. (`m85-l5-status.md`, open question 1; `m85-l8a-status.md`, follow-up c, skipped as "more than half a day")
2. Keep the browser's `Intl` conversion for the Western lab's civil clock, or move the conversion to the server (a route that takes a civil reading)? The consistency note is built (`zoneClash`). (`m85-l5-status.md`, open question 2; `m85-l8a-status.md`, follow-up b)
3. A link that opens on a fixed instant asks for the exact numbers once, so the first screen already says "exact". Right? [agent's default: asks once, as built] (`m85-l5-status.md`, open question 4)
4. Should the Western readout be a second tab below 40rem? L8b built it as its decision 2, with the skip link opening the readout tab. Confirm? [as built: tabs below 40rem] (`m85-l5-status.md`, open question 3; `m85-l8b-status.md`, finding 4)
5. Confirm the words "interpolated" and "exact", 紧/中/宽 and 入相/离相 (the handoff says the usual terms are 入相位 / 出相位). (`m85-l5-status.md`, open question 5)
6. Should the Western lab draw an arc for the Moon's range, and build the three skipped SHOULD rows: the "Move the sky" mode, the house-system compare and the planet trails with retrograde loops? (`m85-l5-status.md`, open question 6 and "Skipped")
7. Confirm "birth zone" as the second option of the as-of selector. The plan says "the chart's zone", and the route's default is the owner's configured zone, which the learner cannot choose; so the selector offers the viewer's zone and the birth's zone. [as built: the viewer's zone and the birth's zone] (`m85-l6a-status.md`, open item 2)
8. 八字 now reads the civil clock on the as-of layers, as 紫微 does (ADR-0098 supersedes ADR-0090 convention 4). Does this settle 真太阳时 on the as-of clock (first-wave question 5; ADR-0091 question 1, still open in `m85-l6a-status.md`)? [as built: civil clock for both] (`m85-l6b-status.md`, top section; `m85-l6a-status.md`, open item 3)
9. The kit's `AxisSlider` keeps its own Page Up and Page Down on the top (大限) list, so "one list up" has nothing above it; the keys line says so. Accept? (`m85-l6a-status.md`, open item 5)
10. A held Page Up through months waits about 450 ms for the request bucket, and the lab shows the wait and retries once. Accept? If it bites, the numbers of ADR-0094 section 8 are one constant. (`m85-l6a-status.md`, open item 4)
11. Should 小运 be its own layer, alone under the natal four, or a fifth column beside 流年 (which needs a wider scene)? [as built: its own layer] (`m85-l6b-status.md`, open question 1)
12. After the last 大运 (about age 104) and before the first (the stretch before 起运), the strip marks no cycle and says so. Is that enough, or should the last cycle stay marked? [as built: marks none] (`m85-l6b-status.md`, open question 2)
13. The 八字 natal figure leaves out the M7.3 element bars and foot lines, and the options are printed in words. Keep them out, or put them back? [as built: left out] (`m85-l6b-status.md`, open question 3)
14. `m85-l2a-status.md` and ADR-0090 still describe the solar clock on the as-of layers. Should a one-line pointer to ADR-0098 be added there, or is `m85-l6b-status.md` enough? (`m85-l6b-status.md`, open question 5)
15. Sampleton names two invented places (Western: 49 N 12 E, Berlin; stacks: 30 N 120 E, Shanghai). Merge them (this changes the stacks' sample chart and goldens), or leave it? (`m85-l8a-status.md`, open question 1)
16. The tab title carries the person's name unless it is hidden, and so does the browser history on the device. Hide by default, or keep the owner's one switch? (`m85-l8a-status.md`, open question 2)
17. Rebuilding a lab when a person is loaded or dropped resets its state (live, the default layer). Keep the layer and the step across the change? (`m85-l8a-status.md`, open question 3)
18. `GET /api/entities/:id` computes the person's derived charts on the server as a side effect of reading the birth. A lighter read of the birth alone would be a new endpoint: wanted? (`m85-l8a-status.md`, open question 4)
19. A place name without coordinates (the record says "Kuala Lumpur" but has no lat/lon) leaves the Western lab planets-only. Should the shell offer to type the coordinates for this page only? (`m85-l8a-status.md`, open question 5)
20. Pause in the 紫微 and 八字 labs sits below the birth form (987 and 1,104 px down at 1280 px; 1,561 and 1,609 px at 390 px). Keep it there, move the clock block above the form (this changes the Tab order of two labs and some tests), or add a sticky bar (a new control; it costs height on a 320 px window)? (`m85-l8b-status.md`, open question 1)
21. The Western wheel's frame bar (median 50 fps at 4x CPU) is missed on a busy machine by the old code and the new alike (47.6 fps both). Keep the plan's bar, or measure it on a stated quiet machine? (`m85-l8b-status.md`, open question 2)
22. The chart's mark tooltip (M7, every figure) cannot be hovered (`pointer-events: none`). Make it hoverable (a small change in `SceneFigure`, with a test), or leave it? (`m85-l8b-status.md`, open question 3)

### Needs a human

- **Screen readers** (VoiceOver, NVDA, TalkBack; L8b also names JAWS): none of the five slices ran one. Names, roles, live regions and the banner were checked by attribute, axe and the keyboard in Chromium; L8b checked the announcements as DOM text, not as speech. Checklist: `docs/handoffs/m85-screen-reader-checklist.md`.
- **Real phone and touch** (L5, L6a, L6b, L8b): no touch device in any slice. Not tried: the drag by touch and the native date and time pickers on a phone (L5); the native range, the date field and the 44 px targets, checked in Chromium only, and no slow phone (L6a); the range thumb at 4-minute resolution with a finger, and the OS reduce-motion setting, which the test emulates (L8b). The 八字 phone layout has not been looked at by a person (L6b).
- **Firefox and WebKit** (L5, L6a, L6b, L8a, L8b): Chromium only. L8b: a WebKit project exists in the config and was not run; `light-dark()`, `:has()` and the `popover` attribute are assumed from the browsers' tables. L8a: Safari and Firefox "should expose `Request.cache` in a service worker too, but that was not run."
- **Native Chinese read of zh-CN and zh-TW** (L5, L6a, L6b, L8a, L8b): zh-TW is machine converted or generated and was read by nobody (L8b, finding 13). L6b: the en and zh-CN catalogs were read by its agent only. L8b: the Chinese terms were not heard with a Chinese voice.
- **Browser zoom and Windows High Contrast** (L8b): page zoom is emulated (a 640 px window for 200%, 320 px for 400%, a root font size of 200%); the browser's own zoom was not driven. Forced colours is Chromium's media query, not Windows High Contrast.
- **Other unverified runs a person can do:**
  - L5: the lab at 390 px and in dark mode has not been reviewed by the owner; the browser's `Intl` zone data against the server's, checked only for Berlin in 1500 and Kuala Lumpur before 1900; the sidereal zodiac against a real sidereal window; a real network round trip (all loopback).
  - L6a: a person with 真太阳时 on (the place fields and `LONGITUDE_REQUIRED`) was not run in the browser.
  - L6b: the 八字 picture was looked at once, in a 1280 px screenshot; 390 px was checked by axe, the overflow check and 200% text only.
  - L8a: stored births before 1901 or after 2100 were not run with a stored record; a stored birth with a repeated or skipped clock time at the birth moment was not run.
  - Frame bars (L5, L6a, L8b): measured on shared machines. L6a's step budget is met on a quiet machine and missed on a loaded one; L8b's wheel bar was missed on the day (question 21).

## MRE (Reverse engineer): zh-CN wording for the owner (2026-11-12)

Copied once by brief DOC from the finished catalogs and pack files (`apps/web/src/lib/i18n/{en,zh-CN}/rectify*.ts`, `packages/packs/methods/rectification-*/`), as `docs/handoffs/mre-contracts.md` section 9 rule 6 asks. As in the sections above, a row is a string that a status file or this check flags. The ten rectify areas hold 744 keys. en and zh-CN have the same keys (checked 2026-11-12, zero missing either way), so the full zh-CN text is read in the catalog files, not copied here. zh-TW is generated by `corepack pnpm i18n:zh-tw`; nobody has read it.

### Flagged strings and terms

1. **`nav.rectify`** (shell area, `apps/web/src/lib/i18n/zh-CN/shell.ts`) · **English:** Reverse engineer · **简体中文:** 反推出生时间 · **Why flagged:** the plan's name default (a) is "Reverse engineer" in the nav, with zh-CN 反推出生时间 marked unverified (plan section 13, question 13; S3 status). Owner: confirm the name.
2. **`rectify.soft.caveat.test`** · **English:** The one published test of such timing techniques that was found has not been peer reviewed, and it found these techniques do no better than chance. · **简体中文:** 已找到的、对这类推运技法的唯一公开检验未经同行评审，其结果是这些技法并不比随机更好。 · **Why flagged:** it states a study's result as fact on screen. SO6 asks the owner to approve it or reword it (SO6 status). The study is not checked (plan 3.5; the source list in SO1 status).
3. **Soft rule labels** (`packages/packs/methods/rectification-default/techniques.yaml`, 51 labels, listed below). Some labels name an event and a condition: the Western `marriage` label ("结婚：行运金星、木星或土星与本命下降点或上升点成合相或冲相") and the 八字 `education` label ("求学：流年或大运天干的十神为正印或偏印"). The P2 lint lists 十神 as a subject word but finds no meaning verb, so it passes. Each label still reads as a claim that the event follows the condition. Owner: keep the labels as rule text under "rule of pack X (source Y): held / not held", or name the geometry only. Also: every source row is "named from memory, not checked" (SO1, contract 12.4), and the 11 bazi rows are still unchecked (SO4 status).
4. **会 in app mechanics.** The P2 word list (`packages/core/src/guides/p2-words.ts`) treats 会 as predictive. The check passes these three strings, which say what the app will do: `rectify.setup.gender.hint` "它只影响四柱中的起运一步。不确定时，两种都会尝试。"; `rectify.start.list.trashEmptyBody` "移入回收站的案例会留在这里，可以还原。"; `rectify.caveat.civil` "……每个时间窗都会注明它采用哪一种。". Owner: allow 会 for what the app does, or reword (for example 并尝试两种). The X1 status raised the same rule for second person (item 5).
5. **Second person and predictive words in mechanics** (X1 owner question). The committed catalogs were reworded to avoid 你, 您 and 会 (commit cd993d2). The rule is strict in the learn area too. Owner: decide the rule once for every rectify area (item 4 depends on it). The test follows the decision.
6. **`rectify.packs.pointer`** (`rectify.ts`) · **简体中文:** 问题来自反推出生时间的方法包。请在“方法包”中选择目前使用的包。 · **Why flagged:** added by U8 to the shared `rectify` catalog; U8 status asks that its wording come here.
7. **时辰 has no gloss in the rectify areas** (`rectify.q.field.branches` "可能的时辰", `rectify.review.edit.branches` "时辰"). The learn area's open question asks whether 时辰（2 小时） is the gloss (M8.5 wording questions, above). Owner: one answer for both areas.
8. **Terms checked and kept (found while collecting):** 案例 is the one word for the case throughout; 人物 is the person type label used by the entities area; 时间窗 is the window term (候选 appears only as the tab name). No change proposed.

### Pack wording (zh-CN as the person reads it)

Generated from the pack files on 2026-11-12: the 17 hard questions, the 10 event questions (all 27 questions are in `rectification-default` since the fold of 2026-11-12, ADR-0114), and the 5 soft techniques with their 51 rule labels. Each question line gives `text`, `why` (the arithmetic only, P2) and `help`. The zh-TW lines in the pack files are machine converted (OpenCC) and unreviewed. The pack file is the source; change it by editing the YAML and running `corepack pnpm i18n:zh-tw`.

#### Default question bank (`rectification-default`, 17 questions)

- `doc_birth_clock` (documents) · **Text:** 文件上记载的出生时刻（出生证明、医院记录、成长册） · **Why asked:** 文件上的时刻只保留其前后的几分钟，因此范围内每一天的可行时间都缩到这一小段。 · **Help:** 按文件所印填写钟表时间；若只写了一段，请填两端。所选精度表示文件有多精确。
- `doc_birth_date` (documents) · **Text:** 文件上记载的出生日期 · **Why asked:** 文件上的日期把搜索限制在那一天，或文件给出的区间内。 · **Help:** 单独一天，请填从该日到同一日的区间。
- `birth_period` (date) · **Text:** 出生所在的日期或年份范围 · **Why asked:** 范围越窄，搜索的天数越少：一年为 365 天，十年约 3,650 天。 · **Help:** 可填日期区间、年份区间，或某一天的年龄。
- `weekday` (date) · **Text:** 出生那天是星期几 · **Why asked:** 星期每 7 天重复一次，因此只保留范围内七分之一的日子。 · **Help:** 按当地的民用日期计，而非其他时区的日期。
- `lunar_birthday` (date) · **Text:** 农历生日（月和日） · **Why asked:** 农历的月和日每年出现一次，因此范围内每年只保留约一天。 · **Help:** 闰月须单独标明；农历年份可以不填。
- `zodiac_animal` (date) · **Text:** 出生年的生肖 · **Why asked:** 十二生肖每 12 年轮一次，每种生肖保留十二分之一的年份。 · **Help:** 新的一年从哪天算起取决于所选流派：立春或农历新年。
- `birth_hour_branch` (time_of_day) · **Text:** 出生的时辰（可多选） · **Why asked:** 一个时辰占一天 24 小时中的 2 小时，因此单选一个时辰只保留十二分之一的时间。 · **Help:** 把可能的时辰都选上。晚子时（23:00 至 24:00）按所选流派处理。
- `birth_clock_rough` (time_of_day) · **Text:** 出生的钟表时间，按所知的精度填写 · **Why asked:** 一段时间只保留这一段：6:00 至 12:00 保留每天的四分之一。 · **Help:** 可填单个时刻，或一段的两端。跨午夜的时段要分成两个答案。
- `dark_or_light` (circumstances) · **Text:** 出生时外面是天黑还是天亮 · **Why asked:** 出生地的日出和日落把一天分成两段，两段之间是晨昏蒙影。 · **Help:** 天黑：太阳在地平线下 6 度以上；天亮：太阳已升起；晨昏：介于两者之间。
- `year_pillar` (chart_facts) · **Text:** 出生的年柱 · **Why asked:** 年柱每 60 年重复一次，因此保留六十分之一的年份。 · **Help:** 以天干地支表示，如甲子。新的一年从立春还是农历新年算起，取决于所选流派。
- `month_pillar` (chart_facts) · **Text:** 出生的月柱 · **Why asked:** 月柱持续约 30 天，每 5 年重复一次，因此保留约六十分之一的日子。 · **Help:** 月份在十二个节（节气）交替，而不是农历初一。
- `day_pillar` (chart_facts) · **Text:** 出生的日柱 · **Why asked:** 日柱每 60 天重复一次，因此保留六十分之一的日子。 · **Help:** 日柱在午夜或 23:00（晚子时）更换，取决于所选流派。
- `hour_pillar` (chart_facts) · **Text:** 出生的时柱 · **Why asked:** 时柱持续 2 小时，每 5 天重复一次，因此在每 5 天中保留 2 小时。 · **Help:** 时干由日干推出，所以日柱与时柱是一并核对的。
- `moon_sign` (chart_facts) · **Text:** 出生时的月亮星座（回归黄道） · **Why asked:** 月亮在每个星座停留约 2.3 天，因此一个星座保留约十二分之一的时间。 · **Help:** 回归黄道的十二星座，从白羊到双鱼；无需出生地。
- `rising_sign` (chart_facts) · **Text:** 出生时的上升星座 · **Why asked:** 上升星座一天内轮过十二个星座，因此一个星座每天保留约两小时。 · **Help:** 回归黄道星座。需要出生地；一个星座占的时间随纬度而变。
- `midheaven_sign` (chart_facts) · **Text:** 出生时的中天（MC）星座 · **Why asked:** 中天一天内轮过十二个星座，因此一个星座每天保留约两小时。 · **Help:** 回归黄道星座。需要出生地的经度。
- `yun_age` (chart_facts) · **Text:** 排盘所印的起运年龄 · **Why asked:** 所印的起运年龄精确到日，其一天约对应出生时间的 12 分钟，自最近的节起算。 · **Help:** 按所印填写年、月、日。结果取决于来源所用的起运算法。

#### Event questions (`rectification-default`, 10 of its 27 questions; the rest are the hard bank)

- `marriage` (events) · **Text:** 一次结婚的日期 · **Why asked:** 所选技法中列有此类事件的每条规则，都在每个候选时间窗内逐一检验。成立的规则数，与平移后的时间窗的同一计数并列显示。 · **Help:** 按所知的精确程度填写年、月或日。日期越不精确，容许范围越宽，数值由规则包为各技法给出。
- `divorce` (events) · **Text:** 一次离婚的日期 · **Why asked:** 所选技法中列有此类事件的每条规则，都在每个候选时间窗内逐一检验。成立的规则数，与平移后的时间窗的同一计数并列显示。 · **Help:** 按所知的精确程度填写年、月或日。日期越不精确，容许范围越宽，数值由规则包为各技法给出。
- `child_birth` (events) · **Text:** 一个孩子出生的日期 · **Why asked:** 所选技法中列有此类事件的每条规则，都在每个候选时间窗内逐一检验。成立的规则数，与平移后的时间窗的同一计数并列显示。 · **Help:** 按所知的精确程度填写年、月或日。日期越不精确，容许范围越宽，数值由规则包为各技法给出。
- `bereavement` (events) · **Text:** 一位近亲去世的日期 · **Why asked:** 所选技法中列有此类事件的每条规则，都在每个候选时间窗内逐一检验。成立的规则数，与平移后的时间窗的同一计数并列显示。 · **Help:** 按所知的精确程度填写年、月或日。日期越不精确，容许范围越宽，数值由规则包为各技法给出。
- `relocation` (events) · **Text:** 迁往另一座城市或另一个国家的日期 · **Why asked:** 所选技法中列有此类事件的每条规则，都在每个候选时间窗内逐一检验。成立的规则数，与平移后的时间窗的同一计数并列显示。 · **Help:** 按所知的精确程度填写年、月或日。日期越不精确，容许范围越宽，数值由规则包为各技法给出。
- `education` (events) · **Text:** 开始或完成一段学业的日期 · **Why asked:** 所选技法中列有此类事件的每条规则，都在每个候选时间窗内逐一检验。成立的规则数，与平移后的时间窗的同一计数并列显示。 · **Help:** 按所知的精确程度填写年、月或日。日期越不精确，容许范围越宽，数值由规则包为各技法给出。
- `career_start` (events) · **Text:** 开始第一份工作或创业的日期 · **Why asked:** 所选技法中列有此类事件的每条规则，都在每个候选时间窗内逐一检验。成立的规则数，与平移后的时间窗的同一计数并列显示。 · **Help:** 按所知的精确程度填写年、月或日。日期越不精确，容许范围越宽，数值由规则包为各技法给出。
- `career_change` (events) · **Text:** 换工作或转行的日期 · **Why asked:** 所选技法中列有此类事件的每条规则，都在每个候选时间窗内逐一检验。成立的规则数，与平移后的时间窗的同一计数并列显示。 · **Help:** 按所知的精确程度填写年、月或日。日期越不精确，容许范围越宽，数值由规则包为各技法给出。
- `illness_or_accident` (events) · **Text:** 一次重病或意外的日期 · **Why asked:** 所选技法中列有此类事件的每条规则，都在每个候选时间窗内逐一检验。成立的规则数，与平移后的时间窗的同一计数并列显示。 · **Help:** 按所知的精确程度填写年、月或日。日期越不精确，容许范围越宽，数值由规则包为各技法给出。
- `windfall_or_loss` (events) · **Text:** 一笔大额钱财收入或损失的日期 · **Why asked:** 所选技法中列有此类事件的每条规则，都在每个候选时间窗内逐一检验。成立的规则数，与平移后的时间窗的同一计数并列显示。 · **Help:** 按所知的精确程度填写年、月或日。日期越不精确，容许范围越宽，数值由规则包为各技法给出。

#### Soft technique tables (`rectification-default/techniques.yaml`, 5 techniques)

- `western_transit_angles` · **Name:** 行运与轴点
  - `marriage` · **Label:** 结婚：行运金星、木星或土星与本命下降点或上升点成合相或冲相
  - `divorce` · **Label:** 离婚：行运土星、天王星或冥王星与本命下降点或上升点成合相或冲相
  - `child_birth` · **Label:** 子女出生：行运木星、月亮或金星与本命天底或上升点成合相或冲相
  - `bereavement` · **Label:** 近亲去世：行运土星、冥王星或海王星与本命天底或天顶成合相或冲相
  - `relocation` · **Label:** 迁居：行运天王星、木星或火星与本命天底或上升点成合相或冲相
  - `education` · **Label:** 求学：行运水星、木星或土星与本命天顶或上升点成合相或冲相
  - `career_start` · **Label:** 开始工作：行运土星、木星或太阳与本命天顶成合相或冲相
  - `career_change` · **Label:** 职业变动：行运天王星、土星或冥王星与本命天顶或上升点成合相或冲相
  - `illness_or_accident` · **Label:** 疾病或意外：行运火星、土星、天王星或海王星与本命上升点成合相或冲相
  - `windfall_or_loss` · **Label:** 钱财得失：行运木星、土星、海王星或冥王星与本命天顶或天底成合相或冲相
- `western_secondary_progression` · **Name:** 次限推运与轴点
  - `marriage` · **Label:** 结婚：推运金星、木星或土星与本命下降点或上升点成合相或冲相
  - `divorce` · **Label:** 离婚：推运土星、天王星或冥王星与本命下降点或上升点成合相或冲相
  - `child_birth` · **Label:** 子女出生：推运木星、月亮或金星与本命天底或上升点成合相或冲相
  - `bereavement` · **Label:** 近亲去世：推运土星、冥王星或海王星与本命天底或天顶成合相或冲相
  - `relocation` · **Label:** 迁居：推运天王星、木星或火星与本命天底或上升点成合相或冲相
  - `education` · **Label:** 求学：推运水星、木星或土星与本命天顶或上升点成合相或冲相
  - `career_start` · **Label:** 开始工作：推运土星、木星或太阳与本命天顶成合相或冲相
  - `career_change` · **Label:** 职业变动：推运天王星、土星或冥王星与本命天顶或上升点成合相或冲相
  - `illness_or_accident` · **Label:** 疾病或意外：推运火星、土星、天王星或海王星与本命上升点成合相或冲相
  - `windfall_or_loss` · **Label:** 钱财得失：推运木星、土星、海王星或冥王星与本命天顶或天底成合相或冲相
- `western_solar_arc` · **Name:** 太阳弧推运与轴点
  - `marriage` · **Label:** 结婚：太阳弧推运的金星、木星或土星与本命下降点或上升点成合相或冲相
  - `divorce` · **Label:** 离婚：太阳弧推运的土星、天王星或冥王星与本命下降点或上升点成合相或冲相
  - `child_birth` · **Label:** 子女出生：太阳弧推运的木星、月亮或金星与本命天底或上升点成合相或冲相
  - `bereavement` · **Label:** 近亲去世：太阳弧推运的土星、冥王星或海王星与本命天底或天顶成合相或冲相
  - `relocation` · **Label:** 迁居：太阳弧推运的天王星、木星或火星与本命天底或上升点成合相或冲相
  - `education` · **Label:** 求学：太阳弧推运的水星、木星或土星与本命天顶或上升点成合相或冲相
  - `career_start` · **Label:** 开始工作：太阳弧推运的土星、木星或太阳与本命天顶成合相或冲相
  - `career_change` · **Label:** 职业变动：太阳弧推运的天王星、土星或冥王星与本命天顶或上升点成合相或冲相
  - `illness_or_accident` · **Label:** 疾病或意外：太阳弧推运的火星、土星、天王星或海王星与本命上升点成合相或冲相
  - `windfall_or_loss` · **Label:** 钱财得失：太阳弧推运的木星、土星、海王星或冥王星与本命天顶或天底成合相或冲相
- `ziwei_liunian_sihua` · **Name:** 流年四化入宫
  - `marriage` · **Label:** 结婚：流年四化落入夫妻宫
  - `divorce` · **Label:** 离婚：流年四化落入夫妻宫
  - `child_birth` · **Label:** 子女出生：流年四化落入子女宫
  - `bereavement` · **Label:** 近亲去世：流年四化落入父母宫、兄弟宫、夫妻宫或子女宫
  - `relocation` · **Label:** 迁居：流年四化落入迁移宫
  - `education` · **Label:** 求学：流年四化落入父母宫
  - `career_start` · **Label:** 开始工作：流年四化落入官禄宫
  - `career_change` · **Label:** 职业变动：流年四化落入官禄宫
  - `illness_or_accident` · **Label:** 疾病或意外：流年四化落入疾厄宫
  - `windfall_or_loss` · **Label:** 钱财得失：流年四化落入财帛宫
- `bazi_dayun_liunian` · **Name:** 大运与流年天干
  - `marriage_male` · **Label:** 结婚（男）：流年或大运天干的十神为正财或偏财
  - `marriage_female` · **Label:** 结婚（女）：流年或大运天干的十神为正官或七杀
  - `divorce_male` · **Label:** 离婚（男）：流年或大运天干的十神为正财或偏财
  - `divorce_female` · **Label:** 离婚（女）：流年或大运天干的十神为正官或七杀
  - `child_birth_male` · **Label:** 子女出生（男）：流年或大运天干的十神为正官或七杀
  - `child_birth_female` · **Label:** 子女出生（女）：流年或大运天干的十神为食神或伤官
  - `bereavement` · **Label:** 近亲去世：流年或大运天干的十神为正印或偏财
  - `education` · **Label:** 求学：流年或大运天干的十神为正印或偏印
  - `career_start` · **Label:** 开始工作：流年或大运天干的十神为正官或七杀
  - `career_change` · **Label:** 职业变动：流年或大运天干的十神为正官、七杀或伤官
  - `windfall_or_loss` · **Label:** 钱财得失：流年或大运天干的十神为正财、偏财或劫财

### Life events first-class: Life events step and Candidates by support (added by INT, 2026-11-12)

After the owner's decision of 2026-11-12 (life events first-class, rank-only; ADR-0114) the Reverse engineer has a Life events step (`rectifyEvents`, brief B1), a Candidates list ordered by support with a headline, a badge and per-rule lines (B3, D), and a run-panel line for the events (B2). The strings of the first two are listed in full below, as the section above asks, so a native reader can read them in one place; zh-TW is generated and unread. INT already made two terms agree (人生事件 for Life events on the Candidates note, 软性技法 for soft techniques there); the points below are for a native reader.

#### For a native reader

1. **支持度** for "support" (`rectify.cand.support.*`, `rectify.cand.sort.support`). It is a count (rules held out of rules tried), not a probability, and the screens say so in numbers. 支持度 can read as statistical support or likelihood. Alternatives: 成立率, 吻合度. Owner: keep or choose.
2. **成立 / 不成立** for held / not held, and **已计入** for the old "counted" line (`rectify.cand.rules.*`). 符合 / 不符合 is the other usual pair.
3. **对照** for the control ("高于对照", `rectify.cand.support.above`): the shifted windows. Does 对照 alone read as the shifted-window comparison, or does it need 对照组 or 平移对照?
4. **打包** in `rectify.ev.how.private` ("不出现在任何导出、打包、剪贴板复制或 MCP 工具里"): elsewhere the app words "bundle" as 导出内容 (`help.app.bundle.term`, `settings.help.tryBundle`). Owner: one word.
5. **猜的** and **我想是这样** (`rectify.ev.confidence`) for "A guess" and "I think so": casual but short, and the same words as the Questions step (checked). Owner: confirm the register.
6. **人生事件** is the name everywhere (tab, step, run panel, Candidates note, the toggle); 生活事件 was one stray and is fixed.
7. The rule lines print the pack's own sentences (technique, rule, source) in the pack's language, so a zh-CN screen mixes in English source titles in places (pack data, MRE-4 and MRE-17).

#### Life events step (`rectifyEvents`, `rectify.ev.*`, all 47 keys)

- `rectify.ev.title` · **English:** Life events · **简体中文:** 人生事件
- `rectify.ev.lead` · **English:** Dated events from the life of the person the case is about can be entered here, several of each kind. Every kind and every entry is optional. · **简体中文:** 这里可以录入案例所涉之人的带日期的人生事件，每一类可录入多条。每一类、每一条都是可选的。
- `rectify.ev.loadFailed` · **English:** This case could not be opened. · **简体中文:** 无法打开这个案例。
- `rectify.ev.noPack` · **English:** No rectification question pack is installed, so there are no kinds of event to list. A pack is chosen under Method packs in Settings. · **简体中文:** 尚未安装反推出生时间的问题包，因此没有可列出的事件类别。问题包在“设置”的“方法包”中选择。
- `rectify.ev.noKinds` · **English:** The pack in use has no event questions, so there is nothing to enter here. · **简体中文:** 当前使用的问题包没有事件类问题，这里没有可录入的内容。
- `rectify.ev.how.title` · **English:** How entries are used · **简体中文:** 录入的内容如何使用
- `rectify.ev.how.arithmetic` · **English:** Each dated event is compared with the pack’s rules for each candidate window, and the count of rules that hold is shown. Events only re-order the windows and never remove one. The techniques are not validated. · **简体中文:** 每个带日期的事件，都在每个候选时间窗内与规则包中对应的规则逐条比对，并给出成立的规则数。事件只调整时间窗的次序，不剔除任何一个。这些技法未经验证。
- `rectify.ev.how.guess` · **English:** An entry marked as a guess is kept in the case but is not compared. · **简体中文:** 标为“猜的”的条目保存在案例中，但不参与比对。
- `rectify.ev.how.private` · **English:** Life events are sensitive. They stay on this server, in its database. They appear in no export, bundle, clipboard copy or MCP tool, and deleting the case permanently deletes them. · **简体中文:** 人生事件属于敏感信息。它们只保存在本服务器的数据库中，不出现在任何导出、打包、剪贴板复制或 MCP 工具里；永久删除案例时一并删除。
- `rectify.ev.how.leave` · **English:** Skip, I don’t know and Prefer not to say have the same effect: nothing is compared for that kind. · **简体中文:** “跳过”“不知道”“不想说”的效果相同：这一类不参与比对。
- `rectify.ev.softOff` · **English:** Soft techniques are off for this case, so entries are saved but not compared yet. They are switched on in Set-up. · **简体中文:** 本案例未开启软性技法，因此条目只保存、暂不比对。软性技法在“设置”步骤中开启。
- `rectify.ev.softOffLink` · **English:** Open Set-up · **简体中文:** 打开“设置”步骤
- `rectify.ev.count` · **English:** {n, plural, one {# event entered} other {# events entered}} · **简体中文:** {n, plural, other {已录入 # 个事件}}
- `rectify.ev.removed` · **English:** Entry removed. · **简体中文:** 已移除一条。
- `rectify.ev.undo` · **English:** Undo · **简体中文:** 撤销
- `rectify.ev.add` · **English:** Add an entry · **简体中文:** 添加一条
- `rectify.ev.addNamed` · **English:** Add an entry: {what} · **简体中文:** 添加一条：{what}
- `rectify.ev.edit` · **English:** Edit · **简体中文:** 编辑
- `rectify.ev.editNamed` · **English:** Edit entry {n}: {what} · **简体中文:** 编辑第 {n} 条：{what}
- `rectify.ev.remove` · **English:** Remove · **简体中文:** 移除
- `rectify.ev.removeNamed` · **English:** Remove entry {n}: {what} · **简体中文:** 移除第 {n} 条：{what}
- `rectify.ev.full` · **English:** {n, plural, one {At most # entry for this kind.} other {At most # entries for this kind.}} · **简体中文:** {n, plural, other {这一类最多 # 条。}}
- `rectify.ev.entry` · **English:** {date} · {exact} · {sure} · **简体中文:** {date} · {exact} · {sure}
- `rectify.ev.leaveNamed` · **English:** {state, select, skipped {Skip} unknown {I don’t know} declined {Prefer not to say} other {{state}}}: {what} · **简体中文:** {state, select, skipped {跳过} unknown {不知道} declined {不想说} other {{state}}}：{what}
- `rectify.ev.leave.skipped` · **English:** Skip · **简体中文:** 跳过
- `rectify.ev.leave.unknown` · **English:** I don’t know · **简体中文:** 不知道
- `rectify.ev.leave.declined` · **English:** Prefer not to say · **简体中文:** 不想说
- `rectify.ev.left` · **English:** {state, select, skipped {Skipped.} unknown {Marked “I don’t know”.} declined {Marked “Prefer not to say”.} other {{state}}} Nothing is compared for this kind. · **简体中文:** {state, select, skipped {已跳过。} unknown {已标为“不知道”。} declined {已标为“不想说”。} other {{state}}}这一类不参与比对。
- `rectify.ev.reopen` · **English:** Enter dates after all · **简体中文:** 还是录入日期
- `rectify.ev.reopenNamed` · **English:** Enter dates after all: {what} · **简体中文:** 还是录入日期：{what}
- `rectify.ev.form.new` · **English:** New entry · **简体中文:** 新的一条
- `rectify.ev.form.edit` · **English:** Entry {n} · **简体中文:** 第 {n} 条
- `rectify.ev.field.precision` · **English:** How exact is the date · **简体中文:** 日期精确到什么程度
- `rectify.ev.precision` · **English:** {id, select, year {To the year} month {To the month} day {To the day} unsure {Not sure} other {{id}}} · **简体中文:** {id, select, year {精确到年} month {精确到月} day {精确到日} unsure {不确定} other {{id}}}
- `rectify.ev.precisionHint` · **English:** Year, month and day compare the date to that length. Not sure compares it to the year, whatever else is typed. · **简体中文:** “年”“月”“日”按所选的长度比对日期。“不确定”无论还填了什么，都只按年比对。
- `rectify.ev.field.year` · **English:** Year · **简体中文:** 年
- `rectify.ev.field.month` · **English:** Month (1 to 12) · **简体中文:** 月（1 到 12）
- `rectify.ev.field.day` · **English:** Day · **简体中文:** 日
- `rectify.ev.field.confidence` · **English:** How sure is the date · **简体中文:** 这个日期有多确定
- `rectify.ev.confidence` · **English:** {id, select, certain {Certain} think_so {I think so} guess {A guess} other {{id}}} · **简体中文:** {id, select, certain {确定} think_so {我想是这样} guess {猜的} other {{id}}}
- `rectify.ev.confidenceHint` · **English:** A guess is kept in the case but is not compared. · **简体中文:** “猜的”保存在案例中，但不参与比对。
- `rectify.ev.field.note` · **English:** Note · **简体中文:** 备注
- `rectify.ev.noteHint` · **English:** Optional, up to 200 characters. No names are needed. · **简体中文:** 可不填，最多 200 个字符。不必写姓名。
- `rectify.ev.save` · **English:** Save entry · **简体中文:** 保存这一条
- `rectify.ev.cancel` · **English:** Cancel · **简体中文:** 取消
- `rectify.ev.invalid` · **English:** This date is incomplete or cannot exist. The year is from 1850 to 2100. Check the fields above. · **简体中文:** 这个日期不完整，或根本不存在。年份范围是 1850 到 2100。请检查上面的各项。
- `rectify.ev.link` · **English:** Add life events · **简体中文:** 添加人生事件

#### Candidates by support and the rule lines (`rectifyCandidates`, the new keys `rectify.cand.sort|support|rules|events.*`)

- `rectify.cand.sort.label` · **English:** Order of the windows · **简体中文:** 时间窗的顺序
- `rectify.cand.sort.support` · **English:** By support · **简体中文:** 按支持度
- `rectify.cand.sort.time` · **English:** By time · **简体中文:** 按时间
- `rectify.cand.support.headline` · **English:** {n, plural, one {# window} other {# windows}}. Highest support: {label}, rules held {held} of {tried} tried; windows of the same width shifted in steps of 20 minutes held between {low} and {high}. · **简体中文:** {n} 个时间窗。支持度最高：{label}，检验 {tried} 条规则，成立 {held} 条；宽度相同、以 20 分钟为步长平移的时间窗，成立数在 {low} 与 {high} 之间。
- `rectify.cand.support.headlineAlone` · **English:** {n, plural, one {# window} other {# windows}}. Highest support: {label}, rules held {held} of {tried} tried; no shifted window of the same width could be counted. · **简体中文:** {n} 个时间窗。支持度最高：{label}，检验 {tried} 条规则，成立 {held} 条；宽度相同的平移时间窗无法计数。
- `rectify.cand.support.same` · **English:** {n, plural, one {# window} other {# windows}}. The {counted} windows with a count held the same share of the rules tried, so no window has the highest support and the order by support is the order by time. · **简体中文:** {n} 个时间窗。有计数的 {counted} 个时间窗成立的规则占比相同，所以没有支持度最高的时间窗，按支持度的顺序就是按时间的顺序。
- `rectify.cand.support.tied` · **English:** {n, plural, one {# other window held the same share.} other {# other windows held the same share.}} · **简体中文:** 另有 {n} 个时间窗的占比相同。
- `rectify.cand.support.heldOf` · **English:** {held} of {tried} · **简体中文:** {tried} 条中的 {held} 条
- `rectify.cand.support.above` · **English:** Above the control: the shifted windows held a smaller share of the rules in all {counted} cases. · **简体中文:** 高于对照：在全部 {counted} 个平移时间窗中，成立的规则占比都更小。
- `rectify.cand.support.notAbove` · **English:** Not above the control: the shifted windows held the same rules at least as often in {asOften} of {counted} cases. · **简体中文:** 不高于对照：在 {counted} 个平移时间窗中，有 {asOften} 个成立的规则至少一样多。
- `rectify.cand.support.badge` · **English:** Highest support · **简体中文:** 支持度最高
- `rectify.cand.support.held` · **English:** Rules held: {held} of {tried} tried · **简体中文:** 成立的规则：检验 {tried} 条，成立 {held} 条
- `rectify.cand.support.noneTried` · **English:** No rule was tried for this window. · **简体中文:** 这个时间窗没有检验任何规则。
- `rectify.cand.support.older` · **English:** These counts were made for earlier settings or answers; the order can change after the next count. · **简体中文:** 这些计数是按更早的设置或回答得出的；下次计数后，顺序可能改变。
- `rectify.cand.rules.title` · **English:** Rules for this window · **简体中文:** 这个时间窗的规则
- `rectify.cand.rules.event` · **English:** {label}: {date} · **简体中文:** {label}：{date}
- `rectify.cand.rules.item` · **English:** {technique}, {rule} · **简体中文:** {technique}，{rule}
- `rectify.cand.rules.line` · **English:** Rule of pack “{pack}” (source {source}): {state} · **简体中文:** 规则包“{pack}”的规则（出处：{source}）：{state}
- `rectify.cand.rules.held` · **English:** held · **简体中文:** 成立
- `rectify.cand.rules.notHeld` · **English:** not held · **简体中文:** 不成立
- `rectify.cand.rules.some` · **English:** held in {held} of {tried} variants · **简体中文:** 在 {tried} 个变体中的 {held} 个成立
- `rectify.cand.rules.counted` · **English:** counted · **简体中文:** 已计入
- `rectify.cand.rules.countedNote` · **English:** This result was made before it listed the rules that held. It holds one count for this window, {held} of {tried}, so each line says counted. · **简体中文:** 这个结果生成时还不列出成立的规则。它只给出这个时间窗的一个计数：检验 {tried} 条，成立 {held} 条，所以每一行都写“已计入”。
- `rectify.cand.rules.noneTried` · **English:** No rule was tried for this window, so there is no line to list. · **简体中文:** 这个时间窗没有检验任何规则，没有可列的行。
- `rectify.cand.events.none` · **English:** No dated event has been entered. Dated events let the windows be ordered by support, a count of the rules of the pack that held. · **简体中文:** 还没有填写带日期的事件。有了带日期的事件，时间窗才能按支持度排序；支持度是规则包中成立的规则数。
- `rectify.cand.events.link` · **English:** Open Life events · **简体中文:** 打开人生事件
- `rectify.cand.events.off` · **English:** Soft techniques are off for this case. With them on, dated events let the windows be ordered by support. · **简体中文:** 这个案例没有开启软性技法。开启后，带日期的事件可用来按支持度排序时间窗。

## Round Tarot meanings (2026-11-18)

New built-in deck `packages/packs/decks/round-tarot-78` (banded orientation, SPEC 7.2, no images). Its `meanings/en.yaml` has, for each of the 78 cards, 3 to 6 keywords, one general sentence and one sentence for each band (`upright`, `right_tilt`, `reversed`, `left_tilt`). Every text is an agent draft in original wording, not reviewed.

- Right tilt is written as the card's energy turned outward (emerging, visible) and left tilt as turned inward (private, receding), from the band hints of SPEC 6.3. Is that the reading you want, and are four bands enough (the tilt bands are 150 degrees wide)?
- `zh-CN`: only names, band labels (正位, 右倾, 逆位, 左倾 from SPEC 6.3) and the deck name and description (圆形塔罗（倾斜读法）) are Chinese. The meanings are English only, as with `rws-1909`.
- The court cards keep Page, Knight, Queen and King, not the Daughter, Son, Priestess and Shaman of the SPEC 7.2 example, because that naming comes from a published round deck.

### M9 (Professional): settings (`professionalSettings`, W2, 2026-11-19)

The Professional section of Settings and the consent texts page. Every string is in `en`, `zh-CN` and the generated `zh-TW`. Mechanics only (P2): the app writes no interpretation; the only wording it supplies is the three starter disclaimers, which the person edits and must review for their jurisdiction (SPEC 13, OPEN-QUESTIONS M9-8).

#### Starter disclaimers (editable text, inserted into the draft by "Add the three starter texts")

- `professionalSettings.starter.reflection` · **English:** For reflection and entertainment: "This session is offered for reflection and entertainment only. It does not predict the future, and nothing said in it is certain." · **简体中文:** 仅供反思与娱乐：“本次咨询仅供反思与娱乐之用，不预测未来，其中任何说法都不是确定的。”
- `professionalSettings.starter.noAdvice` · **English:** No medical, legal or financial advice: "Nothing in this session or report is medical, legal or financial advice. For those matters, please consult a qualified professional." · **简体中文:** 不构成医疗、法律或财务建议：“本次咨询及报告中的任何内容都不构成医疗、法律或财务建议。如涉及这些方面，请咨询有资质的专业人士。”
- `professionalSettings.starter.adults` · **English:** Adults only: "This session is for adults only. By taking part you confirm that you are an adult where you live." · **简体中文:** 仅限成年人：“本次咨询仅限成年人参加。参加即表示你确认自己在所在地已成年。”

#### Key terms

- Professional (the section) · **简体中文:** 专业功能. "Use the professional features" is 使用专业功能.
- Disclaimer · **简体中文:** 免责声明 (the machine-converted zh-TW is 免責宣告; Taiwan usage is 免責聲明, which needs a term pair in `zh-TW/overrides.ts`).
- Client · 客户, as in `entities.*`. Practitioner's name on reports · 报告上的署名.
- Consent text · 同意文本; version · 版本 ("version 3" is 第 3 版, the badge is v3); "Latest" · 最新; hash · 哈希; "Included in reports by default" · 默认包含在报告中.
- "Exported for a model" · 导出给模型, as the existing consent strings say it.

#### For a native reader

- Is 咨询 (a session) the right word for a reading done for a client, or would 占卜 or 解读 read better in the starter texts? The strings avoid 占卜师 and 客户 inside the disclaimers because the person's clients read them.
- The adult wording says "an adult where you live" on purpose, because the age of majority differs by country; the English and Chinese starters do not name 18.
- `professionalSettings.key` names `SESHATLAS_FIELD_KEY` and `docs/DEPLOY.md` in the UI text. Is a file name in the interface acceptable, or should it say "the server's settings"?

### M9 (Professional): clients and consent (`professional`, W1a, 2026-11-19)

The client fields of a person, the consent flow of a client (text version and channel) and the clients list. Every string is in `en`, `zh-CN` and the generated `zh-TW`. Mechanics only (P2): the app writes no wording of its own that a client reads; the consent text is the practitioner's.

#### Client fields (`professional.client.*`)

- `professional.client.title` · **English:** Client details · **简体中文:** 客户资料
- `professional.client.lead` · **English:** Kept with this person only. They are never added to what you send to a model, to a connected app or to the statistics. Every field is optional. · **简体中文:** 只保存在这个人名下。它们绝不会加入你交给模型的内容、已连接的应用或统计。所有项目都是可选的。
- `professional.client.contact` · **English:** Contact · **简体中文:** 联系方式
- `professional.client.contactHint` · **English:** An email, a phone number or an address, up to 500 characters. Stored encrypted with the server’s field key. Empty the box to remove it. · **简体中文:** 邮箱、电话或地址，最多 500 个字符。用服务器的字段密钥加密保存。清空输入框即可删除。
- `professional.client.contactLocked` · **English:** Locked: this server has no usable SESHATLAS_FIELD_KEY · **简体中文:** 已锁定：这台服务器没有可用的 SESHATLAS_FIELD_KEY
- `professional.client.contactLockedHelp` · **English:** A contact is saved for this person but cannot be opened. Set SESHATLAS_FIELD_KEY to the key it was saved with and restart the server (see “Client contacts and the field key” in docs/DEPLOY.md). Until then it stays as it is and cannot be edited here. · **简体中文:** 这个人已保存了联系方式，但无法打开。请把 SESHATLAS_FIELD_KEY 设为保存时所用的密钥，然后重启服务器（见 docs/DEPLOY.md 中的“Client contacts and the field key”）。在此之前它保持原样，也不能在这里编辑。
- `professional.client.contactTooLong` · **English:** A contact can be up to 500 characters. · **简体中文:** 联系方式最多 500 个字符。
- `professional.client.keyRequired` · **English:** To save a contact, the server needs SESHATLAS_FIELD_KEY (see “Client contacts and the field key” in docs/DEPLOY.md). Nothing was saved. Empty this box to save the rest. · **简体中文:** 要保存联系方式，服务器需要 SESHATLAS_FIELD_KEY（见 docs/DEPLOY.md 中的“Client contacts and the field key”）。没有保存任何内容。清空此框即可保存其余内容。
- `professional.client.language` · **English:** Preferred language · **简体中文:** 偏好语言
- `professional.client.languageHint` · **English:** A language tag such as en, zh-CN or ms: the language to write to them in. · **简体中文:** 语言标签，例如 en、zh-CN 或 ms：用哪种语言与对方交流。
- `professional.client.languageInvalid` · **English:** Use a language tag such as en or zh-CN. · **简体中文:** 请使用 en 或 zh-CN 这样的语言标签。
- `professional.client.intake` · **English:** Intake notes · **简体中文:** 初访记录
- `professional.client.intakeHint` · **English:** What you learned at the start. Up to 5,000 characters. · **简体中文:** 起初了解到的情况。最多 5000 个字符。
- `professional.client.intakeTooLong` · **English:** Intake notes can be up to 5,000 characters. · **简体中文:** 初访记录最多 5000 个字符。
- `professional.client.referral` · **English:** Referral source · **简体中文:** 转介来源
- `professional.client.referralHint` · **English:** Who or what sent them to you. Up to 200 characters. · **简体中文:** 谁或什么把对方介绍给你。最多 200 个字符。
- `professional.client.referralTooLong` · **English:** A referral source can be up to 200 characters. · **简体中文:** 转介来源最多 200 个字符。
- `professional.client.retention` · **English:** Review after (months) · **简体中文:** 复查期限（月）
- `professional.client.retentionHint` · **English:** How many months after the last contact they are listed as due for review, from 1 to 240. Empty means never. The list only shows who is due; nothing is ever deleted for you. · **简体中文:** 最后一次联系之后过多少个月，把对方列入待复查名单，取值 1 到 240。留空表示永不。名单只显示谁到期了，不会替你删除任何内容。
- `professional.client.retentionRange` · **English:** Enter a whole number of months from 1 to 240, or leave it empty. · **简体中文:** 请填写 1 到 240 之间的整数月数，或留空。
- `professional.client.errRequired` · **English:** Client details need “This is a client” to be on. · **简体中文:** 填写客户资料需要打开“这是客户”。
- `professional.client.errPresent` · **English:** Client details were added to this person elsewhere. Reload the page to see them, then turn this off. · **简体中文:** 这个人的客户资料在别处被添加了。请刷新页面查看，再关闭这个开关。
- `professional.client.empty` · **English:** Nothing is recorded yet. Add details with Edit. · **简体中文:** 还没有记录。点“编辑”添加。
- `professional.client.locked` · **English:** Locked (no usable SESHATLAS_FIELD_KEY) · **简体中文:** 已锁定（没有可用的 SESHATLAS_FIELD_KEY）
- `professional.client.retentionValue` · **English:** {months, plural, one {# month after the last contact} other {# months after the last contact}} · **简体中文:** 最后一次联系后 {months} 个月
- `professional.client.offLead` · **English:** Client details are hidden while Professional is off. · **简体中文:** 专业功能关闭时，客户资料不显示。
- `professional.client.offLink` · **English:** Open Settings > Professional · **简体中文:** 打开“设置 > 专业功能”
- `professional.client.removeTitle` · **English:** Remove the client details? · **简体中文:** 删除客户资料？
- `professional.client.removeLead` · **English:** {name} will no longer be a client. Saving removes what is kept for them as a client: · **简体中文:** {name}将不再是客户。保存后，作为客户保存的以下内容会被删除：
- `professional.client.removes` · **English:** {item, select, contact {The contact} language {The preferred language} intake {The intake notes} referral {The referral source} retention {The retention policy} other {}} · **简体中文:** {item, select, contact {联系方式} language {偏好语言} intake {初访记录} referral {转介来源} retention {复查期限} other {}}
- `professional.client.removeWarn` · **English:** This cannot be undone. Nothing else about them changes. · **简体中文:** 此操作无法撤销。对方的其他内容不会改变。
- `professional.client.removeConfirm` · **English:** Remove the details and save · **简体中文:** 删除资料并保存
- `professional.client.removeBack` · **English:** Go back · **简体中文:** 返回

#### Consent flow (`professional.consent.*`)

- `professional.consent.version` · **English:** Consent text version · **简体中文:** 同意文本版本
- `professional.consent.versionHint` · **English:** The text they agreed to. The latest is chosen; pick an earlier one if that is what they were shown. · **简体中文:** 对方同意的文本。默认选最新版；如果对方看到的是更早的版本，请改选那一版。
- `professional.consent.versionOption` · **English:** Version {version}: {title} · **简体中文:** 第 {version} 版：{title}
- `professional.consent.versionOptionLatest` · **English:** Version {version} (latest): {title} · **简体中文:** 第 {version} 版（最新）：{title}
- `professional.consent.read` · **English:** Read this version · **简体中文:** 查看这一版
- `professional.consent.noText` · **English:** No consent text is written yet. Write one first, then record their agreement against it. · **简体中文:** 还没有写同意文本。请先写一份，再据此记录对方的同意。
- `professional.consent.noTextLink` · **English:** Write the consent text · **简体中文:** 撰写同意文本
- `professional.consent.textsFailed` · **English:** The consent texts could not be loaded. · **简体中文:** 无法载入同意文本。
- `professional.consent.textsRetry` · **English:** Try again · **简体中文:** 重试
- `professional.consent.versionRequired` · **English:** Choose the consent text they agreed to. · **简体中文:** 请选择对方同意的同意文本版本。
- `professional.consent.channel` · **English:** How it was given · **简体中文:** 同意的方式
- `professional.consent.channelHint` · **English:** Where they said it. · **简体中文:** 对方是在哪里表态的。
- `professional.consent.channelChoose` · **English:** Choose… · **简体中文:** 请选择…
- `professional.consent.channelRequired` · **English:** Choose how the consent was given. · **简体中文:** 请选择同意是以什么方式给出的。
- `professional.consent.channelName` · **English:** {channel, select, in_person {In person} online {Online} email {By email} paper {On paper} other {Other}} · **简体中文:** {channel, select, in_person {当面} online {线上} email {邮件} paper {纸质} other {其他}}
- `professional.consent.changed` · **English:** The consent text changed since {name} accepted version {from} (now version {to}). Their consent still counts; record it again if they should agree to the new text. · **简体中文:** 自{name}接受第 {from} 版以来，同意文本已更新（现为第 {to} 版）。其同意仍然有效；如果对方应同意新版，请再记录一次。
- `professional.consent.again` · **English:** Record consent again · **简体中文:** 再次记录同意
- `professional.consent.historyText` · **English:** Consent text version {version} · {hash} · **简体中文:** 同意文本第 {version} 版 · {hash}

#### Clients list (`professional.clients.*`)

- `professional.clients.title` · **English:** Clients · **简体中文:** 客户
- `professional.clients.lead` · **English:** The people you read for professionally, and where their consent stands. · **简体中文:** 你为其做专业解读的人，以及他们的同意情况。
- `professional.clients.new` · **English:** New client · **简体中文:** 新建客户
- `professional.clients.results` · **English:** Clients · **简体中文:** 客户
- `professional.clients.count` · **English:** {count, plural, one {# client} other {# clients}} · **简体中文:** {count} 位客户
- `professional.clients.emptyTitle` · **English:** No clients yet · **简体中文:** 还没有客户
- `professional.clients.emptyBody` · **English:** A client is a person you read for professionally. Add one to keep their consent and details together. · **简体中文:** 客户是你为其做专业解读的人。添加后，其同意和资料会放在一起。
- `professional.clients.textChanged` · **English:** Consent text changed · **简体中文:** 同意文本已更新
- `professional.clients.textChangedMeta` · **English:** Accepted version {from}; the latest is version {to}. · **简体中文:** 对方接受的是第 {from} 版；最新是第 {to} 版。
- `professional.clients.offTitle` · **English:** Professional is off · **简体中文:** 专业功能已关闭
- `professional.clients.offBody` · **English:** Turn it on in Settings to keep client details and consent texts. Until then this list stays empty. · **简体中文:** 在设置中打开后，才能保存客户资料和同意文本。在此之前这个列表保持为空。
- `professional.clients.offLink` · **English:** Open Settings > Professional · **简体中文:** 打开“设置 > 专业功能”

#### For a native reader

- 联系方式, 初访记录 (intake notes), 转介来源 (referral source), 复查期限（月） (review after, in months) and 偏好语言: are these the words a practitioner would use? 复查期限 is meant as "when the client is listed for review", not "when the data is deleted"; nothing is deleted by it.
- 同意文本 (consent text) and 第 N 版 (version N) follow `professionalSettings`; the channel names are 当面, 线上, 邮件, 纸质, 其他.
- `professional.client.contactLocked`, `professional.client.contactLockedHelp` and `professional.client.keyRequired` name `SESHATLAS_FIELD_KEY` and `docs/DEPLOY.md` in the UI text, as `professionalSettings.key` does. Same question: is a file name in the interface acceptable?
- `professional.client.keyRequired` says "Nothing was saved" (English) / 没有保存任何内容 because the server refuses the whole request when the key is missing (B1); an earlier draft said "Everything else is saved", which would have been untrue.

### M9 (Professional): reports and client lifecycle (`professionalReport`, W3, 2026-11-19)

The report builder, the print view, the retention banner and the audit and subject access cards of a client's page. Every string is in `en`, `zh-CN` and the generated `zh-TW`. Mechanics only (P2): a report holds the person's own words, and the app adds only fixed headings (摘要, 解读, 跟进计划, 免责声明) and the labels of the session facts.

#### Key terms

- Session (咨询) and report (报告) follow `professionalSettings`; Summary · 摘要 (the session's `client_visible_summary`); Interpretation · 解读; Follow-up plan · 跟进计划; Disclaimer · 免责声明; Template version · 模板版本.
- Format of a session (the `mode` field): 面对面 (in person), 线上 (online), 邮件 (by email), 录制 (recorded). "Prepared by" the practitioner · 出具人.
- Retention: 保留期限 (the period), 待复核的客户 (clients to review), 已到期 (due now), 60 天内到期 (due within 60 days), 复核 (review). "Delete forever" is 永久删除 as in `entities.page.purge`; the trash is 回收站.
- Subject access · 查阅个人资料; "everything about this person" · 关于这个人的全部内容.
- `professionalReport.audit.*` are the fixed sentences of a client's activity list (the app writes them from a code; no reading text is ever shown there). Actors: 你, Seshatlas, 已连接的应用.

#### For a native reader

- 出具人 for "Prepared by" is printed on the report the client reads. Is 出具人 right, or would 制作人 or 咨询师 read better?
- Orientation is written 正位 and 逆位 for every deck; any other orientation (for example a rune's) is shown as the deck's own key, in English, because the frozen report keeps only that key.
- `professionalReport.subject.download.body` says the contact is written "in clear text" (明文) and that other people's names are replaced by pseudonyms (化名). Does 明文 read as plain as the English?
- `professionalReport.retention.lead` says Seshatlas "never deletes anything by itself" (绝不会自己删除任何内容). It is a promise the code keeps (D11); is the tone calm enough for a banner?
- `professionalReport.builder.followups.hint` reads "会按时间从早到晚打印 {count} 条有文字的跟进记录": the English has singular and plural forms, the Chinese does not.

### M9 (Professional): sessions in the reading screens (`professionalSession`, W1b, 2026-11-19)


#### Badge and the choice in the reading form

- `professionalSession.badge` · **English:** Session · **简体中文:** 咨询
- `professionalSession.kind.label` · **English:** Kind of entry · **简体中文:** 记录类型
- `professionalSession.kind.reading` · **English:** Reading · **简体中文:** 占卜
- `professionalSession.kind.session` · **English:** Session · **简体中文:** 咨询
- `professionalSession.kind.hint` · **English:** A session is a reading you did for a client. It also records the length, the fee and a summary your client may read in a report. Reports are made later, from the saved session; nothing is sent anywhere. · **简体中文:** 咨询是你为客户做的一次占卜。它还会记录时长、费用，以及客户可以在报告里读到的摘要。报告以后再从保存好的咨询生成；不会向任何地方发送内容。

#### Session fields (new and edit reading form)

- `professionalSession.fields.legend` · **English:** Session details · **简体中文:** 咨询详情
- `professionalSession.client.label` · **English:** Client · **简体中文:** 客户
- `professionalSession.client.find` · **English:** Find a client · **简体中文:** 查找客户
- `professionalSession.client.findHint` · **English:** Only people marked as clients are listed. · **简体中文:** 只列出已标为客户的人。
- `professionalSession.client.change` · **English:** Change client · **简体中文:** 更换客户
- `professionalSession.client.none` · **English:** You have not added a client yet. A session is always for a client. · **简体中文:** 你还没有添加客户。咨询总是为某位客户而做。
- `professionalSession.client.add` · **English:** Add a client · **简体中文:** 添加客户
- `professionalSession.client.addNote` · **English:** What you have entered here is kept on this device while you do. · **简体中文:** 你在这里已填的内容会留在本设备上。
- `professionalSession.client.required` · **English:** Choose the client this session is for. · **简体中文:** 请选择这次咨询的客户。
- `professionalSession.client.notClient` · **English:** This person is not marked as a client. Choose a client, or mark them as a client on their own page first. · **简体中文:** 这个人没有被标为客户。请选择一位客户，或先在他的页面上把他标为客户。
- `professionalSession.duration.label` · **English:** Length in minutes · **简体中文:** 时长（分钟）
- `professionalSession.duration.hint` · **English:** Optional. Whole minutes, from 1 to 1440. · **简体中文:** 可选。整数分钟，1 到 1440。
- `professionalSession.duration.error` · **English:** Enter whole minutes from 1 to 1440, or leave it empty. · **简体中文:** 请输入 1 到 1440 的整数分钟，或留空。
- `professionalSession.mode.label` · **English:** How it was held · **简体中文:** 进行方式
- `professionalSession.mode` · **English:** {mode, select, in_person {In person} online {Online} email {By email} recorded {Recorded} other {{mode}}} · **简体中文:** {mode, select, in_person {当面} online {线上} email {电子邮件} recorded {录制} other {{mode}}}
- `professionalSession.fee.label` · **English:** Fee · **简体中文:** 费用
- `professionalSession.fee.hint` · **English:** Optional. You see it here; a report shows it only if you include it. · **简体中文:** 可选。你在这里能看到费用；报告只有在你选择包含时才会显示。
- `professionalSession.fee.error` · **English:** Enter an amount of 0 or more with at most two decimals, or leave it empty. · **简体中文:** 请输入不小于 0、最多两位小数的金额，或留空。
- `professionalSession.currency.label` · **English:** Currency · **简体中文:** 币种
- `professionalSession.currency.hint` · **English:** Three letters, such as EUR or MYR. · **简体中文:** 三个字母，例如 EUR 或 MYR。
- `professionalSession.currency.error` · **English:** Use a three-letter currency code, such as EUR. · **简体中文:** 请使用三个字母的币种代码，例如 EUR。
- `professionalSession.booking.label` · **English:** Booking reference or link · **简体中文:** 预约编号或链接
- `professionalSession.booking.hint` · **English:** Optional. Free text or a web link, for example to your booking tool. Seshatlas only keeps it. · **简体中文:** 可选。可以是文字，也可以是网页链接，例如你的预约工具。Seshatlas 只负责保存。
- `professionalSession.summary.label` · **English:** Summary for the client · **简体中文:** 给客户的摘要
- `professionalSession.summary.hint` · **English:** Optional. Your own words, as you want your client to read them. A report for this client prints this text as written; Seshatlas never writes or changes it. · **简体中文:** 可选。用你自己的话，按你希望客户读到的方式来写。这位客户的报告会按原样打印这段文字；Seshatlas 不会撰写或修改它。

#### Session card (reading page)

- `professionalSession.card.title` · **English:** Session · **简体中文:** 咨询
- `professionalSession.card.duration` · **English:** Length · **简体中文:** 时长
- `professionalSession.card.minutes` · **English:** {count, plural, one {# minute} other {# minutes}} · **简体中文:** {count, plural, other {# 分钟}}
- `professionalSession.card.mode` · **English:** Held · **简体中文:** 进行方式
- `professionalSession.card.fee` · **English:** Fee · **简体中文:** 费用
- `professionalSession.card.feeNote` · **English:** Only you see this. A report includes it only if you choose to. · **简体中文:** 只有你能看到。报告只有在你选择时才会包含它。
- `professionalSession.card.booking` · **English:** Booking reference · **简体中文:** 预约编号
- `professionalSession.card.summary` · **English:** Shared with the client in reports · **简体中文:** 报告中会与客户分享
- `professionalSession.card.summaryEmpty` · **English:** No summary written yet. · **简体中文:** 还没有写摘要。
- `professionalSession.card.report` · **English:** Create a report · **简体中文:** 生成报告
#### Existing strings whose text changed (the calendar feed now lists sessions)

- `settings.ics.lead` · **English:** Subscribe from a calendar app to see when your predictions are due for a check-in. Your sessions with clients appear too, each only as “Seshatlas session” with a link back: never a name, a question, a fee or a summary. · **简体中文:** 在日历应用中订阅，即可看到各项预测何时需要回顾。你与客户的咨询也会出现在里面，每条只显示为“Seshatlas session”并带有返回链接：不含姓名、问题、费用或摘要。
- `help.app.ics-feed.short` · **English:** … It lists a 30-minute event for each prediction that is waiting for its check-in, and an event for each session with a client. · **简体中文:** …每条等待回顾的预测，在里面都是一个 30 分钟的日程；与客户的每次咨询也是一个日程。
- `help.app.ics-feed.body` · **English:** Each check-in event is titled “Seshatlas check-in” and links to the reading; the prediction’s own text is not in the feed. Each session event is titled “Seshatlas session” and links to the session; it lasts as long as the session you recorded (30 minutes when none), and holds no name, question, fee or summary. … · **简体中文:** 每个回顾日程的标题都是“Seshatlas check-in”，并带有指向那次占卜的链接；预测的文字本身不在订阅内容里。每个咨询日程的标题是“Seshatlas session”，带有指向那次咨询的链接，时长与你记录的一致（没记录时为 30 分钟），里面没有姓名、问题、费用或摘要。…

#### Key terms

- Session · **简体中文:** 咨询 (as `professionalSettings` and `professionalReport` already write it). Client · 客户. Report · 报告 (the link "Create a report" is 生成报告).
- How it was held · 进行方式; in person 当面, online 线上, by email 电子邮件, recorded 录制.
- Booking reference · 预约编号; "Shared with the client in reports" · 报告中会与客户分享.

#### For a native reader

- `browse.kind` (the Filter panel, existing) writes a session as 连场占卜, while every M9 string writes 咨询. Should the filter word follow 咨询? (Not changed: `browse.ts` is not W1b's.)
- Is 进行方式 the natural label for "how it was held" (in person, online, by email, recorded), or would 形式 read better?
- The feed text keeps the title “Seshatlas session” in English on purpose: it is the literal event title the server writes and a calendar app shows.
- zh-TW is machine converted: 生成報告 would be 產生報告 in Taiwan usage, 諮詢 is right as converted. A term pair in `zh-TW/overrides.ts` (not W1b's file) would fix the first.

### MU (Multi-user): MU.1b: zh-CN wording for review (username login, session user, account error codes) (slice MU.1b, 2026-11-19)


Written 2026-11-19 by the MU.1b writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/shell.ts` and `common.ts` (the eager catalogs; no new area), generated `zh-TW/shell.ts` and `zh-TW/common.ts`. The orchestrator merges this file into `docs/WORDING-REVIEW.md` as the subsection "MU (multi-user): login, profile and account errors (MU.1b)". Mechanics only (P2). Terms follow what the catalogs already use: 口令 for passphrase, 账户 for account, 运行这台服务器的人 for the person who runs the server (the MCP lock text says 运维人员; this is the plainer form for a member who has never heard of an operator).

#### Login (shown only when two or more accounts can log in)

- `login.username` · **English:** Username · **简体中文:** 用户名
- `login.leadUsername` · **English:** Enter your username and passphrase to open your diary. · **简体中文:** 输入用户名和口令，打开你的日记。
- `login.failedUsername` · **English:** That username or passphrase did not work. · **简体中文:** 用户名或口令不正确。 (Deviation from the brief, which said to reuse `login.failed`: with a username field "That passphrase did not work." would tell the person the username was right. One text for both, never which. The one-person screen keeps `login.failed`.)

#### Profile (read only, only when the server sent a username)

- `settings.profile.username` · **English:** Username · **简体中文:** 用户名
- `settings.profile.usernameNote` · **English:** You sign in with this username. Ask the person who runs this server to change it. · **简体中文:** 你用这个用户名登录。如需更改，请联系运行这台服务器的人。

#### Error texts (`error.<CODE>`)

- `ADMIN_ONLY` · **English:** Only an administrator can do this. · **简体中文:** 只有管理员可以这样做。
- `LAST_ADMIN` · **English:** There must always be one active administrator. Make someone else an administrator first. · **简体中文:** 必须始终保留一位在用的管理员。请先让另一个人成为管理员。
- `USERNAME_INVALID` · **English:** A username has 3 to 32 characters: a to z, 0 to 9, dot, dash and underscore. · **简体中文:** 用户名为 3 到 32 个字符，可以用 a 到 z、0 到 9、点、短横线和下划线。
- `USERNAME_TAKEN` · **English:** Another account already uses this username. Choose a different one. · **简体中文:** 已有另一个账户使用这个用户名，请换一个。
- `INVITE_INVALID` · **English:** This invitation link is not valid. It may have been used, may have expired, or may have been withdrawn. Ask for a new one. · **简体中文:** 这个邀请链接无效。它可能已被使用、已过期，或已被撤回。请再要一个新的。 (One text for every failure; it never says which.)
- `MAX_USERS_REACHED` · **English:** This server already has as many people as it is set up for. The person who runs it can raise the limit. · **简体中文:** 这台服务器上的人数已达到设置的上限。运行服务器的人可以提高这个上限。
- `STEP_UP_REQUIRED` · **English:** Enter your passphrase again to confirm this change. · **简体中文:** 请再输入一次你的口令，以确认这项更改。
- `APP_FOREIGN_USER` · **English:** This app was added by another account on this server. Add the app again from your own account. · **简体中文:** 这个应用是由这台服务器上的另一个账户添加的。请在你自己的账户里重新添加。
- `QUOTA_EXCEEDED` · **English:** Your attachment storage is full. Delete some attachments, or ask the person who runs this server for more room. · **简体中文:** 你的附件存储空间已满。请删除一些附件，或请运行这台服务器的人提供更多空间。
- `DISK_LOW` · **English:** The server is almost out of disk space, so it is not taking uploads for now. The person who runs it needs to free some space. · **简体中文:** 服务器的磁盘空间快满了，暂时不接受上传。运行服务器的人需要先腾出一些空间。

Codes that fell to the generic "That did not work" before and now have a text:

- `NOT_IMPLEMENTED` · **English:** This is not available yet. · **简体中文:** 这项功能暂时还不可用。
- `NOT_A_CLIENT` · **English:** This is only for people marked as clients. · **简体中文:** 这项操作仅限已标为客户的人。
- `METHOD_NOT_ALLOWED` · **English:** This is not allowed here. Reload the page and try again. · **简体中文:** 这里不允许这样操作。请重新加载页面后再试。
- `BAD_REQUEST` · **English:** The server could not read that request. Reload the page and try again. · **简体中文:** 服务器无法读懂这个请求。请重新加载页面后再试。
- `SETUP_REQUIRED` · **English:** Seshatlas is not set up yet. Reload the page to set it up. · **简体中文:** Seshatlas 还没有设置。请重新加载页面来完成设置。

#### zh-TW (machine converted from zh-CN, not reviewed by a native reader)

Things to look at: the converter writes 賬戶 where Taiwan writes 帳戶 (the same as in the existing `rectify.run.fail.busyConcurrent`), 下劃線 where Taiwan writes 底線 (`error.USERNAME_INVALID`), 這臺伺服器 (accepted, 這台 is the usual spelling), 使用者名稱 for the username (the usual Taiwan form) and 開啟你的日記 for 打开你的日记. No override was added, to keep the converter table unchanged.

### MU (Multi-user): MU.2: zh-CN wording for review (People, invitations, reset links) (slice MU.2, 2026-11-19)


Written 2026-11-19 by the MU.2 writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/people.ts` (the lazy area `people`), generated `zh-TW/people.ts`. The orchestrator merges this file into `docs/WORDING-REVIEW.md` as the subsection "MU (multi-user): People, invitations and reset links (MU.2)". Mechanics only (P2). Terms follow MU.1b: 口令 for passphrase, 账户 for account, 运行这台服务器的人 for the person who runs the server, 管理员 for administrator; 成员 for member. The sentence `people.honest` is the owner's own wording of the limit (the operator can read the files; a reset lets an administrator take over an account) in the brief; it appears in the invitation dialog, in the reset confirmation, on the People screen and on the invitation page.

Two texts the owner may want to look at first: `people.invalid.title` is the only thing a bad link ever says (one sentence for unknown, used, expired and withdrawn alike), and `people.reset.body` is the confirmation an administrator reads before a reset link exists.

#### The honest sentence

- `people.honest` · **English:** The person who runs this server can technically read the files. In the app, nobody but you can read your journal. Resetting a passphrase lets an administrator take over an account; the member is told and every session and connected app is signed out. · **简体中文:** 运行这台服务器的人在技术上可以读取文件。在应用里，除了你自己，没有人能读你的日记。重置口令会让管理员能接管一个账户；成员会收到通知，所有设备上的登录和已连接的应用都会被登出。

#### Settings entry

- `people.settings.title` · **English:** People · **简体中文:** 成员
- `people.settings.lead` · **English:** Invite someone, switch an account off, or hand over a link to set a new passphrase. You see who has an account and how much space it uses, never what anyone writes. · **简体中文:** 邀请别人加入、停用某个账户，或交出一个用来设置新口令的链接。你能看到谁有账户、占用多少空间，永远看不到任何人写了什么。
- `people.settings.open` · **English:** Open People · **简体中文:** 打开成员页面

#### The People screen

- `people.title` · **English:** People · **简体中文:** 成员
- `people.lead` · **English:** The accounts on this server. Every journal is private to its owner, administrators included. · **简体中文:** 这台服务器上的账户。每个人的日记都只属于自己，管理员也不例外。
- `people.loadFailed` · **English:** The list of people could not be loaded. · **简体中文:** 无法载入成员列表。
- `people.limit` · **English:** Accounts and open invitations: {count} of {max}. · **简体中文:** 账户与未使用的邀请：{max} 个名额中已用 {count} 个。
- `people.full` · **English:** There is no room for another person: accounts and open invitations together are at the limit of {max}. The person who runs the server sets it (SESHATLAS_MAX_USERS). · **简体中文:** 已经没有名额了：账户与未使用的邀请加起来已达上限 {max}。上限由运行服务器的人设置（SESHATLAS_MAX_USERS）。
- `people.you` · **English:** You · **简体中文:** 你
- `people.role.admin` · **English:** Administrator · **简体中文:** 管理员
- `people.role.member` · **English:** Member · **简体中文:** 成员
- `people.status.active` · **English:** Active · **简体中文:** 正常
- `people.status.disabled` · **English:** Disabled · **简体中文:** 已停用
- `people.row.lastLogin` · **English:** Last signed in · **简体中文:** 上次登录
- `people.row.never` · **English:** Never · **简体中文:** 从未
- `people.row.sessions` · **English:** Signed in on · **简体中文:** 登录于
- `people.row.devices` · **English:** {count, plural, one {# device} other {# devices}} · **简体中文:** {count, plural, other {# 台设备}}
- `people.row.attachments` · **English:** Attachments · **简体中文:** 附件
- `people.row.quota` · **English:** Space limit · **简体中文:** 空间上限
- `people.row.noLimit` · **English:** No limit · **简体中文:** 不限
- `people.row.username` · **English:** Username · **简体中文:** 用户名
- `people.act.disable` · **English:** Disable · **简体中文:** 停用
- `people.act.enable` · **English:** Enable · **简体中文:** 启用
- `people.act.role` · **English:** Change role · **简体中文:** 更改角色
- `people.act.reset` · **English:** Reset link · **简体中文:** 重置链接
- `people.act.remove` · **English:** Remove · **简体中文:** 移除
- `people.act.named` · **English:** {action}: {name} · **简体中文:** {action}：{name}

#### Invitations

- `people.invite.open` · **English:** Invite someone · **简体中文:** 邀请别人
- `people.invite.title` · **English:** Invite someone · **简体中文:** 邀请别人
- `people.invite.lead` · **English:** You get a link that works once and for 72 hours. Send it to the person yourself; they choose their own username and passphrase. · **简体中文:** 你会得到一个只能使用一次、72 小时内有效的链接。请你自己把它发给对方；用户名和口令由对方自己选。
- `people.invite.role` · **English:** Role · **简体中文:** 角色
- `people.invite.member` · **English:** Member · **简体中文:** 成员
- `people.invite.admin` · **English:** Administrator · **简体中文:** 管理员
- `people.invite.roleHintMember` · **English:** A member has a private journal of their own and nothing else. · **简体中文:** 成员只有一本属于自己的私人日记，没有别的权限。
- `people.invite.roleHintAdmin` · **English:** An administrator can invite and disable people and change this server’s settings. They still cannot read anyone’s journal in the app. · **简体中文:** 管理员可以邀请和停用别人，也可以更改这台服务器的设置。但在应用里仍然不能读任何人的日记。
- `people.invite.passphrase` · **English:** Your passphrase · **简体中文:** 你的口令
- `people.invite.passphraseHint` · **English:** Needed to invite an administrator. · **简体中文:** 邀请管理员时需要再输入一次。
- `people.invite.create` · **English:** Create the link · **简体中文:** 生成链接
- `people.invite.linkLabel` · **English:** Invitation link · **简体中文:** 邀请链接
- `people.invite.expires` · **English:** Works once, until {when}. · **简体中文:** 只能使用一次，有效期至 {when}。
- `people.invite.shownOnce` · **English:** This link is shown only now. Copy it and send it to the person; it cannot be shown again. Until it is used you can withdraw it from the list of open invitations. · **简体中文:** 这个链接只在此刻显示。请复制并发给对方，之后无法再次显示。链接被使用之前，你可以在“未使用的邀请”里把它撤回。
- `people.invite.tooMany` · **English:** Ten invitations are already open. Withdraw one first. · **简体中文:** 已经有十个邀请尚未使用。请先撤回一个。
- `people.invites.title` · **English:** Open invitations · **简体中文:** 未使用的邀请
- `people.invites.empty` · **English:** No invitation is open. · **简体中文:** 没有未使用的邀请。
- `people.invites.line` · **English:** {role} · expires {when} · **简体中文:** {role} · {when} 到期
- `people.invites.revoke` · **English:** Withdraw · **简体中文:** 撤回
- `people.invites.revokeNamed` · **English:** Withdraw the invitation for a {role} that expires {when} · **简体中文:** 撤回给{role}的邀请（{when} 到期）

#### Confirmations (each says exactly what happens)

- `people.disable.title` · **English:** Disable {name}? · **简体中文:** 停用 {name}？
- `people.disable.body` · **English:** {name} is signed out on every device right now, and their connected apps stop working. Their journal and files stay exactly as they are. Nobody can sign in to this account until you enable it again. · **简体中文:** {name} 会立刻在所有设备上被登出，已连接的应用也会停止工作。日记和文件保持原样。在你重新启用之前，没有人能登录这个账户。
- `people.disable.confirm` · **English:** Disable the account · **简体中文:** 停用账户
- `people.enable.title` · **English:** Enable {name}? · **简体中文:** 启用 {name}？
- `people.enable.body` · **English:** {name} can sign in again with their own passphrase. Devices that were signed out stay signed out, and apps that were connected must be connected again. · **简体中文:** {name} 可以用自己的口令重新登录。之前被登出的设备仍然是登出状态，已连接的应用需要重新连接。
- `people.enable.confirm` · **English:** Enable the account · **简体中文:** 启用账户
- `people.role.title` · **English:** Change the role of {name}? · **简体中文:** 更改 {name} 的角色？
- `people.role.toAdmin` · **English:** {name} becomes an administrator: they can invite and disable people and change this server’s settings. They still cannot read anyone’s journal in the app. · **简体中文:** {name} 会成为管理员：可以邀请和停用别人，也可以更改这台服务器的设置。但在应用里仍然不能读任何人的日记。
- `people.role.toMember` · **English:** {name} becomes a member: they lose the People screen and this server’s settings. Their journal is untouched. · **简体中文:** {name} 会成为成员：不再能使用成员页面和服务器设置。日记不受影响。
- `people.role.passphrase` · **English:** Your passphrase · **简体中文:** 你的口令
- `people.role.passphraseHint` · **English:** Enter it again to confirm the change. · **简体中文:** 请再输入一次口令来确认更改。
- `people.role.confirm` · **English:** Change the role · **简体中文:** 更改角色
- `people.reset.title` · **English:** Make a reset link for {name}? · **简体中文:** 给 {name} 生成重置链接？
- `people.reset.body` · **English:** You get a link that works once, for 24 hours. Whoever opens it can set a new passphrase for this account, and that includes you. When it is used, {name} is signed out on every device, their connected apps stop working, and they see a notice and a line in their own audit. · **简体中文:** 你会得到一个只能使用一次、24 小时内有效的链接。谁打开它，谁就能为这个账户设置新口令，包括你自己。链接被使用后，{name} 会在所有设备上被登出，已连接的应用停止工作，并在自己的记录里看到一条通知。
- `people.reset.confirm` · **English:** Create the link · **简体中文:** 生成链接
- `people.reset.linkTitle` · **English:** Reset link for {name} · **简体中文:** {name} 的重置链接
- `people.reset.linkLabel` · **English:** Reset link · **简体中文:** 重置链接
- `people.reset.shownOnce` · **English:** This link is shown only now. Copy it and give it to {name}; it cannot be shown again. A newer link replaces this one. · **简体中文:** 这个链接只在此刻显示。请复制并交给 {name}，之后无法再次显示。新生成的链接会让这一个失效。
- `people.reset.expires` · **English:** Works once, until {when}. · **简体中文:** 只能使用一次，有效期至 {when}。
- `people.remove.title` · **English:** Remove {name} for good? · **简体中文:** 永久移除 {name}？
- `people.remove.body` · **English:** This deletes the account and everything in it: readings, people, attachments and settings. It cannot be undone. Backups keep a copy until they rotate out. · **简体中文:** 这会删除账户以及其中的一切：占卜记录、人物、附件和设置，无法恢复。备份会保留一份副本，直到它被轮换掉。
- `people.remove.type` · **English:** Type the username {username} to confirm · **简体中文:** 输入用户名 {username} 来确认
- `people.remove.passphrase` · **English:** Your passphrase · **简体中文:** 你的口令
- `people.remove.confirm` · **English:** Remove for good · **简体中文:** 永久移除

#### The pages a link opens

- `people.invalid.title` · **English:** This link is not valid · **简体中文:** 这个链接无效
- `people.invalid.back` · **English:** Continue · **简体中文:** 继续
- `people.accept.title` · **English:** You are invited to Seshatlas · **简体中文:** 你受邀加入 Seshatlas
- `people.accept.lead` · **English:** Choose a username, say what to call you and set a passphrase. Your journal will be yours alone. · **简体中文:** 选一个用户名，告诉我们怎么称呼你，再设置口令。你的日记只属于你自己。
- `people.accept.username` · **English:** Username · **简体中文:** 用户名
- `people.accept.name` · **English:** Your name · **简体中文:** 你的名字
- `people.accept.nameHint` · **English:** What the app calls you. · **简体中文:** 应用对你的称呼。
- `people.accept.submit` · **English:** Join · **简体中文:** 加入
- `people.accept.signedIn` · **English:** This browser is signed in as someone else. Joining signs that account out here. · **简体中文:** 这个浏览器已登录了另一个账户。加入后，该账户会在这里被登出。
- `people.reset.accept.title` · **English:** Set a new passphrase · **简体中文:** 设置新口令
- `people.reset.accept.lead` · **English:** An administrator of this server gave you this link. Setting a new passphrase signs this account out on every other device and disconnects its apps. · **简体中文:** 这台服务器的管理员给了你这个链接。设置新口令后，这个账户会在其他所有设备上被登出，已连接的应用也会断开。
- `people.reset.accept.submit` · **English:** Save the passphrase · **简体中文:** 保存口令

#### The notice after a reset

- `people.notice.title` · **English:** An administrator reset your passphrase · **简体中文:** 管理员重置了你的口令
- `people.notice.body` · **English:** Your passphrase was reset with a link from an administrator on {when}. Every device and connected app that was signed in was signed out. If you did not expect this, change your passphrase in Settings and tell the person who runs this server. · **简体中文:** 你的口令在 {when} 被管理员用链接重置。之前登录的所有设备和已连接的应用都已被登出。如果你没有预料到这件事，请在设置里再次更改口令，并告诉运行这台服务器的人。
- `people.notice.dismiss` · **English:** Dismiss · **简体中文:** 关闭通知

#### zh-TW (machine converted from zh-CN, not reviewed by a native reader)

The converter writes 賬戶 where Taiwan writes 帳戶 and 這臺 where 這台 is usual (the same two spots as the MU.1b note); it writes 使用者名稱 for 用户名, the usual Taiwan form. No override was added, to keep the converter table unchanged.

### MU (Multi-user): MU.3: zh-CN wording for review (a page for administrators, opened by a member) (slice MU.3, 2026-11-19)


Written 2026-11-19 by the MU.3 writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/settings.ts` (the eager catalog; no new area), generated `zh-TW/settings.ts`. The orchestrator merges this file into `docs/WORDING-REVIEW.md` next to the MU.1b subsection. Mechanics only (P2). Terms follow MU.1b: 管理员 for administrator, 运行这台服务器的人 is shortened here to 运行此服务器的人 (the sentence is already addressed to the member).

Shown by `ErrorState` when a request answers `ADMIN_ONLY` (a member who opens a page of the administrator directly), as a quiet empty state with a lock icon, not as a red error, with no error code and no Retry button.

- `settings.adminOnly.title` · **English:** Only an administrator can do this · **简体中文:** 只有管理员可以这样做
- `settings.adminOnly.body` · **English:** This is for the person who runs this server. Your own diary and settings are not affected. · **简体中文:** 这是给运行此服务器的人用的。你自己的日记和设置不受影响。

zh-TW is generated: 只有管理員可以這樣做 / 這是給執行此伺服器的人用的。你自己的日記和設定不受影響。 (the converter writes 執行 for 运行; the owner may prefer 運行.)

What a member does not see, and so has no text for: the Backups and "Nightly backup and mirror" sections, the Plain-file mirror section, their entries in the Settings index, and the "Import a pack" section of the Packs page. Nothing says they are missing; the server refuses them with `ADMIN_ONLY` in any case.

### MU (Multi-user): MU.4: zh-CN wording for review (the account on the consent screen, the two levels of the MCP switch) (slice MU.4, 2026-11-19)


Written 2026-11-19 by the MU.4 writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/mcp.ts` (the existing `mcp` area, additive keys only), generated `zh-TW/mcp.ts`. The orchestrator merges this file into `docs/WORDING-REVIEW.md` as the subsection "MU (multi-user): connected apps and the MCP switch (MU.4)". Mechanics only (P2). Terms follow what the `mcp` area already uses: 应用 for app, 令牌 for token, 账号 for account in this area (MU.1b's `common.ts` says 账户 in its error texts: the two spellings now sit in different catalogs; pick one in review), 管理员 for administrator, 同意页 for the consent screen.

#### The account on the consent screen and the permission dialog

- `mcp.account.label` · **English:** Account · **简体中文:** 账号 (the accessible name of the group)
- `mcp.account.signedIn` · **English:** Signed in as {name} ({username}) · **简体中文:** 当前登录：{name}（{username}）
- `mcp.account.signedInName` · **English:** Signed in as {name} · **简体中文:** 当前登录：{name} (shown when the server sent no username)
- `mcp.account.switch` · **English:** Not you? Switch account · **简体中文:** 不是你？切换账号 (ends this session; the login comes back to the same request)

#### An app another account set up (error `APP_FOREIGN_USER`)

- `mcp.consent.foreign.title` · **English:** This app was set up by another account · **简体中文:** 这个应用是由另一个账号添加的
- `mcp.consent.foreign.body` · **English:** An app belongs to the account that first approved it, and only that account can authorise it again. Nothing was shared and nothing about the app changed. To use it with this account, add the app again from this account: start the connection again from the app while you are signed in here. If this is not the account you meant, use “Not you? Switch account” above. · **简体中文:** 应用属于第一个批准它的账号，只有那个账号能再次授权它。没有分享任何内容，应用也没有任何变化。想在这个账号下使用它，请从这个账号重新添加：在这里登录的状态下，从应用那边重新发起连接。如果这不是你要用的账号，请点上面的“不是你？切换账号”。
- `mcp.consent.closed.account` · **English:** A request belongs to the account that opened it. If you expected to answer it here, check the account named above. · **简体中文:** 请求属于打开它的那个账号。如果你本想在这里回应它，请看上面写的账号对不对。 (An extra line under "This request has ended": an unknown request and one held by another account look the same on purpose.)
- `mcp.consent.off.own` · **English:** MCP is switched off for your account. This server allows MCP, but your own switch is off, so this request cannot be answered. Nothing was shared. To connect the app, switch MCP on for your account under Connected apps, then start again from the app. · **简体中文:** 你的账号已关闭 MCP。这台服务器允许 MCP，但你自己的开关是关的，所以这个请求无法回应。没有分享任何内容。要连接这个应用，请先在“已连接的应用”里为你的账号打开 MCP，再从应用那边重新开始。

#### The switch: the instance level (an administrator's)

- `mcp.switch.instance.label` · **English:** Allow apps on this server · **简体中文:** 允许这台服务器上的应用连接
- `mcp.switch.instance.hint` · **English:** Off by default. When it is off, nothing outside this server can connect for anyone here: the MCP address and the sign-in addresses answer as if they did not exist. Turning it on connects nothing by itself: each person also switches MCP on for their own account and approves every app themselves. · **简体中文:** 默认关闭。关闭时，这台服务器之外的任何程序对这里的所有人都连不上：MCP 地址和登录地址的反应就像它们根本不存在。打开它本身不会连接任何东西：每个人还要为自己的账号打开 MCP，并亲自批准每个应用。
- `mcp.switch.instance.offHint` · **English:** While this is off, no account on this server can connect an app. Each person’s own switch is kept for when you turn it on. · **简体中文:** 这个开关关闭时，这台服务器上的任何账号都不能连接应用。每个人自己的开关会保留，等你打开后再生效。
- `mcp.switch.instance.confirm.title` · **English:** Allow apps on this server? · **简体中文:** 允许这台服务器上的应用连接？
- `mcp.switch.instance.confirm.reach` · **English:** Turning it on opens two doors on this server for every account: the MCP address, where a connected app asks for things, and the sign-in addresses, where a new app can ask to be connected. · **简体中文:** 打开后，这台服务器会为每个账号开放两扇门：MCP 地址（已连接的应用在这里请求内容）和登录地址（新应用在这里请求连接）。
- `mcp.switch.instance.confirm.safe` · **English:** Nothing is shared by turning it on. An account is not connected until its owner switches MCP on for it, and an app reads nothing until that person approves it on a consent screen. Nobody, you included, can approve an app for someone else. · **简体中文:** 打开本身不会分享任何东西。账号的主人为自己打开 MCP 之前，该账号不会被连接；应用在对应的人于同意页批准之前，什么也读不到。包括你在内，没有人能替别人批准应用。
- `mcp.switch.instance.confirm.anyone` · **English:** While it is on, anyone who can reach this server may register an app and ask to connect; each request waits for the account holder who opens it. You can switch this off again at any time, which turns MCP off for everyone here at once. · **简体中文:** 打开期间，任何能访问这台服务器的人都可以注册应用并请求连接；每个请求都等着打开它的账号主人来决定。你随时可以再关闭它，这会让这里所有人的 MCP 立即一起关闭。
- `mcp.switch.instance.on.done` · **English:** MCP is allowed on this server. Each person still switches it on for their own account. · **简体中文:** 这台服务器已允许 MCP。每个人仍需为自己的账号打开它。
- `mcp.switch.instance.off.done` · **English:** MCP is off for the whole server. Everyone’s apps and tokens are kept, but nothing can use them until you allow it again. · **简体中文:** 整台服务器的 MCP 已关闭。大家的应用和令牌都保留着，但在你重新允许之前谁也用不了。

#### The switch: the personal level (everyone's own)

- `mcp.switch.own.label` · **English:** Let apps connect to my account · **简体中文:** 允许应用连接我的账号
- `mcp.switch.own.hint` · **English:** Off by default, and yours alone: nobody else on this server can switch it for you. While it is off, your apps and tokens are kept but cannot be used, even if the server allows MCP, and turning it on again brings them back as they were. · **简体中文:** 默认关闭，而且只属于你：这台服务器上没有别人能替你打开。关闭时，即使服务器允许 MCP，你的应用和令牌也只是保留着、无法使用；重新打开后，它们恢复原样。
- `mcp.switch.own.instanceOff` · **English:** The administrator has not allowed MCP on this server, so nothing can connect yet. Your choice is kept for when they do. · **简体中文:** 管理员还没有允许这台服务器使用 MCP，所以暂时什么也连不上。你的选择会保留，等他们允许后生效。
- `mcp.switch.own.confirm.title` · **English:** Let apps connect to your account? · **简体中文:** 允许应用连接你的账号？
- `mcp.switch.own.confirm.reach` · **English:** Turning it on lets an app that you approve reach your journal through this server’s MCP address. Other accounts are not affected: each account has its own switch and its own apps. · **简体中文:** 打开后，你批准的应用可以通过这台服务器的 MCP 地址读取你的日记。其他账号不受影响：每个账号有自己的开关和自己的应用。
- `mcp.switch.own.confirm.waiting` · **English:** MCP is not allowed on this server at the moment, so nothing can connect until the administrator allows it. Your choice is kept. · **简体中文:** 这台服务器目前不允许使用 MCP，所以在管理员允许之前什么也连不上。你的选择会保留。
- `mcp.switch.own.on.done` · **English:** MCP is on for your account. Apps can ask to connect; none can read anything until you approve it. · **简体中文:** 你的账号已打开 MCP。应用可以请求连接；在你批准之前，没有哪个能读到任何内容。
- `mcp.switch.own.off.done` · **English:** MCP is off for your account. Your apps and tokens are kept, but nothing can use them until you switch it on again. · **简体中文:** 你的账号已关闭 MCP。你的应用和令牌都保留着，但在你重新打开之前谁也用不了。

#### Why the Connected apps screen says MCP is off

- `mcp.apps.status.offOwn` · **English:** MCP is switched off for your account, so none of your apps can connect. They are kept below, and nothing can use them until you switch it on again. · **简体中文:** 你的账号已关闭 MCP，所以你的应用都连不上。它们保留在下面，在你重新打开之前谁也用不了。
- `mcp.apps.status.offInstance` · **English:** The administrator has not switched MCP on for this server, so no app can connect for anyone. Your apps and tokens are kept below. · **简体中文:** 管理员还没有为这台服务器打开 MCP，所以所有人的应用都连不上。你的应用和令牌保留在下面。

Unchanged and still shown: on a one-person instance, an older server and under the operator's lock, the single switch ("Let apps connect", 允许应用连接) and the operator-lock texts of the previous round.

#### zh-TW (machine converted from zh-CN, not reviewed by a native reader)

No override was added. Things to look at: the converter writes 賬號 for 账号 where Taiwan writes 帳號 (the same as MU.1b's 賬戶), 連線 for 连接 (the area already did), 登入 for 登录, 新增 for 添加, and 目前登入 for 当前登录. The long sentences were converted word by word.

### ET (Entity transfer): ET.3: zh-CN wording for review (export and import dialogs) (slice ET.3, 2026-11-24)

Written by the ET.3 web writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/entities.ts` (the existing `entities` area, additive keys `entities.transfer.*`, plus `entities.left.downloadTransfer`; `entities.left.exportLink` changed), generated `zh-TW/entities.ts`. Mechanics only (P2). Terms follow the `entities` area: 条目 for entry, 化名 for pseudonym, 客户 for client, 回收站 for the trash, 问卜者 and 占卜者 for querent and reader, 查阅个人资料 for subject access (the Professional area's word). New terms: 实例 for instance, 占位条目 for a placeholder (a stand-in entry; the purge dialog's 占位代码 is a code, not an entry), 转移文件 for the transfer file, 合并 for merge, 必须处理 for the blocking severity, 提醒 for warning, 说明 for note.

#### The entry page: the two downloads

- `entities.left.downloadTransfer` · **English:** For another instance: {readings, plural, one {# reading} other {# readings}}, {attachments, plural, one {# photo} other {# photos}}, {size} · **简体中文:** 给另一个实例：{readings, plural, other {# 次占卜}}，{attachments, plural, other {# 张照片}}，{size}
- `entities.left.exportLink` · **English:** Download the full subject-access file for {name} (.zip) · **简体中文:** 下载用于查阅个人资料的完整文件：{name}（.zip）

#### The export dialog (entry page)

- `entities.transfer.export.button` · **English:** Export for another instance · **简体中文:** 导出给另一个实例
- `entities.transfer.export.buttonHint` · **English:** A smaller file made to be imported into another Seshatlas, or into another account on this one: this entry, the readings it is in and their photos. You choose what happens to the other entries connected to it. · **简体中文:** 一个较小的文件，用来导入另一个 Seshatlas，或这里的另一个账户：包含这个条目、提到它的占卜和这些占卜的照片。与它相关的其他条目怎么处理，由你选择。
- `entities.transfer.export.title` · **English:** Export for another instance · **简体中文:** 导出给另一个实例
- `entities.transfer.export.lead` · **English:** Makes a file that another Seshatlas, or another account here, can import. It holds {name} and what you choose below. The file is not encrypted: keep it as private as the diary itself. · **简体中文:** 生成一个文件，另一个 Seshatlas 或这里的另一个账户可以导入。文件里有{name}，以及你在下面选的内容。文件没有加密：请像对待日记本身一样保管它。
- `entities.transfer.export.loading` · **English:** Looking for the entries connected to this one… · **简体中文:** 正在查找与这个条目相关的条目……
- `entities.transfer.export.readings` · **English:** Include readings and photos · **简体中文:** 包含占卜和照片
- `entities.transfer.export.readingsOn` · **English:** {readings, plural, one {# reading names this entry} other {# readings name this entry}}, with {attachments, plural, one {# photo} other {# photos}}. Interpretations, predictions and follow-ups go with them. Earlier revisions, export records and the trash do not. · **简体中文:** {readings, plural, other {# 次占卜}}提到这个条目，另有{attachments, plural, other {# 张照片}}。占卜的解读、预测和后续记录会一起带上；早期修订、导出记录和回收站里的内容不会。
- `entities.transfer.export.readingsOff` · **English:** Only the entry and the entries it links to are in the file. · **简体中文:** 文件里只有这个条目，以及它关联的条目。
- `entities.transfer.export.sessions` · **English:** {count, plural, one {# client session that names this entry is not included in a transfer.} other {# client sessions that name this entry are not included in a transfer.}} · **简体中文:** {count, plural, other {有 # 次提到这个条目的客户咨询不会放进转移文件。}}
- `entities.transfer.export.relatedTitle` · **English:** Connected entries · **简体中文:** 相关条目
- `entities.transfer.export.relatedLead` · **English:** Choose, for each connected entry, what goes in the file. A placeholder is a stand-in with only the name you give it. · **简体中文:** 为每个相关条目选择文件里放什么。占位条目只是一个替身，只有你给它的名字。
- `entities.transfer.export.none` · **English:** No other entry is connected to this one, so nothing else needs a choice. · **简体中文:** 没有其他条目与这个条目相关，所以不需要再做选择。
- `entities.transfer.export.why` · **English:** {why, select, link {Linked from this entry} querent {Asked a reading} reader {Read a reading} mentioned {Mentioned in a reading} other {Connected}} · **简体中文:** {why, select, link {由这个条目关联} querent {作为问卜者} reader {作为占卜者} mentioned {在占卜中被提到} other {相关}}
- `entities.transfer.export.trashed` · **English:** In the trash · **简体中文:** 在回收站
- `entities.transfer.export.choiceLegend` · **English:** What goes in the file for {name} · **简体中文:** 文件里怎样放{name}
- `entities.transfer.export.placeholder` · **English:** Replace with a placeholder · **简体中文:** 用占位条目替代
- `entities.transfer.export.placeholderHint` · **English:** The file holds only a stand-in with the name below and the kind of entry. Its name and aliases are replaced where the app knows them. · **简体中文:** 文件里只有一个替身：下面这个名字和条目的类型。凡是应用知道的名字和别名，都会换成这个名字。
- `entities.transfer.export.bring` · **English:** Bring along · **简体中文:** 一并带上
- `entities.transfer.export.bringHint` · **English:** The file holds the whole entry: name, aliases, summary, birth data, stories, links and consent history. · **简体中文:** 文件里有整个条目：名字、别名、简介、出生资料、故事、关联和同意历史。
- `entities.transfer.export.bringClientHint` · **English:** This entry is a client, so the file would also hold the client record: notes and referral source as written, and contact details encrypted with this server’s key. · **简体中文:** 这个条目是客户，所以文件里还会有客户档案：备注和转介来源按原文，联系方式则用这台服务器的密钥加密。
- `entities.transfer.export.nameLabel` · **English:** Placeholder name for {name} · **简体中文:** {name}的占位名称
- `entities.transfer.export.nameHint` · **English:** Starts as the pseudonym this app already uses for the entry, so nothing real leaves unless you type it. · **简体中文:** 默认是应用已经为这个条目使用的化名，所以除非你亲手输入，真实的名字不会出去。
- `entities.transfer.export.nameRequired` · **English:** Give the placeholder a name. · **简体中文:** 请给占位条目起个名字。
- `entities.transfer.export.nameTaken` · **English:** Another entry in this file already has this name. Give each placeholder a name of its own. · **简体中文:** 文件里已有另一个条目用了这个名字。请给每个占位条目起不同的名字。
- `entities.transfer.export.noteTitle` · **English:** A placeholder is not anonymisation · **简体中文:** 占位条目不等于匿名
- `entities.transfer.export.note` · **English:** It replaces the names and aliases this app knows. A different spelling, a nickname that is not saved as an alias, a name written inside a photo or a detail that points to the person can still be in the file. · **简体中文:** 它只替换应用知道的名字和别名。另一种写法、没有存为别名的昵称、写在照片里的名字，或能指向这个人的细节，仍可能留在文件里。
- `entities.transfer.export.clientWarn` · **English:** This file would hold a client’s record. Treat it as you would the client’s own file: send it only where you would send that record, and delete it once it has been imported. · **简体中文:** 这个文件会包含客户的档案。请像对待客户本人的档案一样：只发到你本来会发送那份档案的地方，导入完成后就删除它。
- `entities.transfer.export.submit` · **English:** Make the file · **简体中文:** 生成文件
- `entities.transfer.export.making` · **English:** Making the file… · **简体中文:** 正在生成文件……
- `entities.transfer.export.doneTitle` · **English:** The file was made · **简体中文:** 文件已生成
- `entities.transfer.export.doneBody` · **English:** Your browser saved {file}. Import it from People and things on the other side. Keep it private, and delete it when it has been imported. · **简体中文:** 浏览器已保存 {file}。请到另一边的“人物与事物”里导入它。请妥善保管，导入后就删除。
- `entities.transfer.export.doneSkipped` · **English:** The placeholders could not clear everything: {count, plural, one {# place in the file may still show a name} other {# places in the file may still show a name}}. A word that another entry shares is left alone, and a last check can still find a name. Look through the file before you send it. · **简体中文:** 占位条目没能清除全部：文件里有 {count, plural, other {# 处}}可能仍显示着名字。别的条目共用的词会被保留，最后的检查也可能还会发现名字。发送文件之前，请先通读一遍。

#### The import dialog (People and things)

- `entities.transfer.import.open` · **English:** Import · **简体中文:** 导入
- `entities.transfer.import.title` · **English:** Import an entry · **简体中文:** 导入条目
- `entities.transfer.import.lead` · **English:** Choose a file made with “Export for another instance”. Nothing is written until you have seen what would happen and press Import. · **简体中文:** 请选择用“导出给另一个实例”生成的文件。在你看过会发生什么并按下“导入”之前，不会写入任何内容。
- `entities.transfer.import.file` · **English:** Transfer file (.zip) · **简体中文:** 转移文件（.zip）
- `entities.transfer.import.fileHint` · **English:** The “everything about this entry” download from an entry page is for subject access and cannot be imported. · **简体中文:** 条目页上的“下载关于它的全部内容”是用于查阅个人资料的，不能导入。
- `entities.transfer.import.checking` · **English:** Checking the file… · **简体中文:** 正在检查文件……
- `entities.transfer.import.checkAgain` · **English:** Check again · **简体中文:** 重新检查
- `entities.transfer.import.reportLead` · **English:** {count, plural, one {# entry} other {# entries}} in the file. This is what an import would do. Nothing has been written yet. · **简体中文:** 文件里有 {count, plural, other {# 个条目}}。下面是导入会做的事。目前还没有写入任何内容。
- `entities.transfer.import.blocking` · **English:** Some points must be settled before you can import. They are marked “Must settle”. · **简体中文:** 有些问题必须先解决才能导入。它们标着“必须处理”。
- `entities.transfer.import.stale` · **English:** You changed a choice. Check again to see what it would do before you import. · **简体中文:** 你改了选择。请先重新检查，看看会发生什么，再导入。
- `entities.transfer.import.needTarget` · **English:** Choose the entry to merge into before you check again. · **简体中文:** 请先选好要合并到哪个条目，再重新检查。
- `entities.transfer.import.changed` · **English:** Something changed while the import was being prepared, or a point is still open. Nothing was imported. Check again, then import. · **简体中文:** 准备导入期间有内容发生了变化，或者还有问题没解决。没有导入任何内容。请重新检查，然后再导入。
- `entities.transfer.import.again` · **English:** Import this file again anyway · **简体中文:** 仍然再次导入这个文件
- `entities.transfer.import.importing` · **English:** Importing… · **简体中文:** 正在导入……
- `entities.transfer.import.entries` · **English:** Entries in the file · **简体中文:** 文件里的条目
- `entities.transfer.import.role` · **English:** {role, select, root {The exported entry} bring {Brought along} placeholder {Placeholder} other {{role}}} · **简体中文:** {role, select, root {被导出的条目} bring {一并带上的条目} placeholder {占位条目} other {{role}}}
- `entities.transfer.import.action` · **English:** What to do with {name} · **简体中文:** 怎样处理{name}
- `entities.transfer.import.action.create` · **English:** Create · **简体中文:** 新建
- `entities.transfer.import.action.create_new_id` · **English:** Create with a new id · **简体中文:** 用新 ID 新建
- `entities.transfer.import.action.merge` · **English:** Merge into… · **简体中文:** 合并到……
- `entities.transfer.import.action.skip` · **English:** Skip · **简体中文:** 跳过
- `entities.transfer.import.actionHelp` · **English:** {action, select, create {A new entry is made from this one.} create_new_id {A new entry is made, with an id of its own.} merge {The two are joined. Nothing of yours is removed.} skip {Nothing of this entry is imported. Readings that need it as their querent or reader are not imported either.} other {}} · **简体中文:** {action, select, create {用这个条目新建一个条目。} create_new_id {新建一个条目，使用它自己的新 ID。} merge {把两者合在一起。你已有的内容不会被删除。} skip {这个条目的任何内容都不导入。需要它作为问卜者或占卜者的占卜也不会导入。} other {}}
- `entities.transfer.import.mergePick` · **English:** Merge {name} into · **简体中文:** 把{name}合并到
- `entities.transfer.import.mergePickHint` · **English:** Search your entries by name or alias. Entries in the trash are not offered. · **简体中文:** 按名字或别名搜索你的条目。回收站里的条目不会列出。
- `entities.transfer.import.mergeInto` · **English:** Merges into {name}. · **简体中文:** 将合并到{name}。
- `entities.transfer.import.mergeTarget` · **English:** Choose an entry to merge into. · **简体中文:** 请选择要合并到的条目。
- `entities.transfer.import.prefer` · **English:** When they differ · **简体中文:** 两边不一致时
- `entities.transfer.import.preferMine` · **English:** Keep mine · **简体中文:** 保留我的
- `entities.transfer.import.preferTheirs` · **English:** Take theirs · **简体中文:** 采用文件里的
- `entities.transfer.import.preferHelp` · **English:** Either way, what is only on one side is added: aliases, stories and links. This decides the single values that differ, such as the summary. · **简体中文:** 无论怎么选，只有一边有的内容都会补上：别名、故事和关联。这里决定的是两边不一致的单个值，比如简介。
- `entities.transfer.import.preferTheirsWarn` · **English:** Taking theirs replaces your values, the ones marked “Mine”, with the file’s. This cannot be undone, except by editing them back by hand. · **简体中文:** 采用文件里的，会把你的内容（标着“我的”的那些）替换成文件里的。这无法撤销，只能靠手工改回去。
- `entities.transfer.import.candidates` · **English:** Entries of yours with the same name or alias · **简体中文:** 你已有的同名或同别名条目
- `entities.transfer.import.mergeThis` · **English:** Merge into this · **简体中文:** 合并到这个条目
- `entities.transfer.import.mergeThisNamed` · **English:** Merge into {name} · **简体中文:** 合并到{name}
- `entities.transfer.import.rename` · **English:** New name for this entry · **简体中文:** 这个条目的新名字
- `entities.transfer.import.renameHint` · **English:** Choose a name that is not the pseudonym of another of your entries. · **简体中文:** 请选一个不是你其他条目化名的名字。
- `entities.transfer.import.diffs` · **English:** Where they differ · **简体中文:** 不一致的地方
- `entities.transfer.import.diffField` · **English:** {field, select, name {Name} relationship {Relationship} summary {Summary} gender {Gender} birth {Birth} privacy_class {Privacy} other {{field}}} · **简体中文:** {field, select, name {名字} relationship {关系} summary {简介} gender {性别} birth {出生} privacy_class {隐私} other {{field}}}
- `entities.transfer.import.mine` · **English:** Mine · **简体中文:** 我的
- `entities.transfer.import.theirs` · **English:** In the file · **简体中文:** 文件里的
- `entities.transfer.import.empty` · **English:** (empty) · **简体中文:** （空）
- `entities.transfer.import.adds` · **English:** Adds {stories, plural, one {# story} other {# stories}}, {aliases, plural, one {# alias} other {# aliases}} and {links, plural, one {# link} other {# links}}. · **简体中文:** 将补充 {stories, plural, other {# 个故事}}、{aliases, plural, other {# 个别名}}和 {links, plural, other {# 条关联}}。
- `entities.transfer.import.totals` · **English:** Readings and photos · **简体中文:** 占卜和照片
- `entities.transfer.import.totalsNone` · **English:** The file holds no readings. · **简体中文:** 文件里没有占卜。
- `entities.transfer.import.totalsToImport` · **English:** {count, plural, one {# reading will be imported.} other {# readings will be imported.}} · **简体中文:** {count, plural, other {将导入 # 次占卜。}}
- `entities.transfer.import.totalsHere` · **English:** {count, plural, one {# reading is already here and is not imported again.} other {# readings are already here and are not imported again.}} · **简体中文:** {count, plural, other {# 次占卜已经在这里，不会重复导入。}}
- `entities.transfer.import.totalsLeftOut` · **English:** {count, plural, one {# reading is left out, because its querent or reader is skipped.} other {# readings are left out, because their querent or reader is skipped.}} · **简体中文:** {count, plural, other {# 次占卜不会导入，因为它们的问卜者或占卜者被跳过了。}}
- `entities.transfer.import.totalsPhotos` · **English:** {count, plural, one {# photo} other {# photos}} ({size}) will be added. · **简体中文:** 将添加 {count, plural, other {# 张照片}}（{size}）。
- `entities.transfer.import.totalsStatus` · **English:** An interpretation keeps its status: text from an app stays pending until you accept it. · **简体中文:** 解读保持原来的状态：应用写的文字在你接受之前仍是待定。
- `entities.transfer.import.severity` · **English:** {severity, select, info {Note} warning {Warning} blocking {Must settle} other {{severity}}} · **简体中文:** {severity, select, info {说明} warning {提醒} blocking {必须处理} other {{severity}}}
- `entities.transfer.import.issues` · **English:** About the file · **简体中文:** 关于这个文件
- `entities.transfer.import.busy` · **English:** Another import is running on this server. Try again in a minute. · **简体中文:** 这台服务器上有另一个导入正在进行。请一分钟后再试。
- `entities.transfer.import.doneTitle` · **English:** Import finished · **简体中文:** 导入完成
- `entities.transfer.import.doneCreated` · **English:** {count, plural, one {# entry created} other {# entries created}} · **简体中文:** {count, plural, other {新建了 # 个条目}}
- `entities.transfer.import.doneMerged` · **English:** {count, plural, one {# entry merged into one of yours} other {# entries merged into yours}} · **简体中文:** {count, plural, other {# 个条目已合并到你已有的条目}}
- `entities.transfer.import.doneReadings` · **English:** {count, plural, one {# reading imported} other {# readings imported}} · **简体中文:** {count, plural, other {导入了 # 次占卜}}
- `entities.transfer.import.donePhotos` · **English:** {count, plural, one {# photo added} other {# photos added}} · **简体中文:** {count, plural, other {添加了 # 张照片}}
- `entities.transfer.import.openRoot` · **English:** Open the imported entry · **简体中文:** 打开导入的条目
- `entities.transfer.import.rootSkipped` · **English:** The exported entry itself was skipped, so there is no entry to open. · **简体中文:** 被导出的条目本身被跳过了，所以没有可打开的条目。

#### The findings of an import check, and why a file was refused

- `entities.transfer.import.issue.unknown` · **English:** Something in this file needs your attention (code {code}). · **简体中文:** 文件里有需要你留意的地方（代码 {code}）。
- `entities.transfer.import.issue.ID_EXISTS_HERE` · **English:** This entry is already in your journal. By default it is merged into the one you have, keeping your values where they differ. · **简体中文:** 这个条目已经在你的日记里。默认会合并到你已有的那个，两边不一致时保留你的内容。
- `entities.transfer.import.issue.NAME_MATCH_OTHER` · **English:** You have an entry with the same name or alias. If it is the same person or thing, merge into it. · **简体中文:** 你已有名字或别名相同的条目。如果是同一个人或事物，请合并到它。
- `entities.transfer.import.issue.NAME_IS_PSEUDONYM` · **English:** The name in the file is the pseudonym of another of your entries, so the two would be confused. Give this entry another name. · **简体中文:** 文件里的名字是你另一个条目的化名，两者会被混淆。请给这个条目换一个名字。
- `entities.transfer.import.issue.NAME_IS_PSEUDONYM.alias` · **English:** {count, plural, one {# alias was left out, because it is the pseudonym of another of your entries.} other {# aliases were left out, because they are pseudonyms of other entries of yours.}} · **简体中文:** {count, plural, other {# 个别名没有导入，因为它们是你其他条目的化名。}}
- `entities.transfer.import.issue.TYPE_MISMATCH` · **English:** The entry you chose is a different kind of entry. Choose another, or create this one as new. · **简体中文:** 你选的条目类型不同。请另选一个，或把这个条目新建。
- `entities.transfer.import.issue.TARGET_TRASHED` · **English:** The entry you chose is in the trash. Restore it first, or choose another. · **简体中文:** 你选的条目在回收站里。请先恢复它，或另选一个。
- `entities.transfer.import.issue.TARGET_UNKNOWN` · **English:** The entry you chose does not exist here. Choose another. · **简体中文:** 你选的条目在这里不存在。请另选一个。
- `entities.transfer.import.issue.DECISION_UNKNOWN` · **English:** A choice names an entry that is not in this file. Close this window and choose the file again. · **简体中文:** 有一项选择指向了文件里没有的条目。请关闭这个窗口，重新选择文件。
- `entities.transfer.import.issue.PURGED_HERE` · **English:** An entry with this id was deleted forever from your journal earlier. It is created again as a new entry with a new id. · **简体中文:** 这个 ID 的条目之前已从你的日记里永久删除。它会以新 ID 重新新建。
- `entities.transfer.import.issue.PLACEHOLDER_STUB` · **English:** This is a stand-in that the exporting side named: it holds only a name and a kind. The real entry may already be here. If it is, choose Merge into and pick it. · **简体中文:** 这是导出的那一边起了名字的替身，只有名字和类型。真正的条目可能已经在这里。如果是，请选“合并到……”并选中它。
- `entities.transfer.import.issue.CONSENT_RESET` · **English:** Consent for sharing with a model starts as “not recorded” and has to be asked for again. The consent history comes along. · **简体中文:** 把内容分享给模型的同意会重置为“未记录”，需要重新征得。同意历史会一并带过来。
- `entities.transfer.import.issue.CLIENT_NOT_MERGED` · **English:** This is a client in the file, but the entry you merge into is not. The client record is not copied. · **简体中文:** 文件里这是客户，但你要合并到的条目不是。客户档案不会复制过去。
- `entities.transfer.import.issue.CLIENT_NOT_IMPORTED` · **English:** This is a client in the file, but professional mode is off here. It is imported as an ordinary private entry, without the client record. · **简体中文:** 文件里这是客户，但这里没有开启专业模式。它会作为普通的私人条目导入，不带客户档案。
- `entities.transfer.import.issue.CONTACT_NOT_IMPORTED` · **English:** The client’s contact details are encrypted with a key this server does not have, so they are left out. The rest of the client record is imported. · **简体中文:** 客户的联系方式是用这台服务器没有的密钥加密的，所以没有导入。客户档案的其余部分会导入。
- `entities.transfer.import.issue.ALIASES_TRUNCATED` · **English:** {count, plural, one {# alias was left out, because an entry holds at most 50.} other {# aliases were left out, because an entry holds at most 50.}} · **简体中文:** {count, plural, other {# 个别名没有导入，因为一个条目最多有 50 个别名。}}
- `entities.transfer.import.issue.LINKS_DROPPED` · **English:** {count, plural, one {# link was left out, because the entry it points to is not imported.} other {# links were left out, because the entries they point to are not imported.}} · **简体中文:** {count, plural, other {# 条关联没有导入，因为它们指向的条目不会导入。}}
- `entities.transfer.import.issue.MENTIONS_DROPPED` · **English:** {count, plural, one {# mention in a reading was dropped, because the entry it names is skipped.} other {# mentions in readings were dropped, because the entries they name are skipped.}} · **简体中文:** {count, plural, other {占卜里的 # 处提及没有导入，因为被提到的条目被跳过了。}}
- `entities.transfer.import.issue.PACK_MISSING` · **English:** {count, plural, one {# reading uses a deck or spread that is not installed here. It is imported as written and shows fully once the pack is installed.} other {# readings use a deck or spread that is not installed here. They are imported as written and show fully once the pack is installed.}} · **简体中文:** {count, plural, other {# 次占卜用的牌组或牌阵这里还没有安装。它们会按原样导入，安装对应的包之后才能完整显示。}}
- `entities.transfer.import.issue.QUOTA_EXCEEDED` · **English:** The photos in this file would take you over your storage limit. Free some space first. · **简体中文:** 文件里的照片会让你超出存储上限。请先腾出一些空间。
- `entities.transfer.import.issue.ALREADY_IMPORTED` · **English:** This same file was imported before ({at}). Importing it again may add the same entries a second time. · **简体中文:** 这个文件之前导入过（{at}）。再导入一次，可能会把同样的条目再加一遍。
- `entities.transfer.import.issue.AGENT_TEXT_PENDING` · **English:** {count, plural, one {# interpretation written by an assistant arrives as pending. You have to accept it again.} other {# interpretations written by an assistant arrive as pending. You have to accept them again.}} · **简体中文:** {count, plural, other {# 条由助手写的解读会以“待定”状态导入，你需要重新接受它们。}}
- `entities.transfer.import.issue.CONSENT_REFUSAL_KEPT` · **English:** A refusal to share this entry with a model is kept. A grant is not carried over: if you want one, record it again. · **简体中文:** 拒绝把这个条目分享给模型的记录会保留。同意不会被带过来：如果需要，请重新记录。
- `entities.transfer.import.issue.SESSIONS_NOT_IMPORTED` · **English:** The file holds client sessions. They are not imported: sessions never travel in a transfer. · **简体中文:** 文件里有客户咨询。它们不会导入：咨询从不随转移带走。
- `entities.transfer.import.issue.PHOTO_SKIPPED` · **English:** {count, plural, one {# photo will not be added.} other {# photos will not be added.}} · **简体中文:** {count, plural, other {# 张照片不会被添加。}}
- `entities.transfer.import.invalid.NOT_A_ZIP` · **English:** This is not a zip this app can read, or it is larger than the limits allow. · **简体中文:** 这不是应用能读取的 zip，或者超出了大小限制。
- `entities.transfer.import.invalid.NO_MANIFEST` · **English:** This zip was not made by “Export for another instance”. Export the entry again with that option; the subject-access download cannot be imported. · **简体中文:** 这个 zip 不是用“导出给另一个实例”生成的。请用这个选项重新导出条目；用于查阅个人资料的下载不能导入。
- `entities.transfer.import.invalid.MANIFEST` · **English:** The list of files inside does not match the files that are there. The zip may be damaged or edited. · **简体中文:** 里面的文件清单与实际的文件对不上。这个 zip 可能已损坏或被改动过。
- `entities.transfer.import.invalid.FILE` · **English:** A file inside is not in the expected format. The zip may be damaged or edited. · **简体中文:** 里面有文件的格式不对。这个 zip 可能已损坏或被改动过。
- `entities.transfer.import.invalid.MISMATCH` · **English:** The files inside do not agree with each other. The zip may be damaged or edited. · **简体中文:** 里面的文件彼此不一致。这个 zip 可能已损坏或被改动过。
- `entities.transfer.import.invalid.REFERENCE` · **English:** A reading in the file names an entry that is not in the file. Export the entry again. · **简体中文:** 文件里有一次占卜提到的条目不在文件里。请重新导出这个条目。
- `entities.transfer.import.invalid.ATTACHMENT` · **English:** A photo in the file does not match its record. The zip may be damaged. · **简体中文:** 文件里有一张照片与它的记录对不上。这个 zip 可能已损坏。
- `entities.transfer.import.invalid.other` · **English:** This file is not a valid transfer file, or it is too large. · **简体中文:** 这个文件不是有效的转移文件，或者太大了。

#### What to look at

- 占位条目 against 替身 or 代替条目: the strings use 占位条目 for the thing and 替身 in the explanations. Pick one.
- 导出给另一个实例 (the button) is long; 导出到另一个实例 or 迁出 would be shorter.
- `entities.transfer.import.severity` writes the severity as a word before every finding (说明, 提醒, 必须处理) so that it never relies on colour.
- The two downloads on an entry page now read differently on purpose: the old one is the subject-access file (用于查阅个人资料的完整文件), the new one moves an entry to another instance.
- 咨询 is used for a client session (the Professional area's word); 解读 for an interpretation; 待定 for pending.
- `entities.transfer.import.preferTheirsWarn` and `entities.transfer.export.doneSkipped` are the two sentences that warn about something that cannot be undone or may leave a name in the file: read them twice.

#### zh-TW (machine converted from zh-CN, not reviewed by a native reader)

No override was added.

## MM.3a (Mesoamerican calendars): Maya, K'iche' and Nahuatl names, and their zh-CN and zh-TW glosses, for a native reader (slice MM.3a, 2026-11-25)

The built-in pack `packages/packs/methods/mesoamerican-default/` stores **names in Latin script only**: no zh-CN, zh-TW or other gloss of any day sign, period, lord or row name, and no meaning of any of them. The only zh-CN text in the pack is the two strings of `method.yaml` (listed at the end of this section, drafted by the evidence consolidator, not by a native reader). zh-TW is generated from zh-CN by `corepack pnpm i18n:zh-tw`; nobody has read it. The names below are the pack's own spellings (one orthography for each language); this section lists them, and **settles none of the questions**. The user-interface strings of the tab and of Settings come with the web part of the slice and are listed in a later section.

### Questions for a native reader

1. **Show the names as they are, or add a gloss?** Today every locale shows the Latin-script name (Imix, K'an, Cipactli). Should zh-CN and zh-TW keep the Latin letters, add a transliteration beside them (no standard Chinese rendering of the day names was found by the evidence step), or both? If a gloss is added, it would be a new column in `day-signs.yaml` and a new string in each catalog.
2. **The Maya spellings** follow one modern orthography (for example Ak'bal, Kaban, Etz'nab, Ix, Eb). Other orthographies are in use (some write b' and h: Ak'b'al, Kab'an, Hix, Eb'). A reader of Maya orthography: is this the spelling to show, and are the older spellings kept as lookups (`aka`: chicchan, cimi, muluc, oc, chuen, cib, caban, cauac, ahau) the right ones?
3. **The K'iche' (Q'ij) names** (a column beside the Maya name, owner decision of 2026-11-25) are the spelling of the Smithsonian NMAI page: Imox, Iq', Aq'ab'al, K'at, Kan, Kame, Kej, Q'anil, Toj, Tz'i', B'atz', E, Aj, I'x, Tz'ikin, Ajmaq, No'j, Tijax, Kawoq, Ajpu'. **A K'iche' reader** is asked to check every spelling and every glottal mark. The count is a living practice kept by K'iche' daykeepers; the app gives no day a meaning and does not present itself as a practice.
4. **The Nahuatl spellings** are the modern forms; the pack keys follow them (`quiyahuitl`, `cuetzpalin`), with the older forms as lookups (quiahuitl, cuetzpallin, cohuatl, quauhtli, cozcaquauhtli, olin, mallinalli). A reader of Nahuatl: is this the spelling to show? The owner accepted these keys on 2026-11-25; a saved option and a recorded payload hold keys, so changing a key later breaks them.
5. **Lords of the Night** are shown only as G1 to G9. No name is stored for any lord, because the sources read give designations only (no Maya name of G1 to G8 is known to them, and the name Pauahtun for G9 is not confirmed). Owner decision of 2026-11-25. Nothing to translate; listed so that nobody adds a gloss without a source.
6. **The label of the system in Chinese.** The English name is "Mesoamerican calendars". The consolidator wrote 中美洲历法; 中美洲 may be read as Central America, not as the culture area. Is there a better name (for example one that names the culture area), and what is the Chinese for the Tzolk'in, the Haab and the Calendar Round? (Not in the pack; the web part needs them.)
7. **Other terms in the zh-CN description:** 日符 (day sign), 哈布历 (Haab), 夜之九主 (Lords of the Night), 对应常数 (correlation constant), 对位 (alignment of the Aztec day with the Maya count), 年载日 (year bearer), 纳瓦特尔 (Nahuatl), 玛雅 (Maya). Check each.
8. **Wording that says what a row rests on** is not in the pack's names. A row is named by its number or id (584283, `caso`) and its `source` note gives the reference; the app does not call any correlation "the right one".

### The names, as stored

| Position | Maya | K'iche' | Maya lookups (aka) | Nahuatl | Nahuatl lookups (aka) |
|---|---|---|---|---|---|
| 1 | Imix (`imix`) | Imox | - | Cipactli (`cipactli`) | - |
| 2 | Ik' (`ik`) | Iq' | - | Ehecatl (`ehecatl`) | - |
| 3 | Ak'bal (`akbal`) | Aq'ab'al | - | Calli (`calli`) | - |
| 4 | K'an (`kan`) | K'at | - | Cuetzpalin (`cuetzpalin`) | cuetzpallin |
| 5 | Chikchan (`chikchan`) | Kan | chicchan | Coatl (`coatl`) | cohuatl |
| 6 | Kimi (`kimi`) | Kame | cimi | Miquiztli (`miquiztli`) | - |
| 7 | Manik' (`manik`) | Kej | - | Mazatl (`mazatl`) | - |
| 8 | Lamat (`lamat`) | Q'anil | - | Tochtli (`tochtli`) | - |
| 9 | Muluk (`muluk`) | Toj | muluc | Atl (`atl`) | - |
| 10 | Ok (`ok`) | Tz'i' | oc | Itzcuintli (`itzcuintli`) | - |
| 11 | Chuwen (`chuwen`) | B'atz' | chuen | Ozomatli (`ozomatli`) | - |
| 12 | Eb (`eb`) | E | - | Malinalli (`malinalli`) | mallinalli |
| 13 | Ben (`ben`) | Aj | - | Acatl (`acatl`) | - |
| 14 | Ix (`ix`) | I'x | - | Ocelotl (`ocelotl`) | - |
| 15 | Men (`men`) | Tz'ikin | - | Cuauhtli (`cuauhtli`) | quauhtli |
| 16 | Kib (`kib`) | Ajmaq | cib | Cozcacuauhtli (`cozcacuauhtli`) | cozcaquauhtli |
| 17 | Kaban (`kaban`) | No'j | caban | Ollin (`ollin`) | olin |
| 18 | Etz'nab (`etznab`) | Tijax | - | Tecpatl (`tecpatl`) | - |
| 19 | Kawak (`kawak`) | Kawoq | cauac | Quiyahuitl (`quiyahuitl`) | quiahuitl |
| 20 | Ajaw (`ajaw`) | Ajpu' | ahau | Xochitl (`xochitl`) | - |

| Order | Haab period | Days | Older spelling (aka) |
|---|---|---|---|
| 1 | Pop (`pop`) | 20 | - |
| 2 | Wo (`wo`) | 20 | uo |
| 3 | Sip (`sip`) | 20 | zip |
| 4 | Sotz' (`sotz`) | 20 | zotz |
| 5 | Sek (`sek`) | 20 | tzec |
| 6 | Xul (`xul`) | 20 | - |
| 7 | Yaxk'in (`yaxkin`) | 20 | - |
| 8 | Mol (`mol`) | 20 | - |
| 9 | Ch'en (`chen`) | 20 | - |
| 10 | Yax (`yax`) | 20 | - |
| 11 | Sak (`sak`) | 20 | zac |
| 12 | Keh (`keh`) | 20 | ceh |
| 13 | Mak (`mak`) | 20 | mac |
| 14 | K'ank'in (`kankin`) | 20 | - |
| 15 | Muwan (`muwan`) | 20 | muan |
| 16 | Pax (`pax`) | 20 | - |
| 17 | K'ayab (`kayab`) | 20 | - |
| 18 | Kumk'u (`kumku`) | 20 | cumku |
| 19 | Wayeb (`wayeb`) | 5 | uayeb |

Row and school names (English only in the pack):

- correlation `c584283`: "584283"
- correlation `c584285`: "584285"
- correlation `c584286`: "584286"
- Aztec alignment `caso`: 1 Coatl is 13 August 1521 (Julian)
- Aztec alignment `caso-1519`: 8 Ehecatl is 8 November 1519 (Julian)
- Aztec alignment `follows-tzolkin`: Same number and position as the Tzolk'in
- year-bearer set `ik-set`: Ik' set (seating of the first period)
- year-bearer set `akbal-set`: Ak'bal set (one day later)
- year-bearer set `kan-set`: K'an set (two days later)
- school `default`: Common (584283; Caso's Aztec day; year bearers on the seating of the first period.)
- school `thompson-584285`: 584285
- school `martin-skidmore-584286`: 584286
- school `akbal-set`: Ak'bal set
- school `kan-set`: K'an set

The two strings the pack carries in zh-CN (`method.yaml`):

- `name` · **English:** Mesoamerican calendars: names and conventions · **简体中文:** 中美洲历法：名称与约定
- `description` · **English:** The twenty day signs in Maya and Nahuatl names, the Haab periods, the Lords of the Night designations, the correlation constants, the Aztec alignments and the year-bearer sets. Names and conventions only; nothing is interpreted. · **简体中文:** 二十日符的玛雅与纳瓦特尔名称、哈布历时段、夜之九主编号、对应常数、阿兹特克对位与年载日组。仅为名称与约定，不作解读。

### What to look at

- The 20 K'iche' names, the 20 Maya names and the 20 Nahuatl names, in the tables above (positions 1 to 20: Imix = Cipactli = position 1).
- The orthography choices in question 2 and question 4 (for each one: keep, or give the form to use).
- The Chinese label and the three calendar terms (question 6), and the eight terms of question 7.
- No P2 problem is expected in the pack (it carries names and sources only; a test scans every string with the P2 word lists), but a native reader should confirm that none of the names reads as a word with a meaning of its own in Chinese.

#### zh-TW (machine converted from zh-CN, not reviewed by a native reader)

No override was added.

### MM.3a (Mesoamerican calendars): the tab and the Settings row, zh-CN and zh-TW wording for review (web part, 2026-11-25)

Written by the MM.3a web writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/charts.ts` (the tab, its blocks and the Settings row, all under `charts.`), `zh-TW/charts.ts` (generated) and `zh-TW/overrides.ts` (six term pairs, below). The day-sign, Haab-period and lord names on the page are the pack's own Latin-script names (see the section above): only the headings, row labels, sentences and Settings texts below are translated. The headings are the ones the core already writes in the copied Markdown (`renderMesoamericanBody`), so the page and the copy agree; a test compares the zh-TW headings with the core's zh-TW text.

#### Questions for a native reader

1. **历 or 曆 for the calendar names.** The headings use 长计历, 卓尔金历, 哈布历 and 历轮 (zh-TW 長計曆, 卓爾金曆, 哈布曆, 曆輪). Is that the usual writing of the Long Count, the Tzolk'in, the Haab and the Calendar Round? Is 历轮 understood, or is another term used for the Calendar Round?
2. **Transliterations.** 卓尔金 (Tzolk'in) and 哈布 (Haab) are the consolidator's choices; no standard Chinese rendering was verified. 阿兹特克 is the common name of the Aztec. Check each.
3. **夜之主** (Lord of the Night) is singular on the tab, where the day has one lord; the pack's description says 夜之九主 for the nine. Keep both?
4. **日符** for a day sign, **时段** for a Haab period (a block of 20 days, or the 5 days of Wayeb; the word 月 is avoided because the pack calls them periods), **编号** for the designation G1 to G9 (no lord has a name here), **起于** for the sign a thirteen-day group begins on, and **第 n 组（共 20 组）** for "group n of 20". Check each.
5. **对应常数** (correlation) and **对位** (alignment of the Aztec day), already in question 7 above, are used on the tab and in Settings. The Settings row calls the correlation 对应常数（日数）, a day number.
6. **年载日** (year bearer) and its note, which says which Tzolk'in day it is (the latest day on or before the birth that stands at a given Haab position).
7. **基切语** for K'iche' in the label of the option that shows the K'iche' name beside the Maya name. The option text says it is display only.
8. **The label of the system**, 中美洲历法 (question 6 above), is the tab label and the Settings legend.
9. **The Settings hint** says what happens while the switch is off: no tab, nothing calculated, copied, exported or sent. Read it for tone: it must not read as a promise about anything but this switch.
10. **The sentence for a date outside the supported range** names 1582-10-15 to 2400-12-31 (the dates come from the code, not the text) and says Seshatlas does not guess outside them.

#### Strings added (key, English, 简体中文)

- `charts.tab.mesoamerican` · **English:** Mesoamerican calendars · **简体中文:** 中美洲历法
- `charts.reason.mesoamerican` · **English:** {reason, select, birth_missing {No date of birth is recorded. Add the date of birth to see this chart; no time of day is needed.} date_out_of_range {This date cannot be calculated: the Mesoamerican calendars are worked out for the dates {from} to {to}, and Seshatlas does not guess outside them. Check the date of birth.} other {This chart cannot be calculated.}} · **简体中文:** {reason, select, birth_missing {没有记录出生日期。补上出生日期就能看到这张盘；不需要时辰。} date_out_of_range {这个日期无法计算：中美洲历法只推算 {from} 至 {to} 的日期，范围之外 Seshatlas 不会猜测。请检查出生日期。} other {这张盘无法计算。}}
- `charts.set.mesoamerican` · **English:** Mesoamerican calendars · **简体中文:** 中美洲历法
- `charts.set.mmEnabled` · **English:** Show the Mesoamerican calendars · **简体中文:** 显示中美洲历法
- `charts.set.mmEnabledHint` · **English:** Adds a tab with the Long Count, Tzolk'in, Haab, Calendar Round and related counts of a date of birth; only the date is read. While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent. · **简体中文:** 增加一个标签页，列出出生日期的长计历、卓尔金历、哈布历、历轮及相关计数；只读取日期。关闭时一切照旧：不显示标签页，也不计算、复制、导出或发送任何相关内容。
- `charts.set.mmSchoolHint` · **English:** A school is a ready-made set of conventions in the chart-data pack you use: the correlation, the Aztec day alignment and the year-bearer set. Any option you set below overrides it. · **简体中文:** 流派是所用资料包中一套现成的约定：对应常数、阿兹特克日对位和年载日组。下面任何你设定的选项都会覆盖它。
- `charts.set.mmCorrelation` · **English:** Correlation (day number) · **简体中文:** 对应常数（日数）
- `charts.set.mmCorrelationHint` · **English:** The constant that ties the Long Count to the calendar. The pack in use lists the values it holds; the source of the one you choose is shown here. · **简体中文:** 把长计历与公历对上的常数。所用资料包列出它所含的数值；你选中的那个的来源会显示在这里。
- `charts.set.mmAlignment` · **English:** Aztec day alignment · **简体中文:** 阿兹特克日对位
- `charts.set.mmAlignmentHint` · **English:** Which Aztec day a calendar date gets. The pack in use lists the alignments it holds; the source of the one you choose is shown here. · **简体中文:** 决定一个公历日对应哪个阿兹特克日。所用资料包列出它所含的对位；你选中的那个的来源会显示在这里。
- `charts.set.mmKiche` · **English:** Show the K'iche' name beside the Maya name of a day sign · **简体中文:** 在日符的玛雅名旁显示基切语名称
- `charts.set.mmKicheHint` · **English:** Display only: it changes no calculation. · **简体中文:** 仅影响显示，不改变任何计算。
- `charts.mm.longCount` · **English:** Long Count · **简体中文:** 长计历
- `charts.mm.tzolkin` · **English:** Tzolk'in · **简体中文:** 卓尔金历
- `charts.mm.haab` · **English:** Haab · **简体中文:** 哈布历
- `charts.mm.calendarRound` · **English:** Calendar Round · **简体中文:** 历轮
- `charts.mm.group` · **English:** Thirteen-day group · **简体中文:** 十三日组
- `charts.mm.lord` · **English:** Lord of the Night · **简体中文:** 夜之主
- `charts.mm.bearer` · **English:** Year bearer · **简体中文:** 年载日
- `charts.mm.aztec` · **English:** Aztec day · **简体中文:** 阿兹特克日
- `charts.mm.number` · **English:** Number · **简体中文:** 数字
- `charts.mm.sign` · **English:** Sign · **简体中文:** 日符
- `charts.mm.day` · **English:** Day · **简体中文:** 日
- `charts.mm.dayFromZero` · **English:** {n} (counted from 0) · **简体中文:** {n}（日从 0 起数）
- `charts.mm.period` · **English:** Period · **简体中文:** 时段
- `charts.mm.units` · **English:** Units, in order · **简体中文:** 单位（依次）
- `charts.mm.correlation` · **English:** Correlation · **简体中文:** 对应常数
- `charts.mm.linear` · **English:** A linear count: it goes on after 13.0.0.0.0. · **简体中文:** 线性计数，13.0.0.0.0 之后继续累加。
- `charts.mm.oneDay` · **English:** A calendar day (midnight to midnight) gives one day count. · **简体中文:** 以公历日（零点至零点）为一个历日，一个历日对应一个日数。
- `charts.mm.groupNo` · **English:** Group · **简体中文:** 组
- `charts.mm.ofTwenty` · **English:** {n} of 20 · **简体中文:** 第 {n} 组（共 20 组）
- `charts.mm.ofThirteen` · **English:** {n} of 13 · **简体中文:** 第 {n} 日（共 13 日）
- `charts.mm.beginsOn` · **English:** Begins on · **简体中文:** 起于
- `charts.mm.designation` · **English:** Designation · **简体中文:** 编号
- `charts.mm.haabPosition` · **English:** Haab position · **简体中文:** 哈布历位置
- `charts.mm.bearerNote` · **English:** The Tzolk'in day of the latest day on or before this one that is at Haab position {offset}. · **简体中文:** 本日或之前最近一个哈布历位置为 {offset} 的日子的卓尔金历日。
- `charts.mm.alignment` · **English:** Alignment · **简体中文:** 对位
- `charts.mm.kiche` · **English:** K'iche' · **简体中文:** 基切语

The prompt composer lists `{{mesoamerican.*}}` in its variable list with these nine descriptions (`apps/web/src/lib/i18n/{en,zh-CN}/llm.ts`), only while the switch is on. Each says what is calculated and nothing about what it means:

- `composer.varDesc.mesoamerican.long_count` · **English:** The Long Count of the birth date and the correlation used. · **简体中文:** 出生日期的长计历，及所用的对应常数。
- `composer.varDesc.mesoamerican.tzolkin` · **English:** The Tzolk'in day: a number from 1 to 13 and a day sign. · **简体中文:** 卓尔金历日：1 至 13 的数字和一个日符。
- `composer.varDesc.mesoamerican.haab` · **English:** The Haab day and period. · **简体中文:** 哈布历的日和时段。
- `composer.varDesc.mesoamerican.calendar_round` · **English:** The Tzolk'in day and the Haab day together. · **简体中文:** 卓尔金历日与哈布历日合起来的历轮。
- `composer.varDesc.mesoamerican.thirteen_day_group` · **English:** The number of the thirteen-day group, the day sign it begins on and the day within it. · **简体中文:** 十三日组的编号、它起始的日符，以及当天在组内的第几日。
- `composer.varDesc.mesoamerican.lord_of_night` · **English:** The designation, G1 to G9, of the Lord of the Night. · **简体中文:** 夜之主的编号，G1 至 G9。
- `composer.varDesc.mesoamerican.year_bearer` · **English:** The Tzolk'in day of the year bearer. · **简体中文:** 年载日的卓尔金历日。
- `composer.varDesc.mesoamerican.aztec` · **English:** The Aztec day, its group and the alignment used. · **简体中文:** 阿兹特克日，及其所在组和所用对位。
- `composer.varDesc.mesoamerican.footer` · **English:** The line that says the chart is a calculation, not an interpretation. · **简体中文:** 说明这张盘是计算结果、不是解读的那一行。

#### What to look at

- Questions 1 to 10 above; the heading words (the eight blocks) first, since the copied Markdown uses the same words.
- No string here gives a day, a number or a sign a meaning: the page says "a calendar day" and names parts only (P2).

#### zh-TW (machine converted from zh-CN, then six term pairs, not reviewed by a native reader)

`zh-TW/overrides.ts` gained six term pairs, because OpenCC writes 歷 (history) where these calendar names need 曆, and 剋 (to overcome) where 阿茲特克 needs 克: 長計歷 to 長計曆, 卓爾金歷 to 卓爾金曆, 哈布歷 to 哈布曆, 歷輪 to 曆輪, 個歷日 to 個曆日 (in the sentence "a calendar day gives one day count") and 阿茲特剋 to 阿茲特克. Each pair is a whole compound that appears nowhere else in the catalogs. A native reader is asked to confirm the converted Settings and reason sentences too.

## MM.3b (Hebrew date): month names, the sefirot and the 72 names, for a native reader (slice MM.3b, 2026-11-25)

The built-in pack `packages/packs/methods/hebrew-default/` stores **names in English (Latin script) and in Hebrew letters only**: no zh-CN, zh-TW or other gloss of any month, sefirah or name, and no meaning, virtue, psalm or domain of any of them. Unlike `mesoamerican-default`, its `method.yaml` carries no zh-CN text at all (English only), so a Chinese label of the pack is a question below, not a draft. zh-TW is generated from zh-CN by `corepack pnpm i18n:zh-tw`; nobody has read it. This section lists the pack's own spellings and **settles none of the questions**. The user-interface strings of the tab and of Settings come with the web part of the slice and are listed in a later section.

### Questions for a native reader

1. **The fourteen month names in Chinese.** The pack stores the English name (Tishri, Heshvan, Kislev, Tevet, Shevat, Adar, Adar I, Adar II, Nisan, Iyar, Sivan, Tammuz, Av, Elul) and the Hebrew letters. No standard Chinese rendering was verified. Is there a usual one for each month (one for Adar I and Adar II as well), or should zh-CN and zh-TW keep the Latin spelling, or show the Hebrew letters beside it? One name must serve both the tab and the copied Markdown.
2. **The English spellings of the months** are those of the keys in title case (Tishri, Heshvan, Tammuz); other transliterations are in common use (Tishrei, Cheshvan, Tamuz). Is this the spelling to show?
3. **The seven sefirot names** (Hesed, Gevurah, Tiferet, Netzach, Hod, Yesod, Malkhut), used only for the 49 pairings of the Omer count. No standard Chinese rendering was verified. Other spellings are in common use (Chesed, Geburah, Tiphereth, Netzah, Malchut, Malkuth). Keep Latin, add Hebrew, or give a Chinese rendering?
4. **The pairing is shown as a name** (the inner sefirah *she-be* the outer one, for example "Hesed she-be-Gevurah"), with no gloss (SPEC 12.10). How should a Chinese render write the linking word *she-be* without translating it into a meaning (leave it as it is, or a plain connecting word)?
5. **The 72 names** are shown in the Latin spelling of Agrippa's table (1651) and, in the pack, with their Hebrew letters (a three-letter root and an ending, יה or אל). Other lists spell 18 of the 72 differently (Reuchlin's list as tabulated in English Wikipedia; not shipped). Should zh-CN and zh-TW show the Latin spelling only, the Hebrew letters, or both?
6. **Names that contain a divine-name element (the endings יה and אל).** The pack stores and the tab can show 72 such strings as plain text. A reader from the tradition: is it acceptable to show them as they are, on a screen and in a copied or exported chart, or is there a custom (for example a way of writing or not writing them) that the app should follow?
7. **A tradition, not a practice.** The 72 names come from a mystical tradition, and the Omer count is a religious observance with a prescribed counting at night. The app gives no meaning to any date, count or name and does not present itself as a practice. Read the English wording of the tab (a later section) for any phrase that might read otherwise.
8. **The label of the system in Chinese.** The English name is "Hebrew date" (the tab label and the Settings legend). The pack's own name is "Hebrew date: month names, Omer pairings, the 72 names". What are the usual Chinese words for the Hebrew calendar, the count of the Omer and the sefirah, and does the word chosen name the calendar, not the people or the language?
9. **Wording that says what a row rests on** is not in the names. A table is named by its source note; the app does not call any dating "the right one". The `quinaries` school says in its own name and note that its angel dating is the pack's reading of Agrippa III.25.

### The names, as stored

Months, in the order of a leap year (a common year has Adar and no Adar I or Adar II; a leap year has Adar I and Adar II and no Adar). The month lengths are code, not data.

| Order | Key | English | Hebrew |
|---|---|---|---|
| 1 | `tishri` | Tishri | תשרי |
| 2 | `heshvan` | Heshvan | חשון |
| 3 | `kislev` | Kislev | כסלו |
| 4 | `tevet` | Tevet | טבת |
| 5 | `shevat` | Shevat | שבט |
| 6 | `adar` | Adar | אדר |
| 7 | `adar-i` | Adar I | אדר א׳ |
| 8 | `adar-ii` | Adar II | אדר ב׳ |
| 9 | `nisan` | Nisan | ניסן |
| 10 | `iyar` | Iyar | אייר |
| 11 | `sivan` | Sivan | סיון |
| 12 | `tammuz` | Tammuz | תמוז |
| 13 | `av` | Av | אב |
| 14 | `elul` | Elul | אלול |

The seven sefirot of the Omer count, in the order of the weeks and of the days of a week:

| Order | Key | English | Hebrew |
|---|---|---|---|
| 1 | `hesed` | Hesed | חסד |
| 2 | `gevurah` | Gevurah | גבורה |
| 3 | `tiferet` | Tiferet | תפארת |
| 4 | `netzach` | Netzach | נצח |
| 5 | `hod` | Hod | הוד |
| 6 | `yesod` | Yesod | יסוד |
| 7 | `malkhut` | Malkhut | מלכות |

The 49 pairings are the table of the seven by seven: the row is the week (the outer sefirah) and the column is the day of the week (the inner one), written `<inner>-she-be-<outer>`, for example `hesed-she-be-gevurah`. Day 1 of the count is 16 Nisan and day 49 is 5 Sivan.

The 72 names, in order (n is the index and the identity; the Hebrew is the three-letter root followed by the ending, read from Exodus 14:19-21; the Latin spelling is that of Agrippa's table). Three roots occur twice, so no key is made from a Hebrew name: 1 and 49 share a root, as do 11 and 17, and 14 and 55 (the full names of 11 and 17 are the same).

| n | Hebrew (root + ending) | Latin (Agrippa) | n | Hebrew (root + ending) | Latin (Agrippa) |
|---|---|---|---|---|---|
| 1 | והויה | Vehuiah | 37 | אניאל | Aniel |
| 2 | יליאל | Ieliel | 38 | חעמיה | Haamiah |
| 3 | סיטאל | Sitael | 39 | רהעאל | Rehael |
| 4 | עלמיה | Elemiah | 40 | ייזאל | Ieiazel |
| 5 | מהשיה | Mahasiah | 41 | הההאל | Hahahel |
| 6 | ללהאל | Lelahel | 42 | מיכאל | Michael |
| 7 | אכאיה | Achaiah | 43 | ווליה | Vevaliah |
| 8 | כהתאל | Cahethel | 44 | ילהיה | Ielahiah |
| 9 | הזיאל | Haziel | 45 | סאליה | Sealiah |
| 10 | אלדיה | Aladiah | 46 | עריאל | Ariel |
| 11 | לאויה | Lauiah | 47 | עשליה | Asaliah |
| 12 | ההעיה | Hahaiah | 48 | מיהאל | Mihael |
| 13 | יזלאל | Iezalel | 49 | והואל | Vehuel |
| 14 | מבהאל | Mebahel | 50 | דניאל | Daniel |
| 15 | הריאל | Hariel | 51 | החשיה | Hahasiah |
| 16 | הקמיה | Hakamiah | 52 | עממיה | Imamiah |
| 17 | לאויה | Leviah | 53 | ננאאל | Nanael |
| 18 | כליאל | Caliel | 54 | ניתאל | Nithael |
| 19 | לוויה | Leuuiah | 55 | מבהיה | Mebahiah |
| 20 | פהליה | Pahaliah | 56 | פויאל | Poiel |
| 21 | נלכאל | Nelchael | 57 | נממיה | Nemamiah |
| 22 | יייאל | Ieiaiel | 58 | יילאל | Ieialel |
| 23 | מלהאל | Melahel | 59 | הרחאל | Harahel |
| 24 | חהויה | Hahuiah | 60 | מצראל | Mizrael |
| 25 | נתהיה | Nithhaiah | 61 | ומבאל | Umabel |
| 26 | האאיה | Haaiah | 62 | יההאל | Iahhel |
| 27 | ירתאל | Ierathel | 63 | ענואל | Anauel |
| 28 | שאהיה | Seehiah | 64 | מחיאל | Mehiel |
| 29 | רייאל | Reiiel | 65 | דמביה | Damabiah |
| 30 | אומאל | Omael | 66 | מנקאל | Manakel |
| 31 | לכבאל | Lecabel | 67 | איעאל | Eiael |
| 32 | ושריה | Vasariah | 68 | חבויה | Habuiah |
| 33 | יחויה | Iehuiah | 69 | ראהאל | Roehel |
| 34 | להחיה | Lehahiah | 70 | יבמיה | Iabamiah |
| 35 | כוקיה | Chavakiah | 71 | הייאל | Haiaiel |
| 36 | מנדאל | Manadel | 72 | מומיה | Mumiah |

Table and school names (English only in the pack):

- table `months` / `default`: Month names
- table `omer` / `default`: Omer count and its 49 pairings
- table `angels` / `default`: The 72 names
- school `default`: Common (The Hebrew date of the civil day (the day begins at midnight), the Omer count from 16 Nisan, no angel dating.)
- school `quinaries`: 72 quinaries from 0 degrees Aries (a reading) (Name n for the Sun's tropical longitude in [5(n-1), 5n) degrees at the instant of birth.)

The two strings of `method.yaml` (English only; no zh-CN was written):

- `name` · **English:** Hebrew date: month names, Omer pairings, the 72 names
- `description` · **English:** The month names of the Hebrew calendar with the order of a common and of a leap year, the 49 Omer pairings, and the 72 three-letter names derived from Exodus 14:19-21, written out as data, with named conventions (day begins, angel dating). Names and conventions only; nothing is interpreted.

### What to look at

- The 14 month names, the 7 sefirot names and the 72 names in the tables above (the Hebrew letters were copied from the sources named in `ATTRIBUTION.md`; the roots are recomputed from the three verses by `packages/packs/hebrew-pack.test.ts`).
- Questions 1 to 9: for each one, keep the Latin spelling, or give the form to use.
- No P2 problem is expected in the pack (it carries names and sources only; a test scans every string with the P2 word lists), but a native reader should confirm that none of the names reads as a word with a meaning of its own in Chinese.
- Left out of the pack for lack of a confirmed source: Reuchlin's Latin spellings, a five-day-block dating of the 72 names, a nightfall reading of the day and Karaite, Samaritan or Boethusian readings of the Omer count (`ATTRIBUTION.md`).

#### zh-TW (machine converted from zh-CN, not reviewed by a native reader)

No override was added.

### MM.3b (Hebrew date): the tab and the Settings row, zh-CN and zh-TW wording for review (web part, 2026-11-25)

Written by the MM.3b web writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/charts.ts` (the tab, its three parts, the reasons and fixes and the Settings row, all under `charts.`), `{en,zh-CN}/llm.ts` (four composer descriptions), `zh-TW/charts.ts` and `zh-TW/llm.ts` (generated). The month, sefirah and name spellings on the page are the pack's own (English in Latin script, with the Hebrew letters beside them, shown as Hebrew text so they keep their own direction): only the headings, row labels, sentences and Settings texts below are translated. The three headings are the ones the core already writes in the copied Markdown (`T` and `sections()` in `packages/core/src/providers/hebrew.ts`), so the page and the copy agree; a test compares the zh-CN and zh-TW headings with the core's text.

#### Questions for a native reader

1. **The three headings, which the core chose.** 希伯来历日期 (zh-TW 希伯來曆日期) for the Hebrew date, 俄梅珥计数 (俄梅珥計數) for the Omer count and 七十二名 for "the 72 names". Is 俄梅珥 the usual rendering of Omer? Is 希伯来历 the usual name of the calendar, and does 七十二名 read as a plain heading with no more in it than the count? (It is also the label of the system in question 8 above; the tab and the Settings legend use 希伯来历日期.)
2. **闰年（13 个月） and 平年（12 个月）** (zh-TW 閏年 and 平年) for a leap year and a common year of the Hebrew calendar. Is 闰年 right for a year with a leap month, and is 平年 the word for the other?
3. **The dating sentence** (`charts.he.dating`) and the label of the choice (`charts.set.he.quinaries`, 五度格（本资料包的读法）). They say the name is given by the pack's own reading (the Sun's tropical longitude, arcs of 5 degrees from 0 degrees Aries) and that the width, the start and the order are the pack's reading, not a source's words. Does the Chinese say that, and nothing that reads as "the" tradition's rule? Is 五度格 understood?
4. **The row words**: 年型 (year type), 一日起算 and its two values 自公历午夜起算 / 自出生地的日落起算 (the day begins at civil midnight / at sunset at the birth place), 计数日 (day of the count), 配对 (pairing), 序号 and 名 (number, name). Check each; 第 {n} 天（共 49 天） and 第 {n} 名（共 72 名） for "n of 49" and "n of 72".
5. **The pairing is shown as a name with its linking word left as it is** ("Hesed she-be-Gevurah (חסד שבגבורה)"), in every language (question 4 above). Is that acceptable on the tab as well as in the copy?
6. **Hebrew letters on screen.** The tab shows each month, pairing and name with its Hebrew letters beside the Latin spelling (the 72 include names ending in יה or אל; question 6 above). Is it acceptable to show them as they are?
7. **The sentences for a chart that cannot be shown** (`charts.reason.hebrew`) and the three fix links. The first says what the sunset rule needs and what is missing, and for a day with no sunset (polar day or night, 极昼或极夜) it says there is none, that the Hebrew date cannot be taken from the sunset and that Seshatlas does not use midnight in its place. The links say "Add the time of birth", "Add the birth place" and "Use the calendar day (midnight) rule in Settings" (补上出生时间, 补上出生地, 在设置里改用公历日（午夜）规则). Read them for tone: the sentence names the fix and gives no other advice.
8. **The sentence for a date outside the supported range** names 1582-10-15 to 9999-12-31 for the date and the years 1000 to 3000 for the sunset rule and the 72 names (the numbers come from the code, not from the text).
9. **The Settings hints.** The switch hint says what happens while it is off: no tab, nothing calculated, copied, exported or sent. The day-begins hint says the sunset rule needs the time and the place of birth, that a day with no sunset is reported and midnight is not used instead, and that an export that may not carry the birth place leaves the date out. The dating hint says the one dating offered is the pack's own reading, not the rule of one tradition. Read for tone: no promise beyond what each switch does.
10. **The notes on the tab**: the withheld part (未列出：此日期以日落起算，取决于出生地点，而出生地点不在此次导出范围内。) and the approximate-time note, which appears only when the chart reads the time (the sunset rule or a dated name).

#### Strings added (key, English, 简体中文)

- `charts.tab.hebrew` · **English:** Hebrew date · **简体中文:** 希伯来历日期
- `charts.reason.hebrew` · **English:** {reason, select, birth_missing {No date of birth is recorded. Add the date of birth to see the Hebrew date; the time of day is needed only when the day begins at sunset.} birth_time_unknown {The Hebrew day is set to begin at sunset, so the time of birth is needed (exact or approximate). Seshatlas never guesses one.} longitude_missing {The Hebrew day is set to begin at sunset, which needs the birth place with its coordinates.} date_out_of_range {This date cannot be calculated: the Hebrew date is worked out for the dates {from} to {to}, and the sunset rule and the 72 names only for the years {skyFrom} to {skyTo}. Seshatlas does not guess outside them. Check the date of birth.} sunset_unavailable {There is no sunset on this day or the day before at the birth place (polar day or night), so the Hebrew date cannot be taken from the sunset. Seshatlas does not use midnight in its place.} ephemeris_unavailable {The 72 names need the position of the Sun at the time of birth, and the ephemeris could not give it. See the ephemeris status in the chart settings.} other {This chart cannot be calculated.}} · **简体中文:** {reason, select, birth_missing {没有记录出生日期。补上出生日期就能看到希伯来历日期；只有一日从日落起算时才需要时辰。} birth_time_unknown {一日设为从日落起算，所以需要出生时间（精确或大约）；Seshatlas 不会猜一个时间。} longitude_missing {一日设为从日落起算，需要带坐标的出生地点。} date_out_of_range {这个日期无法计算：希伯来历日期只推算 {from} 至 {to} 的日期，日落规则和七十二名只推算 {skyFrom} 至 {skyTo} 年，范围之外 Seshatlas 不会猜测。请检查出生日期。} sunset_unavailable {出生地在这一天或前一天没有日落（极昼或极夜），所以无法按日落推出希伯来历日期。Seshatlas 不会改用午夜。} ephemeris_unavailable {七十二名需要出生时刻太阳的位置，而星历无法给出。请在排盘设置里查看星历状态。} other {这张盘无法计算。}}
- `charts.fix.hebrew.time` · **English:** Add the time of birth · **简体中文:** 补上出生时间
- `charts.fix.hebrew.place` · **English:** Add the birth place · **简体中文:** 补上出生地
- `charts.fix.hebrew.midnight` · **English:** Use the calendar day (midnight) rule in Settings · **简体中文:** 在设置里改用公历日（午夜）规则
- `charts.set.hebrew` · **English:** Hebrew date · **简体中文:** 希伯来历日期
- `charts.set.heEnabled` · **English:** Show the Hebrew date · **简体中文:** 显示希伯来历日期
- `charts.set.heEnabledHint` · **English:** Adds a tab with the Hebrew date of a date of birth, the day of the Omer count and, if you choose a dating below, one of the 72 names. While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent. · **简体中文:** 增加一个标签页，列出出生日期的希伯来历日期、俄梅珥计数的第几天，以及（若你在下面选了对应方式）七十二名中的一个。关闭时一切照旧：不显示标签页，也不计算、复制、导出或发送任何相关内容。
- `charts.set.heSchoolHint` · **English:** A school is a ready-made set of conventions in the chart-data pack you use: where the day begins and whether one of the 72 names is dated. Any option you set below overrides it. · **简体中文:** 流派是所用资料包中一套现成的约定：一日从何时起算，以及是否对应七十二名中的一个。下面任何你设定的选项都会覆盖它。
- `charts.set.heDayBegins` · **English:** The day begins at · **简体中文:** 一日起算于
- `charts.set.heDayBeginsHint` · **English:** The calendar day (midnight) takes the Hebrew date of the civil day and reads no time or place. Sunset moves the date on at sunset at the birth place, so it needs the time and the place of birth; where the Sun does not set, the chart says so and does not use midnight instead. An export that may not carry the birth place leaves the date out. · **简体中文:** 公历日（午夜）：采用公历日的希伯来历日期，不读取时间和地点。日落：日期在出生地日落时进一日，所以需要出生时间和出生地点；当天没有日落时，这张盘会说明，而不会改用午夜。不能带出出生地点的导出会略去此日期。
- `charts.set.he.midnight` · **English:** The calendar day (midnight) · **简体中文:** 公历日（午夜）
- `charts.set.he.sunset` · **English:** Sunset at the birth place · **简体中文:** 出生地的日落
- `charts.set.heAngelDating` · **English:** Dating of the 72 names · **简体中文:** 七十二名的对应方式
- `charts.set.heAngelDatingHint` · **English:** Names one of the 72 names for the date of birth from the Sun's position at the time of birth. The only dating offered is the one the pack in use declares: it is that pack's own reading, not the rule of one tradition. It needs the time of birth, unless the name is the same for the whole day. · **简体中文:** 按出生时刻太阳的位置，为出生日期对应七十二名中的一个。唯一提供的对应方式是所用资料包所声明的那一种：它是该资料包自己的读法，不是某一传统的规则。它需要出生时间，除非整天的名都相同。
- `charts.set.he.none` · **English:** None · **简体中文:** 不对应
- `charts.set.he.quinaries` · **English:** Quinaries (the pack's reading) · **简体中文:** 五度格（本资料包的读法）
- `charts.he.date` · **English:** Hebrew date · **简体中文:** 希伯来历日期
- `charts.he.omer` · **English:** Omer count · **简体中文:** 俄梅珥计数
- `charts.he.angel` · **English:** The 72 names · **简体中文:** 七十二名
- `charts.he.year` · **English:** Year · **简体中文:** 年
- `charts.he.month` · **English:** Month · **简体中文:** 月
- `charts.he.day` · **English:** Day · **简体中文:** 日
- `charts.he.yearType` · **English:** Year type · **简体中文:** 年型
- `charts.he.leap` · **English:** Leap year (13 months) · **简体中文:** 闰年（13 个月）
- `charts.he.common` · **English:** Common year (12 months) · **简体中文:** 平年（12 个月）
- `charts.he.begins` · **English:** The day begins · **简体中文:** 一日起算
- `charts.he.atMidnight` · **English:** At civil midnight (the date is that of the civil day) · **简体中文:** 自公历午夜起算（日期即公历日的日期）
- `charts.he.atSunset` · **English:** At sunset at the birth place (the Sun's upper limb at the horizon, with refraction) · **简体中文:** 自出生地的日落起算（太阳上缘在地平线上，计入大气折射）
- `charts.he.omerDay` · **English:** Day of the count · **简体中文:** 计数日
- `charts.he.ofFortyNine` · **English:** {n} of 49 · **简体中文:** 第 {n} 天（共 49 天）
- `charts.he.pairing` · **English:** Pairing · **简体中文:** 配对
- `charts.he.omerOutside` · **English:** Not in the count (the count runs from 16 Nisan to 5 Sivan). · **简体中文:** 不在计数之内（计数自 Nisan 16 日至 Sivan 5 日）。
- `charts.he.angelNone` · **English:** Not dated: no dating is chosen. · **简体中文:** 未对应：未选择对应方式。
- `charts.he.angelTime` · **English:** Not named: the name changes within this civil day, so the time of birth is needed. · **简体中文:** 未对应：这一天内所对应的名有变化，需要出生时间。
- `charts.he.angelNumber` · **English:** Number · **简体中文:** 序号
- `charts.he.angelName` · **English:** Name · **简体中文:** 名
- `charts.he.ofSeventyTwo` · **English:** {n} of 72 · **简体中文:** 第 {n} 名（共 72 名）
- `charts.he.dating` · **English:** Dated by the pack's own reading: the Sun's tropical longitude at the time of birth, in arcs of 5 degrees from 0 degrees Aries. The width, the start and the order are the pack's reading, not a source's words. · **简体中文:** 按本资料包自己的读法对应：出生时刻太阳的回归黄经，自 0 度白羊座起每 5 度一格；宽度、起点和次序是本资料包的读法，不是任何典籍的原话。
- `charts.he.withheld` · **English:** Not shown: the date turns at sunset, which depends on the birth place, and the birth place is not part of this export. · **简体中文:** 未列出：此日期以日落起算，取决于出生地点，而出生地点不在此次导出范围内。
- `charts.he.approx` · **English:** The birth time is approximate, so a date that turns at sunset, or a name dated by the Sun's position, may be wrong. · **简体中文:** 出生时间只是大约的，所以以日落起算的日期，或按太阳位置对应的名，可能不准。
- `composer.varDesc.hebrew.date` · **English:** The Hebrew date of the birth date (year, month, day, whether the year is a leap year) and where the day begins. · **简体中文:** 出生日期的希伯来历日期（年、月、日、该年是否闰年），及一日从何时起算。
- `composer.varDesc.hebrew.omer` · **English:** The day of the Omer count, 1 to 49, with the pairing of that day, or that the date is outside the count. · **简体中文:** 俄梅珥计数的第几天（1 至 49）及当天的配对，或说明此日期不在计数之内。
- `composer.varDesc.hebrew.angel` · **English:** One of the 72 names for the birth by the dating chosen in the chart settings, or the reason there is none. · **简体中文:** 按排盘设置中所选的对应方式，为出生对应七十二名中的一个，或说明为何没有。
- `composer.varDesc.hebrew.footer` · **English:** The line that says the chart is a calculation, not an interpretation. · **简体中文:** 说明这张盘是计算结果、不是解读的那一行。

#### What to look at

- Questions 1 to 10 above; the three headings first, since the copied Markdown uses the same words.
- No string here gives a date, a count or a name a meaning: the page says what is counted and names parts only (P2). The pairing and the name are shown as names, with no gloss.
- The names of the months, the sefirot and the 72 are not translated here (questions 1 to 6 of the section above).

#### zh-TW (machine converted from zh-CN, not reviewed by a native reader)

`corepack pnpm i18n:zh-tw` converted the new strings and no override was added: OpenCC wrote 曆 (calendar) in 希伯來曆日期 and 閏年 for 闰年 itself, and the headings equal those of the core's own zh-TW text. A native reader is asked to confirm the converted Settings and reason sentences too.

## MM.4b (Western extra blocks): the names of the lots, the lot sets, the sect rules and the patterns, for a native reader (slice MM.4b, 2026-11-25)

The built-in pack `packages/packs/methods/western-astrology/` (files `lots.yaml` and `patterns.yaml`) stores **names in English only**: no zh-CN, zh-TW or other gloss of any lot, lot set, sect rule, pattern or cluster, and no meaning of any of them. The older rows of the pack (aspects, orb presets, bodies) already carry zh-CN and zh-TW names; these new rows do not, because none was verified. zh-TW is generated from zh-CN by `corepack pnpm i18n:zh-tw`; nobody has read it. This section lists the pack's own English names and **settles none of the questions**. The user-interface strings of the Western tab and of Settings come with the web part of the slice and are listed in a later section.

### Questions for a native reader

1. **The word "lot".** The pack uses "Lot" (the Greek *klēros*; "Arabic part" is the medieval name). What is the usual word for it in zh-CN and in zh-TW, in the sense of a calculated point of the chart? The name of one lot must serve the tab, the copied Markdown and the prompt variables.
2. **Lot of Fortune and Lot of Spirit.** Both are names of calculated points, not statements about anyone's fortune or spirit. Is there a usual rendering of each that reads as the name of a point, and one that does not read as a promise of luck or as a statement about a person? (The pack's P2 rule: names, never meanings.)
3. **"Lot of Fortune (same formula by day and night)".** The second Fortune row has a bracket that says which arcs it uses. It names a school (Ptolemy and Lilly), not a different lot. How should the bracket be written so that it still reads as a plain description of the arcs?
4. **The two lot sets** are named "Reversed at night (Firmicus, Valens)" and "Ptolemy and Lilly". Should the author names stay in Latin script, or be written in Chinese? Is "reversed at night" clear as the name of a set of arcs (the two arcs swap by night)?
5. **The two sect rules** are named "Sun in houses 7 to 12" and "Sun above the horizon (Ascendant test)". They decide only whether a chart counts as a day chart or a night chart for the lots. Is there a usual Chinese word for the day or night chart (*sect*), and is the phrase "Ascendant test" clear?
6. **The six pattern names:** grand trine, T-square, grand cross, yod, kite and mystic rectangle, and the cluster **stellium**. What are the usual Chinese names? "Mystic" and "yod" (from the Hebrew letter) are traditional names, not claims: is there a plain Chinese name for each that does not read as one?
7. **Declination, parallel, contraparallel and out of bounds** (the words the parallels section will use). What are the usual Chinese words? "Out of bounds" is a technical term for a declination beyond the obliquity of the ecliptic; in English it can read as a fault. Is there a neutral Chinese term that only says what is measured?
8. **Wording that says what a row rests on** is not in the names. The pack's `source` notes say that the pattern definitions and the orb of 1 degree rest on secondary sources; the app does not call any pattern or lot "the right one".

### The names, as stored

The lots (id, name; the formula is data, not a name):

| Id | English |
|---|---|
| `fortune` | Lot of Fortune |
| `fortune-fixed` | Lot of Fortune (same formula by day and night) |
| `spirit` | Lot of Spirit |

The lot sets: `reversed` (default): Reversed at night (Firmicus, Valens); `ptolemy-lilly`: Ptolemy and Lilly.

The sect rules: `sun-house` (default): Sun in houses 7 to 12; `sun-horizon`: Sun above the horizon (Ascendant test).

The patterns: `grand-trine`: grand trine; `t-square`: T-square; `grand-cross`: grand cross; `yod`: yod; `kite`: kite; `mystic-rectangle`: mystic rectangle. The cluster: `stellium`: stellium.

#### What to look at

- Questions 1 to 8 above; the lot names and the pattern names first, since the copied Markdown uses the same words.
- No name gives a lot, a pattern or a parallel a meaning: the pack stores names and formulas only (P2).
- The lots left out of the pack (Eros, Necessity, Courage, Victory, Nemesis, Marriage, Death) have no name here because no formula was confirmed.

### MM.4b (Western extra blocks): the Western tab and the Settings switches, zh-CN and zh-TW wording for review (web part, 2026-11-25)

Written by the MM.4b web writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/charts.ts` (the three sections of the Western tab under `charts.we.`, the three switches and two selects of the Settings group under `charts.set.`), `{en,zh-CN}/llm.ts` (three composer descriptions). The zh terms are the ones the core chose for the copied Markdown (阿拉伯点（Lots）, 点组, 日夜判定, 相位格局, 未搜索, 相位未启用, 赤纬平行, 越界, 反平行, 平黄赤交角（当日）, 数据包说明), so the tab and the copy use the same words. **The names of the lots, the lot sets, the sect rules and the patterns are not translated** (the pack stores English names only, see the section above): in a Chinese interface they show in English.

#### Questions for a native reader

1. **阿拉伯点（Lots）** as the heading, the switch and the first column word 点 / 点组. Is 阿拉伯点 still the word a reader expects, with "Lots" beside it, and is 点组 (the set of formulas) clear?
2. **日夜判定：日间（…）** and the select 日夜判定规则. It says which of the two the chart counts as, and by which pack rule. Is 日夜判定 clear without the word "sect"?
3. **The not-searched sentence** (`charts.we.notSearchedItem`): "相位（…）未启用，所以没有搜索。" It says plainly that the aspect is not in use, so that pattern was not looked for. Is it clear that this is not a finding?
4. **构成** (formed by) as the heading of the column that lists the aspects of a pattern, and **同在{sign}** for a stellium. Is there a plainer word?
5. **赤纬（+ 北，- 南）, 越界 and 是.** 越界 only says that the declination is larger than the mean obliquity, and the note under the table says so; the Sun is not tested. Does 越界 read as a fault in Chinese? Is there a neutral word (the question 7 of the section above)?
6. **The reasons a block cannot be shown** (`charts.we.lots.state`, `charts.we.patterns.state`, `charts.we.parallels.state`). The lots say they need the birth place and the time of birth (every lot is counted from the Ascendant); a user pack that hides the Sun, the Moon or the Ascendant gives `operand_not_shown` ("not shown in this chart, because the pack in use hides it"). Check that none of them reads as a fault of the person.
7. **数据包说明：{source}** ("Rests on: ..." in English) is the line under each block with the pack's own note. The note is the pack's English text and is shown as it is.
8. **The Settings hints** say what each block adds and, in the same sentence, "关闭时，一切照旧，排盘与原来相同" (while it is off, nothing changes and the chart is as it was). The pattern hint says the pattern names are shown as the pack writes them.
9. **One OpenCC repair is not needed here but is worth knowing:** the existing heading `charts.we.left` (这张盘没有计算的项目) is converted to 專案 in zh-TW, which means "project". It is an old string and it was left as it was, since the Western page without a block must not change; the blocks use their own heading, `charts.we.blockLeft`.

#### Strings added (key, English, 简体中文)

- `charts.we.lots` · **English:** Arabic lots · **简体中文:** 阿拉伯点（Lots）
- `charts.we.lotsCaption` · **English:** Where each lot falls · **简体中文:** 各点落在何处
- `charts.we.lotSet` · **English:** Lot set: {name} · **简体中文:** 点组：{name}
- `charts.we.lotSect` · **English:** Day or night: {chart, select, day {day} other {night}} (rule: {rule}) · **简体中文:** 日夜判定：{chart, select, day {日间} other {夜间}}（{rule}）
- `charts.we.lot` · **English:** Lot · **简体中文:** 点
- `charts.we.formula` · **English:** Formula · **简体中文:** 公式
- `charts.we.noLots` · **English:** No lot could be calculated. · **简体中文:** 没有可以算出的点。
- `charts.we.lots.state` · **English:** {reason, select, place_withheld {The lots are not shown because the birth place is not part of this export: every lot is counted from the Ascendant.} location_required {The lots need the birth place (latitude and longitude) and the time of birth, because every lot is counted from the Ascendant. Add the place to see them.} ephemeris_not_loaded {The lots need the Swiss Ephemeris, which is not running on this server.} unsupported {The ephemeris in use cannot calculate what the lots need.} operand_not_shown {A body or angle that the lots are counted from (the Sun, the Moon or the Ascendant) is not shown in this chart, because the pack in use hides it, so the lots are not calculated.} other {The lots could not be calculated for this chart.}} · **简体中文:** {reason, select, place_withheld {这次导出不含出生地点，而每个点都从上升点起算，所以不显示阿拉伯点。} location_required {阿拉伯点需要带坐标的出生地和出生时间，因为每个点都从上升点起算。请补上出生地，即可看到。} ephemeris_not_loaded {阿拉伯点需要瑞士星历，而本服务器上它没有运行。} unsupported {当前使用的星历无法计算阿拉伯点所需的天体或轴点。} operand_not_shown {阿拉伯点所依据的天体或轴点（太阳、月亮或上升点）没有在这张盘里显示，因为当前使用的数据包把它隐藏了，所以没有计算阿拉伯点。} other {这张盘的阿拉伯点无法计算。}}
- `charts.we.patterns` · **English:** Aspect patterns · **简体中文:** 相位格局
- `charts.we.patternsCaption` · **English:** Patterns found · **简体中文:** 找到的格局
- `charts.we.pattern` · **English:** Pattern · **简体中文:** 格局
- `charts.we.members` · **English:** Bodies · **简体中文:** 成员
- `charts.we.formedBy` · **English:** Formed by · **简体中文:** 构成
- `charts.we.sameSign` · **English:** All in {sign} · **简体中文:** 同在{sign}
- `charts.we.noPatterns` · **English:** No pattern was found among the bodies and aspects of this chart. · **简体中文:** 这张盘的天体和相位之间没有找到格局。
- `charts.we.notSearched` · **English:** Not searched · **简体中文:** 未搜索
- `charts.we.notSearchedItem` · **English:** {name}: {count, plural, one {the aspect {aspects} is not in use} other {the aspects {aspects} are not in use}}, so it was not searched for. · **简体中文:** {name}：{count, plural, other {相位（{aspects}）未启用，所以没有搜索。}}
- `charts.we.patterns.state` · **English:** {reason, select, ephemeris_not_loaded {The patterns need the Swiss Ephemeris, which is not running on this server.} unsupported {The ephemeris in use cannot calculate the bodies the patterns are searched among.} operand_not_shown {A body the patterns are searched among is not shown in this chart, because the pack in use hides it, so the patterns are not searched.} other {The patterns could not be searched for in this chart.}} · **简体中文:** {reason, select, ephemeris_not_loaded {相位格局需要瑞士星历，而本服务器上它没有运行。} unsupported {当前使用的星历无法计算搜索格局所需的天体。} operand_not_shown {搜索格局所需的某个天体没有在这张盘里显示，因为当前使用的数据包把它隐藏了，所以没有搜索格局。} other {这张盘的格局无法搜索。}}
- `charts.we.parallels` · **English:** Declination parallels · **简体中文:** 赤纬平行
- `charts.we.parallelsOrb` · **English:** Orb for a parallel or a contraparallel: {degree}° · **简体中文:** 平行与反平行的容许度：{degree}°
- `charts.we.obliquity` · **English:** Mean obliquity of the ecliptic on the day of birth: {degree}° · **简体中文:** 平黄赤交角（当日）：{degree}°
- `charts.we.declinations` · **English:** Declinations · **简体中文:** 各天体的赤纬
- `charts.we.declination` · **English:** Declination (+ north, - south) · **简体中文:** 赤纬（+ 北，- 南）
- `charts.we.oob` · **English:** Out of bounds · **简体中文:** 越界
- `charts.we.yes` · **English:** Yes · **简体中文:** 是
- `charts.we.oobNote` · **English:** Out of bounds means that the declination is larger than the mean obliquity above. The Sun is not tested. · **简体中文:** 越界指赤纬大于上面的平黄赤交角；太阳不参与此项检验。
- `charts.we.pairs` · **English:** Bodies in parallel or contraparallel · **简体中文:** 平行或反平行的天体对
- `charts.we.kind` · **English:** Kind · **简体中文:** 类型
- `charts.we.kind.parallel` · **English:** Parallel · **简体中文:** 平行
- `charts.we.kind.contraparallel` · **English:** Contraparallel · **简体中文:** 反平行
- `charts.we.noPairs` · **English:** No two bodies are in parallel or contraparallel within the orb. · **简体中文:** 在容许度内，没有两个天体处于平行或反平行。
- `charts.we.parallels.state` · **English:** {reason, select, ephemeris_not_loaded {The declinations need the Swiss Ephemeris, which is not running on this server.} unsupported {The ephemeris in use cannot calculate the declinations.} operand_not_shown {A body the declinations are taken for is not shown in this chart, because the pack in use hides it.} other {The declinations could not be calculated for this chart.}} · **简体中文:** {reason, select, ephemeris_not_loaded {赤纬需要瑞士星历，而本服务器上它没有运行。} unsupported {当前使用的星历无法计算赤纬。} operand_not_shown {计算赤纬所需的某个天体没有在这张盘里显示，因为当前使用的数据包把它隐藏了。} other {这张盘的赤纬无法计算。}}
- `charts.we.restsOn` · **English:** Rests on: {source} · **简体中文:** 数据包说明：{source}
- `charts.we.blockLeft` · **English:** Left out of this block · **简体中文:** 这一块没有计算的内容
- `charts.set.lots` · **English:** Arabic lots · **简体中文:** 阿拉伯点（Lots）
- `charts.set.lotsHint` · **English:** Adds a table of lots to the Western tab: points counted from the Ascendant and two bodies by the formulas of the pack in use. It needs the birth place and the time of birth. While it is off, nothing changes and the chart is as it was. · **简体中文:** 在西方本命盘页加一张阿拉伯点表：按当前资料包的公式，从上升点和两个天体算出的点。需要出生地和出生时间。关闭时，一切照旧，排盘与原来相同。
- `charts.set.lotSet` · **English:** Lot set · **简体中文:** 点组
- `charts.set.lotSetHint` · **English:** Which formulas the lots use. The pack in use lists the sets it holds; the source of the one you choose is shown here. · **简体中文:** 阿拉伯点用哪一组公式。当前使用的资料包列出它有的点组；选中的那一组的来源显示在这里。
- `charts.set.sectRule` · **English:** Day or night rule · **简体中文:** 日夜判定规则
- `charts.set.sectRuleHint` · **English:** How a chart is counted as a day chart or a night chart; by night some lots swap their two arcs. The pack in use lists the rules it holds; the source of the one you choose is shown here. · **简体中文:** 怎样把一张盘算作日间盘或夜间盘；夜间有些点会把两段弧互换。当前使用的资料包列出它有的规则；选中的那一条的来源显示在这里。
- `charts.set.packDefaultUnset` · **English:** Not set (the pack’s default) · **简体中文:** 未设置（用资料包的默认）
- `charts.set.patterns` · **English:** Aspect patterns · **简体中文:** 相位格局
- `charts.set.patternsHint` · **English:** Adds a list of the patterns the pack in use defines (grand trine, T-square, stellium and so on) among the natal bodies. Geometry only. While it is off, nothing changes and the chart is as it was. · **简体中文:** 在本命天体之间，列出当前资料包定义的相位格局（格局名称照资料包所写，不翻译）。只是几何。关闭时，一切照旧，排盘与原来相同。
- `charts.set.parallels` · **English:** Declination parallels · **简体中文:** 赤纬平行
- `charts.set.parallelsHint` · **English:** Adds the declination of each planet, the bodies that are out of bounds, and the pairs in parallel or contraparallel within the pack’s orb. While it is off, nothing changes and the chart is as it was. · **简体中文:** 加上各行星的赤纬、越界的天体，以及在资料包容许度内平行或反平行的天体对。关闭时，一切照旧，排盘与原来相同。
- `composer.varDesc.western.lots` · **English:** The Arabic lots of the natal chart: each lot’s formula, sign, degrees and house, with the lot set and the day or night rule used. · **简体中文:** 本命盘的阿拉伯点：每个点的公式、星座、度数和宫位，以及所用的点组和日夜判定规则。
- `composer.varDesc.western.patterns` · **English:** The aspect patterns found among the natal bodies, with their bodies and aspects, and the patterns not searched for. · **简体中文:** 本命天体之间找到的相位格局及其天体和相位，以及未搜索的格局。
- `composer.varDesc.western.parallels` · **English:** The declination of each natal planet, those out of bounds, and the pairs in parallel or contraparallel. · **简体中文:** 本命各行星的赤纬、越界的天体，以及平行或反平行的天体对。
- `charts.we.leftItem (one reason added)` · **English:** {name}: {reason, select, needs_data_files {needs the optional Swiss Ephemeris data file seas_18.se1 (see the chart settings)} unsupported {the ephemeris in use cannot calculate it} ephemeris_not_loaded {the Swiss Ephemeris is not running} location_required {needs the birth place} operand_not_shown {a body or angle it is counted from is not shown in this chart} out_of_range {the date is outside the range of the ephemeris} other {could not be calculated}} · **简体中文:** {name}：{reason, select, needs_data_files {需要可选的瑞士星历数据文件 seas_18.se1（见排盘设置）} unsupported {当前使用的星历无法计算} ephemeris_not_loaded {瑞士星历没有运行} location_required {需要出生地} operand_not_shown {所需的天体或轴点在这张盘里没有显示} out_of_range {日期超出星历范围} other {无法计算}}
- `composer.varReason (one reason added: block_off)` · **English:** … block_off {this block is switched off in Settings, Charts, Western chart.} … · **简体中文:** … block_off {这一块在“设置”→“排盘”→“西方星盘”里是关闭的。} …

#### What to look at

- Questions 1 to 9 above; the headings and the not-searched sentence first, since the copied Markdown uses the same words.
- No string here gives a lot, a pattern or a parallel a meaning, a strength or a verdict: the page names, counts and measures (P2). The words "rule held" are not used: SPEC 12.4 does not use them for the blocks, and the core's Markdown does not either.
- The `charts.we.leftItem` sentence got one more reason (`operand_not_shown`) and the composer's `composer.varReason` one more (`block_off`, a block variable whose option is off); no existing reason changed.

#### zh-TW (machine converted from zh-CN, not reviewed by a native reader)

`corepack pnpm i18n:zh-tw` converted the new strings and no override was added: OpenCC wrote 未搜尋, 相位未啟用, 點組, 赤緯平行, 資料包說明 and 平黃赤交角（當日） itself, the same words as the core's own zh-TW text. One zh-CN string was reworded so that OpenCC would not write 專案 for 项目 (a sentence now says 天体或轴点). A native reader is asked to confirm the converted Settings and reason sentences too.

## Glyph sets of the Mesoamerican tab: the one text that no catalogue translates (core and assets part, 2026-11-25)

Written by the glyph core writer. A glyph set's `name`, `licence` and `attribution` are plain text in its `set.yaml` (one language, no locale map), and the page shows them as written under the Tzolk'in table and in the set choice. The user-interface labels of the choice (written by the web part) are listed in the web part's own section, once it lands. The built-in set says, in `apps/web/static/glyphs/mesoamerican-daysign/set.yaml`:

- `name` · **English:** Maya day signs (Wikimedia Commons, public domain)
- `attribution` · **English:** Drawings by Ekwoman on Wikimedia Commons.

#### Question for a native reader (and the owner)

1. The set's `name` and `attribution` stay in English in every interface language, because a manifest has no per-language text. Is that acceptable for the built-in set, or should the page show a translated name for the built-in set only (a catalogue string keyed by the set id), while a person's own sets keep the text they wrote? The two lines above would then need zh-CN and zh-TW wording.

## Glyph sets of the Mesoamerican tab: the interface strings (web part, 2026-11-25)

Written by the glyph web writer. The credit line under the Tzolk'in table puts together the set's own `name`, `licence` and `attribution` (plain text from its `set.yaml`, shown as written; see the section above) and the words below. A trailing full stop of a name or a licence is dropped so the line does not double it. The line follows the chart language, like the rest of the tab; the settings strings follow the interface language.

- `charts.mm.glyphs` · **English:** Glyphs: {name}. {licence}. {attribution} · **简体中文:** 日符图形：{name}。{licence}。{attribution}
- `charts.mm.glyphsPlain` (a set that gives no credit) · **English:** Glyphs: {name}. {licence}. · **简体中文:** 日符图形：{name}。{licence}。
- `charts.set.mmGlyphs` (label of the choice) · **English:** Day-sign glyphs · **简体中文:** 日符图形
- `charts.set.mmGlyphsHint` · **English:** Your own sets go in the data folder, in a folder named glyph-sets: see the Glyph sets guide. Display only: it changes no calculation. · **简体中文:** 你自己的图集放在数据文件夹下、名为 glyph-sets 的文件夹中：见“Glyph sets”指南。仅影响显示，不改变任何计算。
- `charts.set.mmGlyphBuiltin` · **English:** Built-in set (Wikimedia Commons, public domain) · **简体中文:** 内置图集（维基共享资源，公有领域）
- `charts.set.mmGlyphNone` · **English:** No glyphs · **简体中文:** 不显示图形
- `charts.set.mmGlyphLocal` (one of the person's own sets) · **English:** {name} ({licence}) · **简体中文:** {name}（{licence}）
- `charts.set.mmGlyphGone` (the stored set is no longer in the data folder) · **English:** Not found (the set was removed) · **简体中文:** 找不到（该图集已被移除）

#### Questions for a native reader

1. 图形 / 图集 for "glyph" and "set of glyphs": the pictures are drawings of the day signs (日符), not letters, so 图形 was chosen over 字形. Is 日符图形 clear, or is 日符图案 / 日符图样 better?
2. The hint names the guide as "Glyph sets" in English, because the guide is an English file in the project's `docs/` and the app carries no link to it. Should the zh-CN sentence name the guide in Chinese anyway?
3. 内置图集 (built-in set) and 维基共享资源 (Wikimedia Commons): is 维基共享资源 the usual Chinese name, or should the line say 维基共享资源 (Wikimedia Commons) in both languages?

#### zh-TW (machine converted from zh-CN, not reviewed by a native reader)

`corepack pnpm i18n:zh-tw` converted the new strings and no override was added. The hint is worded with 下 (not 里) so OpenCC does not leave 里 for 裡: 你自己的圖集放在資料目錄下、名為 glyph-sets 的資料夾中. 內建圖集 is OpenCC's word for 内置图集.

## MM.4a (Western timing): the names of the two rulership sets and the two year lengths, for a native reader (slice MM.4a, core and pack part, 2026-11-25)

The built-in pack `packages/packs/methods/western-astrology/` (files `rulerships.yaml` and `year-lengths.yaml`) carries a name in English, zh-CN and zh-TW for each of its four new rows. The zh names below are **drafts written with the pack**; nobody has read them, and zh-TW was written beside zh-CN by hand, not generated. This section lists them and **settles none of the questions**. The pack stores names only: no meaning of any ruler, set or year length. The user-interface strings of the timing view come with the web part of the slice and are listed in a later section.

### Questions for a native reader

1. **Rulership set.** The pack's word is "rulers" (the planet that rules a sign, one planet for each of the twelve signs); the draft zh word is 守护星 (zh-CN) and 守護星 (zh-TW). Is 守护星 the usual word for the planet of a sign in the sense of its domicile (the English "domicile ruler" or "dispositor"), or is another word (主星, 主宰星, 守护行星) the more usual one? It must read as the name of a table, not as a statement that a planet protects anyone.
2. **Traditional and modern.** The two sets are named 传统守护星 / 傳統守護星 ("Traditional rulers (domicile)": Saturn, Jupiter and Mars rule Aquarius, Pisces and Scorpio) and 现代守护星 / 現代守護星 ("Modern rulers (Uranus, Neptune and Pluto added)": Uranus, Neptune and Pluto take those three signs). The English names carry a bracket that the draft zh names leave out. Should the zh names keep a bracket (传统守护星（本垣）?), and is 本垣 (domicile) a term a reader of the tab knows?
3. **The year lengths.** The two rows are named "Tropical year (365.2422 days)" and "Julian year (365.25 days)"; the draft zh names are 回归年（365.2422 日）and 儒略年（365.25 日）(zh-TW 回歸年, 儒略年). Are 回归年 (the tropical year, equinox to equinox) and 儒略年 the usual words, and is 日 or 天 the better unit word in a name that sits in a drop-down list?
4. **"a day for a year".** The option that picks a year length is described, in English, as the length that one year of life stands for in a secondary progression. How is that said plainly in Chinese without the words 推运 or 预测? (The pack's P2 rule: a calculation, never a forecast.)
5. **Wording that says what a row rests on** is not in the names. The `source` notes are in English only; the note of `modern` says that the origin of the set was not traced, and the note of `julian` says that no source read says a progression uses it. The app does not call either row "the right one".

### The names, as stored

| Table | Id | English | zh-CN (draft) | zh-TW (draft) |
|---|---|---|---|---|
| rulerships | `traditional` (default) | Traditional rulers (domicile) | 传统守护星 | 傳統守護星 |
| rulerships | `modern` | Modern rulers (Uranus, Neptune and Pluto added) | 现代守护星 | 現代守護星 |
| year-lengths | `tropical` (default) | Tropical year (365.2422 days) | 回归年（365.2422 日） | 回歸年（365.2422 日） |
| year-lengths | `julian` | Julian year (365.25 days) | 儒略年（365.25 日） | 儒略年（365.25 日） |

#### What to look at

- Questions 1 to 4 above; the four names first, since the Settings drop-downs, the timing view and its copied text use the same words.
- No name gives a ruler, a set or a year length a meaning: the pack stores names and numbers only (P2).

## MM.4a (Western timing): the interface strings of the Timing panel and its settings, for a native reader (web part, 2026-11-25)

Written by the web writer of slice MM.4a. The Timing panel (Western tab) and the "Western timing" group of the Charts settings use the strings below. The result of a calculation is written in the chart language (the same words as the Markdown the core renders); the form, the typed states and the settings follow the interface language. The zh-CN words are **drafts**; nobody has read them. This section settles none of the questions. The pack's own names (the two rulership sets, the two year lengths) are in the section above.

### Terms used (core and web use the same word)

| English | zh-CN (draft) | zh-TW (generated) |
|---|---|---|
| Timing (the panel's title) | 时间推算 | 時間推算 |
| Technique | 技法 | 技法 |
| Solar return / Lunar return / Planetary return | 太阳回归 / 月亮回归 / 行星回归 | 太陽回歸 / 月亮回歸 / 行星回歸 |
| Secondary progression | 次限推运 | 次限推運 |
| Solar arc | 太阳弧 | 太陽弧 |
| Profection | 西方小限 | 西方小限 |
| Rulership set (the ruler of each sign) | 守护星体系 | 守護星體系 |
| Year length | 年长（设置里：推运年长） | 年長 |
| Geocentric crossings | 地心黄经重合点 | 地心黃經重合點 |
| Crossing number (the n-th listed crossing) | 重合点序号 | 重合點序號 |
| Compute | 计算 | 計算 |
| True arc / Naibod arc | 真弧 / Naibod 弧 | 真弧 / Naibod 弧 |

### The strings (interface and typed states)

- `charts.timing.lead` · **English:** A return, a progression, a solar arc or a profection, calculated from the birth data for a year or a date typed here. It is computed only when Compute is pressed, shown on this page alone, and never saved, copied, exported or sent. · **简体中文:** 由出生数据为在此输入的年份或日期推算回归、推运、太阳弧或小限。只在按下“计算”时才算，只显示在本页，不保存、不复制、不导出、不发送。
- `charts.timing.targetHint` · **English:** A year (2026) or a date (2026-06-15). The Moon needs a date. There is no default. · **简体中文:** 填年份（2026）或日期（2026-06-15）。月亮需要日期。没有默认值。
- `charts.timing.placeHint` · **English:** Decimal degrees, north and east positive. Leave both blank for the birth place. · **简体中文:** 十进制度数，北纬、东经为正。两栏都留空则用出生地。
- `charts.timing.reason` (one sentence for each typed state):
  - `target_required` · **English:** No target was typed. Type a year or a date: there is no default. · **简体中文:** 没有输入目标。请填一个年份或日期：没有默认值。
  - `target_moon` (a lunar return typed with a year) · **English:** The lunar return needs a date, not a year, because a year holds about thirteen returns. · **简体中文:** 月亮回归需要日期，不能只填年份，因为一年有大约十三次回归。
  - `return_not_found` · **English:** No crossing of that longitude was found in the calendar year typed, in the birth zone. The search is not widened to another year. · **简体中文:** 在所填的日历年内（按出生地时区）没有找到该黄经的交点。搜索范围不扩大到别的年份。
  - `longitude_missing` · **English:** Houses and angles need a place. The birth has none: add the birth place with its coordinates, or type a latitude and a longitude above. · **简体中文:** 宫位和轴点需要一个地点。出生没有地点：补上带坐标的出生地，或在上面填纬度和经度。
  - `date_out_of_range` · **English:** A date is outside the years 1000 to 3000, or the target is earlier than the birth. Check the target and the birth data. · **简体中文:** 日期超出 1000 至 3000 年，或目标早于出生。请检查目标和出生数据。
  - `option_invalid` · **English:** A value is not valid: the target is a year such as 2026 or a date such as 2026-06-15, and the chart settings and the timing settings name rows of the pack in use. Check them. · **简体中文:** 有一项取值无效：目标应为年份（如 2026）或日期（如 2026-06-15），排盘设置和时间推算设置须指向所用资料包里的行。请检查。
  - `ephemeris_unavailable` · **English:** This timing chart needs the Swiss Ephemeris, which is not running on this server. Seshatlas does not draw a different chart under the same name: see the ephemeris status in the chart settings. · **简体中文:** 这张时间推算盘需要瑞士星历，而本服务器没有运行它。Seshatlas 不用另一种盘冒充同名的盘：请在排盘设置里查看星历状态。
  - the sentences for `birth_missing`, `birth_time_unknown`, `chart_data_invalid` and `other` follow the chart tabs' own wording.
- The lines of an answer (chart language): `charts.timing.passLine` · **English:** Crossing {n}: {moment}, retrograde (chosen) · **简体中文:** 第 {n} 次：{moment}，逆行（所选）; `charts.timing.arc` · **English:** Arc: {degrees}° (true: the progressed Sun minus the natal Sun) · **简体中文:** 弧：{degrees}°（真弧：推运太阳减本命太阳）; `charts.timing.age` · **English:** Age (completed birthdays): {age} · **简体中文:** 已满的生日数：{age}; `charts.timing.castAt` · **English:** The chart is cast for the moment above at the place. · **简体中文:** 星盘为上述时刻在该地点所起。
- The table captions of an answer: `charts.timing.bodies` · **English:** Planets of this chart · **简体中文:** 本盘的天体; `charts.timing.aspects` · **English:** Aspects in this chart · **简体中文:** 本盘的相位 (a return chart is not a natal chart, so the natal captions are not reused).
- The settings: `charts.set.westernTiming` · **English:** Western timing · **简体中文:** 西方时间推算; `charts.set.wtEnabled` · **English:** Show the timing panel on the Western tab · **简体中文:** 在西方标签页显示时间推算面板; `charts.set.wtEnabledHint` and the hints of the three choices (`wtSolarArc`, `wtYearLength`, `wtRulers`) are in `apps/web/src/lib/i18n/{en,zh-CN}/charts.ts`.

### Questions for a native reader

1. **Title of the panel.** 时间推算 ("timing calculation") was chosen because 预测 (forecast) and 择时 (election) say more than the panel does. Is 时间推算 clear, or is 时序推算 / 周期推算 better?
2. **回归 for "return".** 太阳回归 / 月亮回归 / 行星回归: is 回归 the usual word in Chinese astrology writing for the solar return (as opposed to 返照), and is 行星回归 understood as "a planet returns to its own natal longitude"?
3. **推运 and 西方小限.** 次限推运 for "secondary progression". The first draft used 小限 for "profection", the same word the 紫微 section uses for a different method (小限 as an age period, see `learn.zw.layer.*`). On 2026-11-26 the owner chose to disambiguate it: the Western technique is now 西方小限 (a draft of mine). Is 西方小限 clear, or is 流年星座 / 年度小限 better?
4. **重合点 for "crossing".** The first draft said 交点 (地心黄经交点, 交点序号), which is also the word for the lunar nodes (月交点). On 2026-11-26 the owner chose to disambiguate it: it is now 重合点 (地心黄经重合点, 重合点序号), a draft of mine, not a native reader's word (交会点 was tried first and fails the P2 lint, which matches 会). Is 重合点 clear, or is 相遇点 / 经过点 better?
5. **"Not widened".** The sentence for `return_not_found` says the search is not widened to another year (搜索范围不扩大到别的年份). Is it plain, and does it avoid reading as a suggestion?
6. **Chinese lint.** The sentences avoid 会, a word on the P2 lint's list: a refusal is written 不用 or 不扩大, never 不会. Do they still read naturally?

#### zh-TW (machine converted from zh-CN, not reviewed by a native reader)

`corepack pnpm i18n:zh-tw` converted the new strings and no override was added.

## MM.4b fixed stars: the names of the sixteen stars, the two star sets and the block title, for a native reader (slice MM.4b fixed stars, core and pack part, 2026-11-26)

The built-in pack `packages/packs/methods/western-astrology/` gains `fixed-stars.yaml` with a name for each of sixteen stars in **English, zh-CN and zh-TW**, a name for the orb row and for the two star sets, and the core render writes a section of the copied Markdown (the heading, the star set, the orbs by class and a table). **Every Chinese string below is a draft by the writer, not a native reader's word, and nothing here is settled.** zh-TW was typed beside zh-CN in the pack file (it is not machine converted from the render). The names are names only: the pack and the section say nothing of what a star means (P2), and the Chinese lint rejects 会 anywhere (a refusal is written 不用 or 没有, never 不会). Only one star name was checked against a source: 轸宿三 for Algorab (δ Corvi) against the English Wikipedia article "Corvus in Chinese astronomy", which is secondary; the other fifteen are the usual traditional asterism names as the writer knows them, not checked against a table.

### Questions for a native reader

1. **Which kind of name.** Western astrology written in Chinese uses both the traditional asterism names (轩辕十四 for Regulus, 心宿二 for Antares) and transliterations (勒古勒斯, 安塔瑞斯). The draft uses the traditional names throughout. Is that what a reader of a Western chart expects, or should the transliteration stand beside it? Would a reader know 毕宿五, 轩辕十四, 心宿二 and 北落师门 as the four royal stars?
2. **The block title and its words.** 恒星 (zh-CN) / 恆星 (zh-TW) for "Fixed stars" is the heading, and also the column head for "Star". Is 恒星 right, or is 固定星 / 定星 the word in a Western-astrology book? The other terms of the section: 恒星组 / 恆星組 ("Star set"), 黄纬 / 黃緯 ("Latitude"), 星等（V） ("Magnitude (V)", the V band of the star file), 星等级 / 星等級 ("Class", the pack's own class 1 to 4), 黄经差 / 黃經差 ("Difference": the body's longitude minus the star's, with a sign), 容许度（按星等级） / 容許度（按星等級） ("Orb by magnitude class"). Do 星等（V） and 星等级 read as two different things (the magnitude, and the class the pack gives it)?
3. **The two set names.** `royal`: 四大王星（罗布森 1923） ("Royal stars (Robson 1923)"). Is 四大王星 the usual name of the four royal stars, or is 四大皇家恒星 / 四大王者之星 better? `behenian`: 贝赫尼恒星（阿格里帕 1651） ("Behenian stars (Agrippa 1651)"): 贝赫尼 is a transliteration the writer made up from the English; is there a usual Chinese name for the Behenian stars?
4. **The orb row.** 罗布森（1923），按星等级 ("Robson (1923), by magnitude class"): Robson is the astrologer Vivian Robson; is 罗布森 the usual rendering?
5. **Alcyone and the Pleiades.** The Behenian set names the Pleiades; the pack carries them by Alcyone (昴宿六, in the Pleiades 昴星团). Is the bracket clear?
6. **Reasons.** The block reuses the chart's existing reasons (the ephemeris data files are needed; this ephemeris backend does not support it; the Swiss Ephemeris could not be loaded). They are already in the chart's zh render; none was added.

### The names, as stored (id, English, zh-CN, zh-TW)

| Id | English | zh-CN | zh-TW |
|---|---|---|---|
| `aldebaran` | Aldebaran | 毕宿五 | 畢宿五 |
| `regulus` | Regulus | 轩辕十四 | 軒轅十四 |
| `antares` | Antares | 心宿二 | 心宿二 |
| `fomalhaut` | Fomalhaut | 北落师门 | 北落師門 |
| `algol` | Algol | 大陵五 | 大陵五 |
| `alcyone` | Alcyone (Pleiades) | 昴宿六（昴星团） | 昴宿六（昴星團） |
| `capella` | Capella | 五车二 | 五車二 |
| `sirius` | Sirius | 天狼星 | 天狼星 |
| `procyon` | Procyon | 南河三 | 南河三 |
| `alkaid` | Alkaid | 摇光 | 搖光 |
| `algorab` | Algorab | 轸宿三 | 軫宿三 |
| `spica` | Spica | 角宿一 | 角宿一 |
| `arcturus` | Arcturus | 大角星 | 大角星 |
| `alphecca` | Alphecca | 贯索四 | 貫索四 |
| `vega` | Vega | 织女一 | 織女一 |
| `deneb-algedi` | Deneb Algedi | 垒壁阵四 | 壘壁陣四 |

The star sets: `royal` (default): Royal stars (Robson 1923) / 四大王星（罗布森 1923） / 四大王星（羅布森 1923); `behenian`: Behenian stars (Agrippa 1651) / 贝赫尼恒星（阿格里帕 1651） / 貝赫尼恆星（阿格里帕 1651). The orb row `robson-1923`: Robson (1923), by magnitude class / 罗布森（1923），按星等级 / 羅布森（1923），按星等級.

The section of the chart (core Markdown, zh-CN; zh-TW in Traditional characters): heading `### 恒星`; bullets `恒星组: …` and `容许度（按星等级）: 1: 7.50°, 2: 5.50°, 3: 3.67°, 4: 1.50°`; table head `恒星 | 星座 | 黄经 | 黄纬 | 星等（V） | 星等级 | 天体 | 黄经差`; an empty result reads `（无）`; a block that cannot be computed reads `未计算 (…reason…)`. The web tab and the Settings switch come with the web part and are listed in a later section.

#### What to look at

- Questions 1 to 3 first: the star names and the heading appear in the copied Markdown and in the prompt variable `{{western.fixed_stars}}` (the variable is added with the server part).
- No name gives a star or a conjunction a meaning: the pack stores names, a V magnitude, a class and a library name string only.

### MM.4b fixed stars: the Western tab, the Settings switch and the status line, zh-CN and zh-TW wording for review (web part, 2026-11-26)

Written by the MM.4b fixed-stars web writer. Files: `apps/web/src/lib/i18n/{en,zh-CN}/charts.ts` (the block of the Western tab under `charts.we.`, the switch and the select of the Settings group under `charts.set.`, the status line under `charts.eph.`) and `{en,zh-CN}/llm.ts` (one composer description). The terms are the ones the core chose for the copied Markdown (恒星, 恒星组, 黄纬, 星等（V）, 星等级, 黄经差, 容许度（按星等级）, 数据包说明), so the tab and the copy use the same words. The star names, the star set names and the title of the block come from the pack, not from these catalogs. zh-TW is generated from zh-CN by `corepack pnpm i18n:zh-tw`; nobody has read it. **Every Chinese string below is a draft, not a native reader's word, and nothing here is settled.** No string says what a star means, and none holds 会 (a refusal is written 不用 or 没有).

#### Questions for a native reader

1. **恒星文件 for the file `sefstars.txt`.** The status line and the reason sentence call it 恒星文件 (zh-TW 恆星檔案). Is there a clearer word than 恒星 here, given that 恒星黄道 (the sidereal zodiac) uses the same two characters in another sense? The reason sentence for an unsupported chart says the stars are calculated only with the Swiss Ephemeris and the tropical zodiac ("恒星只用瑞士星历和回归黄道计算，而这张盘用的是别的星历或恒星黄道"): does it read clearly, or should the sidereal zodiac be written 恒星制黄道?
2. **黄经差（天体减恒星）** as the column head. The core Markdown has only 黄经差; the tab adds the bracket to say which way the sign goes (the body's longitude minus the star's, so a body ahead of the star in the order of the signs has a plus). Is the bracket plain enough, or does 天体减恒星 read as a calculation of the reader's own?
3. **容许度（按星等级，{row}）：…** The line names the orb row by its id (for example `robson-1923`), as the payload carries no name for it. Is an id in a Chinese sentence acceptable, or should the name of the row be shown in its place?
4. **The empty sentence** (`charts.we.noStars`): "在容许度内，这一组恒星没有与任何天体合相。" It says plainly that nothing was found within the orbs, and nothing else. Is it clear that this is not a finding about the person?
5. **The needs-data reason** (`charts.we.stars.state`, `needs_data_files`): "没有安装恒星文件：请把 sefstars.txt 放进本服务器数据文件夹里的 ephemeris/ 文件夹，然后重启服务器。" The same words as the data-files paragraph above it in the Settings (数据文件夹里的 ephemeris/ 文件夹). Check the three other reasons (unsupported, ephemeris_not_loaded, other) read as a fact about the server and not as a fault of the person.
6. **The Settings hint** ends with the same sentence as the other three blocks ("关闭时，一切照旧，排盘与原来相同") and says what the block needs (恒星文件、瑞士星历和回归黄道) and that it gives only positions and orbs ("只有位置和容许度").

#### Strings added (key, English, 简体中文)

- `charts.we.stars` · **English:** Fixed stars · **简体中文:** 恒星
- `charts.we.starsCaption` · **English:** Bodies in conjunction with a star · **简体中文:** 与恒星合相的天体
- `charts.we.starSet` · **English:** Star set: {name} · **简体中文:** 恒星组：{name}
- `charts.we.starOrbs` · **English:** Orb by magnitude class (row {row}): {orbs} · **简体中文:** 容许度（按星等级，{row}）：{orbs}
- `charts.we.star` · **English:** Star · **简体中文:** 恒星
- `charts.we.latitude` · **English:** Latitude · **简体中文:** 黄纬
- `charts.we.magnitude` · **English:** Magnitude (V) · **简体中文:** 星等（V）
- `charts.we.magClass` · **English:** Magnitude class · **简体中文:** 星等级
- `charts.we.difference` · **English:** Difference (body minus star) · **简体中文:** 黄经差（天体减恒星）
- `charts.we.noStars` · **English:** No body is in conjunction with a star of this set within the orbs. · **简体中文:** 在容许度内，这一组恒星没有与任何天体合相。
- `charts.we.stars.state` · **English:** {reason, select, needs_data_files {The fixed-star file is not installed: put sefstars.txt in the ephemeris/ folder inside this server’s data folder, then restart the server.} unsupported {The fixed stars are calculated only with the Swiss Ephemeris and the tropical zodiac; this chart uses another ephemeris or a sidereal zodiac.} ephemeris_not_loaded {The fixed stars need the Swiss Ephemeris, which is not running on this server.} other {The fixed stars could not be calculated for this chart.}} · **简体中文:** {reason, select, needs_data_files {没有安装恒星文件：请把 sefstars.txt 放进本服务器数据文件夹里的 ephemeris/ 文件夹，然后重启服务器。} unsupported {恒星只用瑞士星历和回归黄道计算，而这张盘用的是别的星历或恒星黄道。} ephemeris_not_loaded {恒星需要瑞士星历，而本服务器上它没有运行。} other {这张盘的恒星无法计算。}}
- `charts.set.fixedStars` · **English:** Fixed stars · **简体中文:** 恒星
- `charts.set.fixedStarsHint` · **English:** Adds a table of the bodies that are in conjunction with a star of the chosen star set, within the orb of the star’s magnitude class. It needs the fixed-star file, the Swiss Ephemeris and the tropical zodiac. Positions and orbs only. While it is off, nothing changes and the chart is as it was. · **简体中文:** 加一张表，列出与所选恒星组中某颗恒星合相的天体，容许度按该恒星的星等级。需要恒星文件、瑞士星历和回归黄道。只有位置和容许度。关闭时，一切照旧，排盘与原来相同。
- `charts.set.starSet` · **English:** Star set · **简体中文:** 恒星组
- `charts.set.starSetHint` · **English:** Which stars are looked for. The pack in use lists the sets it holds; the source of the one you choose is shown here. · **简体中文:** 要查找哪些恒星。当前使用的资料包列出它有的恒星组；选中的那一组的来源显示在这里。
- `charts.eph.starFile` · **English:** The fixed-star file (sefstars.txt) is present: {source, select, bundled {it ships with the server} other {it is from your data folder}}. · **简体中文:** 恒星文件（sefstars.txt）已就绪：{source, select, bundled {随服务器附带} other {来自你的数据文件夹}}。
- `charts.eph.starFileNone` · **English:** The fixed-star file (sefstars.txt) is not installed, so the fixed stars cannot be calculated. To add it, put it in the ephemeris/ folder inside this server’s data folder and restart the server. · **简体中文:** 没有安装恒星文件（sefstars.txt），所以无法计算恒星。要添加它，请放进本服务器数据文件夹里的 ephemeris/ 文件夹，然后重启服务器。
- `composer.varDesc.western.fixed_stars` · **English:** The fixed stars in conjunction with a natal body: each star’s position and magnitude, the body and the orb, with the star set and the orbs used. · **简体中文:** 与本命天体合相的恒星：每颗恒星的位置和星等、天体和容许度，以及所用的恒星组和容许度。

The column heads already in the catalog and reused by the block: `charts.we.sign` (星座), `charts.we.degree` (星座内度数), `charts.we.body` (天体), `charts.we.orb` (容许度) and the heading of the left-out list `charts.we.blockLeft` (这一块没有计算的内容). The star names are the pack's (see the section above).

## MM.6 Human Design: every Chinese string the web will need, as a to-do for a native reader (slice MM.6, pack and docs part, 2026-11-26)

Written by the MM.6 pack-and-docs writer from `docs/handoffs/mm-6-status.md` section 9. **Nothing below is written in Chinese yet and nothing is settled:** each row is a string that the web writer must add to both `en` and `zh-CN` (and `zh-TW` by `corepack pnpm i18n:zh-tw`), and a native reader should give or check the Chinese word. The pack (`packages/packs/methods/human-design-default/`) holds ids and numbers only, so it holds no string to translate and no name: the ids (`centre-1`, `type-3`, `authority-2`, `angle-1`, `definition-1`, a gate number, a channel `11-56`, a profile `1/3`) stay as they are in every language. No string may say what a gate, line, channel, centre, type, authority, profile, angle or cross means (P2), and none may use the words "Rave", "bodygraph" or "incarnation" (marks or claimed works of the rights holder) or the tradition's own words for a centre, type or authority. The Chinese lint refuses 会 in catalog strings (write 不用 or 没有).

#### Questions for a native reader

1. **The label "Human Design"** (tab, Settings row, copied heading, composer variable). The English label is kept as a plain description of what is computed. The candidate zh term is 人类图 (the title of the zh Wikipedia article, read by one collector). Is 人类图 the usual rendering, and does it read as a plain label for the calculation and not as a claim about a person?
2. **Plain Chinese words for "centre", "channel", "type", "authority", "profile", "areas" and "angle"** that do not import the tradition's vocabulary: the tab shows ids (`centre-3`, `type-4`, `authority-1`) after these words. Which words stay neutral in front of an id (for example 中心, 通道, 类型, 权威, 侧写, 区域, 角度)? Some of these (类型, 权威, 侧写) also carry the tradition's own sense: is there a plainer choice that reads as a heading for a number?
3. **The two moments.** "At birth" (the first table) and "At the design moment" (the second), and the line "Design moment: <UTC instant> (the Sun 88 degrees behind its birth longitude)". The two headings should be plain words; 设计时刻 is the candidate for "design moment" and it may carry more than the English does.
4. **The cell `gate.line.colour.tone.base`** (for example `26.1.1.6.5`): the column head for it and the five words gate, line, colour, tone, base, if the tab or the Markdown names them (a heading such as "Gate.line.colour.tone.base"). The five Chinese words should be the plain geometric ones (a cell of a circle cut in 64, then 6, 6, 6 and 5), not the tradition's.
5. **School names** shown in Settings: "Common", "Type: the narrower link rule" and "Authority: by channel", with the hints that go with them. No centre word is in a school name. A native reader should check that 类型：较窄的连接规则 style wording does not read as a verdict.
6. **The notes on the tab**: the existing approximate-time sentence, which says that the hour-dependent parts may be wrong; the sentence for an `ephemeris_unavailable` chart (the Swiss ephemeris is needed because the lunar nodes are two of the 13 bodies; on the fallback the chart is not shown, never shown without them); the sentence for a date out of range (the years 1000 to 3000, for the birth and for the design moment, which falls about 87 to 92 days before the birth).
7. **The body names.** Sun, Earth, Moon, North Node, South Node, Mercury to Pluto: reuse the Western catalog's zh names. Check that the catalog has the Earth and both nodes (the Western tab names the lunar nodes, but the Earth is new to the chart tabs).

#### Strings to add (English; Chinese to be given)

| String (en) | Where | Concern |
|---|---|---|
| "Human Design" | tab, Settings row and legend, copied heading, composer variable group | question 1 |
| "Design moment", "At birth", "At the design moment" | render headings, tab, copied Markdown | question 3: plain words for the two moments |
| "Design moment: {instant} (the Sun 88 degrees behind its birth longitude)" | tab, copied Markdown | question 3 |
| "Defined centres", "Defined channels", "Type", "Authority", "Profile", "Areas", "Angle and gates" | row headings of the tab and the copied Markdown | question 2: neutral words in front of an id |
| "Gate", "Line", "Colour", "Tone", "Base" (if the five parts are labelled) | table heading | question 4 |
| "Sun", "Earth", "Moon", "North Node", "South Node", "Mercury" to "Pluto" | row names of the two tables | question 7: reuse the Western names |
| "Common", "Type: the narrower link rule", "Authority: by channel" | Settings school select, with a one-line hint each | question 5 |
| "True node", "Mean node", and the node option label | Settings, Charts form | reuse the Western strings where they are equal |
| "Show Human Design" and a hint of the form "Adds a tab with ... While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent." | Settings, Charts form | tone: no promise beyond what the switch does; the hint says what the tab holds (numbers and ids, no description) |
| "Add a time of birth: the design moment needs it" | fix link and reason sentence for `birth_time_unknown` | tone: names the fix and gives no other advice |
| A sentence for `ephemeris_unavailable` on this tab | tab reason | question 6 |
| A sentence for `date_out_of_range` on this tab | tab reason | question 6: the numbers come from the code, not from the text |
| The approximate-time line (existing wording), the footer `Computed by human-design v1. This is a calculation, not an interpretation.` | tab, copied Markdown | the footer is written by the core in English, as for the other charts; check whether the zh tab shows it translated |

The `No place is read` line is not shown. The strings the product refuses to carry, in this version and any later one, are in `docs/handoffs/mm-6-status.md` section 9 (strategy, signature, not-self theme, keynotes, any description or meaning of a number, and any score, verdict or advice). A glossary, an (i) button and a Background text for this tab are not built (owner question 14, answered "none in this slice").

## MM.5a Vedic: every Chinese string the web will need, as a to-do for a native reader (slice MM.5a, pack and docs part, 2026-11-26)

Written by the MM.5a pack-and-docs writer from `docs/handoffs/mm-5a-status.md` section 9. **Nothing below is written in Chinese yet and nothing is settled:** each row is a string that the web writer must add to both `en` and `zh-CN` (and `zh-TW` by `corepack pnpm i18n:zh-tw`), and a native reader should give or check the Chinese word. The candidates are suggestions, not decisions. The pack (`packages/packs/methods/vedic-default/`) holds Latin spellings of Sanskrit names (rashi, nakshatras, grahas, tithis, yogas, karanas, weekdays, Rahu Kaal, Gulika, Yamaganda and the seven choghadiya names) and numbers only, with no gloss, so it holds no Chinese string; the tab shows those names as names. No string may say what a placement, a dignity, a period, a tithi, a yoga, a karana, a hora, a slot or a window means for a person (P2), and none may carry the good and bad labels that web pages attach to the choghadiya names or any word of the P2 lists (auspicious, lucky, benefic, malefic, strong, weak and so on). The Chinese lint refuses 会 in catalog strings (write 不用 or 没有).

#### Questions for a native reader

1. **The label "Vedic (Jyotish)"** (tab, Settings row, copied heading, composer variable). The English label names the system as a plain description of what is computed. The usual Chinese name is 吠陀占星. Does it read as a plain label for the calculation and not as a claim about a person?
2. **Rashi (sign) and the twelve names.** Show the Western sign names (白羊座 and so on) with the Sanskrit transliteration beside them, or the transliteration alone? Reuse the Western catalogue's words for the signs.
3. **Nakshatra and pada.** Candidates 星宿 and 足 or 四分之一. **星宿 and 宿 are also the Chinese 二十八宿, a different set of 28**: a reader decides whether to keep the Sanskrit word.
4. **Graha names** (Sun to Saturn, Rahu, Ketu). The Western names for the seven; Rahu and Ketu have the traditional 罗睺 and 计都 (the 九曜 of Chinese esoteric Buddhist texts). A reader confirms.
5. **Lagna (Ascendant).** 上升点 is the Western term. 命度 and 命宫 are not used (命宫 is a 紫微 term).
6. **Dasha, Vimshottari, Yogini and the five levels** (mahadasha, antardasha, pratyantardasha, sookshma, prana). **大限 and 大运 are the 紫微 and 八字 words for other periods and must not be reused.** A transliteration (达萨) or a plain 行星周期; a word for each of the five levels.
7. **The four dignity names** (exalted, debilitated, moolatrikona, own). 庙旺陷 are the 紫微 亮度 words: a reader finds words that do not import them, or keeps the transliteration. Shown as names with no sentence.
8. **Panchang words.** Tithi (太阴日), paksha with shukla and krishna (白半月 and 黑半月), yoga (瑜伽 is the exercise: avoid, and "yoga" as a panchang element needs another word; never a count of combinations), karana (半太阴日), vara (曜 for the weekday), hora (时).
9. **Rahu Kaal, Gulika, Yamaganda and the seven choghadiya names** (Udveg, Chal, Labh, Amrit, Kaal, Shubh, Rog). The tradition's own names, shown as names with no gloss and no label; a transliteration.
10. **Settings words.** "Whole sign" and "Equal" houses, "Sidereal" and "Ayanamsa": reuse the Western catalogue's words (整宫制, 等宫制, 恒星黄道) and a word for ayanamsa (岁差).
11. **"not in common use"** for the dasha levels 4 and 5, shown only in the chain of periods running at the as-of instant: reuse the 流分 and 流秒 label of the 紫微 and Western timing tabs.
12. **Option names and values:** `Day begins` (`sunrise`, `midnight`), `Year length` (the four names: sidereal, Julian, tropical and savana year), `Dasha system`, `Dasha levels`, `Node`, `House system`, `Ayanamsa` and its six values. Plain words.
13. **School names** shown in Settings: "Common", "Yogini dasha", "Dignity by the whole sign" and "Karana as the Surya Siddhanta gives the fixed four", with the one-line hints of `schools.yaml`. A native reader checks that none reads as a verdict.

#### Strings to add (English; Chinese to be given)

| String (en) | Where | Concern |
|---|---|---|
| "Vedic (Jyotish)" | tab, Settings row and legend, copied heading, composer variable group | question 1 |
| "Rashi", "Degree", "Nakshatra", "Pada", "Lord", "Retrograde", "House", "Dignity" | column heads of the graha table and the copied Markdown | questions 2 to 5, 7; reuse the Western heads where equal |
| The names of the nine grahas and the twelve rashi | row names | questions 2 and 4: reuse the Western names |
| "Lagna (Ascendant)" and the rows of the houses | table | question 5 |
| "Dasha", "Vimshottari", "Yogini", "Lord", "Begins", "Ends", "Balance at birth", "Year length (days)" | periods table and the copied Markdown | question 6 |
| The five level names and "not in common use" | periods table, Settings | questions 6 and 11 |
| "Running periods" (the chain at the as-of instant) | tab | question 6: a plain heading, no forecast word |
| "Tithi", "Nakshatra", "Yoga", "Karana", "Weekday", "Sunrise", "Sunset", "Hora", "Choghadiya", "Rahu Kaal", "Gulika", "Yamaganda" | panchang list | questions 8 and 9 |
| "Day begins", "Sunrise", "Midnight" and the option hint | Settings, Charts form | question 12: the sunrise needs a place |
| "Year length" and its four row names (Sidereal, Julian, Tropical, Savana) | Settings, Charts form | question 12 |
| "Dasha system", "Dasha levels", "Node", "House system", "Whole sign", "Equal", "Ayanamsa" and its six values | Settings, Charts form | questions 10 and 12: reuse the Western strings where they are equal |
| The four school names and their hints (Common, Yogini dasha, Dignity by the whole sign, Karana as the Surya Siddhanta gives the fixed four) | Settings school select | question 13 |
| "Show Vedic" and a hint of the form "Adds a tab with ... While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent." | Settings, Charts form | reuse the existing "While it is off, nothing changes" string; the hint says what the tab holds (positions, periods and names, no description) |
| "Add a time of birth: the chart needs it" | fix link and reason sentence for `birth_time_unknown` | tone: names the fix and gives no other advice |
| "Add a birth place for the Ascendant, the houses and the sunrise" | fix link for `location_required` | tone: names the fix only |
| "Not shown: the birth place is not part of this export" | reason for `place_withheld` | reuse the Hebrew and Western wording where it is equal |
| "There is no sunrise on this day at this place (polar day or night)" | reason for `no_sunrise` (new) | the numbers come from the code, not from the text |
| A sentence for `ephemeris_unavailable` on this tab | tab reason | the Swiss ephemeris is needed for the sidereal zodiac and the lunar nodes; on the fallback the chart is not shown, never shown without them |
| A sentence for `date_out_of_range` on this tab | tab reason | the years 1000 to 3000; the numbers come from the code |
| The approximate-time line (existing wording), the footer `Computed by vedic v1. This is a calculation, not an interpretation.` | tab, copied Markdown | the footer is written by the core in English, as for the other charts; check whether the zh tab shows it translated |

A glossary, an (i) button and a Background text for this tab are not built (owner question 18, answered "none in this slice"): the tab shows no (i) without a term behind it. The strings the product refuses to carry, in this version and any later one, are in `docs/handoffs/mm-5a-status.md` section 9 (any sentence about what a placement, a dignity, a period, a tithi, a yoga, a karana, a hora, a slot or a window means for a person; the good and bad labels of the choghadiya; any score, verdict, remedy or forecast; "yoga" as a count of combinations; a gloss for "Rahu Kaal").

## MM.7 Feng Shui: every Chinese string the web will need, as a to-do for a native reader (slice MM.7, pack and docs part, 2026-11-26)

Written by the MM.7 pack-and-docs writer from `docs/handoffs/mm-7-status.md` section 10. **Nothing below is settled:** each row is a string that the web writer must add to both `en` and `zh-CN` (and `zh-TW` by `corepack pnpm i18n:zh-tw`), and a native reader should give or check the Chinese word. The candidates are suggestions, not decisions. **The pack (`packages/packs/methods/feng-shui-default/`) does carry Chinese, but only names** (the eight trigrams, the 24 mountains, the twelve branches, the eight mansion names, the two groups, the three killings and the nine stars, each as a name with no gloss), so a native reader checks those forms too: the trigram names are written in the traditional forms 兌 and 離 under the key `zh` (the simplified forms are 兑 and 离: the tab chooses by language), and the mansion, group, killing and star names carry `zh-CN` and `zh-TW` forms (生气 and 生氣, 祸害 and 禍害, 绝命 and 絕命, 天医 and 天醫, 东四命 and 東四命, 灾煞 and 災煞, 岁煞 and 歲煞, 四绿 and 四綠, 五黄 and 五黃). No string may say what a direction, a mansion, a star, a palace, a mountain, a period or a year means for a person (P2), none may group the eight mansion names or the nine stars, and none may carry a word of the P2 lists or a good-or-bad character. The Chinese lint refuses 会 in catalog strings (write 不用 or 没有).

#### Questions for a native reader

1. **The label "Feng Shui"** (tab, Settings row, copied heading, composer variable). The English label names the system as a plain description of what is computed. The usual Chinese names are 风水 and 風水. Does it read as a plain label for the calculation and not as a claim about a person?
2. **Kua number and the Eight Mansions.** Candidates 命卦 for "Kua number", 八宅 for "Eight mansions", 东四命 and 西四命 (in the pack) for "East group" and "West group". Plain headings.
3. **The eight mansion names** (Sheng Qi, Tian Yi, Yan Nian, Fu Wei, Huo Hai, Wu Gui, Liu Sha, Jue Ming). **Value-laden names (plan Q23, owner question 5)**, shown as pinyin with the Chinese, no gloss, in compass order and with no grouping. A native reader decides the zh-CN and zh-TW forms the pack carries.
4. **Facing, sitting, period.** Candidates 向 (or 朝向), 坐 (or 坐向) and 运 (or 元运). A reader chooses words that read as plain labels of a compass reading.
5. **The three plates.** "Base", "Mountain", "Water": candidates 地盘 or 基盘, 山 (or 山星) and 水 (or 向星). **The native reader chooses the plate names so that they do not suggest a reading.** "forward" and "reverse": 顺飞 and 逆飞.
6. **The compass points and palaces.** The eight points N, NE, E, SE, S, SW, W, NW and the centre: 北, 东北, 东, 东南, 南, 西南, 西, 西北 and 中, in one form for all tables. The 24 mountains are shown by their Chinese character with pinyin, and the pack's `en` names are plain pinyin (酉 is written Yǒu, because the plain "You" is a word of the P2 list).
7. **Tai Sui, Three Killings and the Five Yellow.** **Value-laden names (owner question 6)**, shown as names with positions and nothing else: 太岁 and 太歲, 三煞, 劫煞, 灾煞 and 災煞, 岁煞 and 歲煞, 五黄 and 五黃. A native reader confirms that the plain forms do not read as a warning, and that "Star 5 in the palace" (the heading that holds the Five Yellow) reads as a position.
8. **The nine star names** ("1 White" to "9 Purple", 一白 to 九紫). Plain names by number and colour; no class.
9. **The two render lines** "Facing as measured with a compass; no correction for magnetic declination is applied" and "Years and months turn at 00:00 of the 立春 and 節 dates" (the English string carries the characters; zh-CN writes 节), and the line that says the chart is the original chart and the replacement star is not computed. A native reader checks that each reads as a statement about the calculation.
10. **The Settings words.** "Show Feng Shui", "Year read from" with its two values (the instant of 立春, the lunar new year) and "Annual stars for (a year or a date)" with no default shown in the field; the school names "Common" and "Kua year from the lunar new year".
11. **The entity form.** "Facing in degrees (as measured with a compass)" (candidates 朝向 or 坐向, and 度) and "Period (optional)" (元运), and the hint "0 up to but not including 360". A reader checks that none reads as advice about where to face.

#### Strings to add (English; Chinese to be given)

| String (en) | Where | Concern |
|---|---|---|
| "Feng Shui" (tab and settings label); zh 风水 and 風水 | tab, Settings, copied heading, composer variable group | question 1 |
| "Kua number", "Year read", "East group", "West group", "Eight mansions" | render, tab | question 2: zh 命卦, 东四命 and 西四命 (in the pack), 八宅; headings are plain words |
| "(from 5)" after a converted Kua number and the trigram name | render, tab | a plain statement of the conversion; the pack carries the trigram names |
| The eight names (Sheng Qi, Tian Yi, Yan Nian, Fu Wei, Huo Hai, Wu Gui, Liu Sha, Jue Ming) | tab | question 3: value-laden names; shown as pinyin with the Chinese, no gloss |
| "Facing", "Sitting", "Period", "Base", "Mountain", "Water", "forward", "reverse", "Compass reading" | tab | questions 4 and 5 |
| "Period: 9 (typed)" and "Period: 8 (from the date)" | render, tab | the two sources of the period; plain words |
| The compass points and the nine palaces | tab tables | question 6 |
| "Facing as measured with a compass; no correction for magnetic declination is applied" | render | question 9 |
| "Years and months turn at 00:00 of the 立春 and 節 dates" | render | question 9 |
| A line saying that the chart is the original chart and that the replacement star is not computed | render, tab | question 9: a statement about the calculation, with no advice |
| "Tai Sui", "Three Killings", "Jie Sha", "Zai Sha", "Sui Sha", "Star 5 in the palace" (and the name "Five Yellow") | tab | question 7: value-laden names |
| The nine star names ("1 White" to "9 Purple", 一白 to 九紫) | tab | question 8 |
| "Annual", "Month", "Target" and the column heads of the annual and monthly plates | tab | plain headings; the annual block shows only when a target is typed |
| School names "Common" and "Kua year from the lunar new year" and their one-line hints | Settings school select | question 10: a native reader checks that none reads as a verdict |
| "Show Feng Shui" and a hint of the form "Adds a tab with ... While it is off, nothing changes: no tab is shown and nothing of it is calculated, copied, exported or sent." | Settings, Charts form | reuse the existing "While it is off, nothing changes" string; the hint says what the tab holds (directions, numbers and names, no description) |
| The Settings fields "Year read from" (two values) and "Annual stars for (a year or a date)" | Charts form | question 10: no default is shown in the field; an empty field means none |
| The entity form: "Facing in degrees (as measured with a compass)", "Period (optional)", the hint "0 up to but not including 360" and the errors for `FACING_INVALID`, `PERIOD_INVALID` and `PROPERTY_NOT_ALLOWED` | entity form | question 11; the errors name the fix and give no other advice |
| The fix texts: "Add a gender: the Kua number needs it"; "Add the facing of the property"; "Type the period or the date the property began"; "Add a time of birth: this date is the day the year changes" | Settings, tab | the last is the 立春 day state; each names the fix only |
| The reason sentences for `birth_missing`, `gender_missing`, `gender_unsupported`, `birth_time_unknown`, `facing_missing`, `period_missing`, `date_out_of_range` and `target_required` on this tab | tab reasons | each says what is missing and nothing else; the years 1582 to 2400 come from the code |
| The approximate-time line (existing wording), the footer `Computed by feng-shui v1. This is a calculation, not an interpretation.` | tab, copied Markdown | the footer is written by the core in English, as for the other charts; check whether the zh tab shows it translated |

A glossary, an (i) button and a Background text for this tab are not built (owner question 16, "none now"): the tab shows no (i) without a term behind it. The strings the product refuses to carry, in this version and any later one, are in `docs/handoffs/mm-7-status.md` section 10 (any meaning, effect or advice for a direction, a mansion, a star, a palace, a period, a mountain or a year; any class of the eight mansion names or the nine stars; any score, verdict, "compatible", forecast or remedy; the library's luck fields; "structure" names with good or bad text).

## MM.3c Numerology and gematria

Written by the MM.3c pack-and-docs writer from `docs/handoffs/mm-3c-status.md` section 10 (2026-11-26). **Nothing below is settled:** each row is a string that the web writer must add to both `en` and `zh-CN` (and `zh-TW` by `corepack pnpm i18n:zh-tw`), and a native reader should give or check the Chinese word. The candidates are suggestions, not decisions. **The two packs (`packages/packs/methods/numerology-default/` and `gematria-default/`) carry English names only** (the table names, the two school names and the five cipher names), so the Chinese for the school and cipher names is a catalog string that a native reader checks too; the Hebrew letters in the gematria pack are glyphs and ids, not words to translate. No string may say what a number, a letter, a pinnacle, a challenge, a debt or a lesson means for a person (P2), none may say "matching words", "words with the same value", "compatibility", "love match" or "number of the day", none may carry a score, a verdict, advice or a forecast, none may carry the brand name of a numerology service, and no stored or sent text may carry the spelling or a letter-by-letter breakdown. The Chinese lint refuses the character U+4F1A (the simplified form of "will" and "meeting") in catalog strings (write 不用 or 没有).

#### Questions for a native reader

1. **The labels "Numerology" and "Gematria"** (tab, Settings row, copied heading, composer variable group). Candidates 数字命理 and 希伯来字母数值. The system names are used as plain labels of what is computed; "Gematria" has several Chinese renderings. Does each read as a plain label for a calculation and not as a claim about a person?
2. **The names of the numbers.** Life Path, Birthday, Expression, Soul Urge, Personality, Maturity: candidates 生命路径数, 生日数, 表达数, 灵魂渴望数, 人格数, 成熟数. These are the tradition's names shown as names with no added sentence (plan Q23); the older books read do not use them, and "Expression" and "Destiny", "Soul Urge" and "Heart's Desire" are two names each in English. A native reader chooses the words so that none reads as a verdict on a person.
3. **Karmic Debt and Karmic Lessons** (业力债数, 业力课题). **Value-laden names (plan Q23 (a), shown as names; (b) would hide them behind an opt-in).** A name that sounds like a verdict: the reader confirms that the plain form reads as the name of a number and says nothing about a person.
4. **Pinnacles, Challenges, Bridge Numbers** (巅峰数, 挑战数, 桥梁数). "Pinnacle" and "challenge" carry a value in Chinese; the owner draws the line system by system. A native reader checks whether each reads as a plain label of a number.
5. **Compound; master number** (复合数; 大师数). Plain arithmetic words for the total before the last reduction and for 11, 22 and 33.
6. **The school names Pythagorean and Chaldean** (毕达哥拉斯; 迦勒底). Proper names; no claim about origin is made.
7. **The five cipher names** Standard, With final letters, Ordinal, Small, Atbash (标准值, 含末尾字母, 序数值, 小数值, 阿特巴什). The Hebrew terms (mispar hechrechi, mispar gadol, siduri, katan) are not shown; the reader checks that the Chinese words are plain labels of five ways of adding.
8. **Personal year, month and day** (个人年, 个人月, 个人日). The tab's panel only; a date input with a visible label and no default.
9. **The Settings words.** "Master numbers" with its three values, "Y a consonant / a vowel" and "Life path from the reduced parts / from all the digits" (大师数: 11, 22 和 33 / 11 和 22 / 无; Y 为辅音 / 元音; 生命路径: 各部分先化简 / 全部数字相加), the two switches, and the school hints. Option labels and hints, with no sentence about a person.
10. **The entity form.** "Spelling in Latin letters" and "Spelling in Hebrew letters" (拉丁字母拼写; 希伯来字母拼写), the hint that the field is used to count letters and is not the display name, and the hint that points and accents are removed when the entry is saved. The hint is about the field and never about a person.
11. **The fix and reason sentences** ("Type a spelling on the entry", "Add a date of birth or type a spelling", "The spelling holds a letter that has no value in the table", "A name with no vowel has no soul urge under this setting"): one plain sentence each; no sentence says what a number means.

#### Strings to add (English; Chinese to be given)

| String (en) | Where | Candidate zh-CN (a draft for a native reader; zh-TW is generated) | Concern |
|---|---|---|---|
| Numerology; Gematria (tab and Settings) | tab, Settings, copy | 数字命理; 希伯来字母数值 | question 1: the system names used as plain labels; "Gematria" has several Chinese renderings |
| Life Path, Birthday, Expression, Soul Urge, Personality, Maturity | render headings, tab | 生命路径数, 生日数, 表达数, 灵魂渴望数, 人格数, 成熟数 | question 2: the tradition's names, shown as names with no added sentence (plan Q23) |
| Karmic Debt, Karmic Lessons | headings | 业力债数, 业力课题 | question 3: a name that sounds like a verdict (plan Q23 (a): shown as a name; (b) hidden behind an opt-in) |
| Pinnacles, Challenges, Bridge Numbers | headings | 巅峰数, 挑战数, 桥梁数 | question 4: "pinnacle" and "challenge" carry a value in Chinese; the owner draws the line system by system |
| Compound; master number | table headers, hints | 复合数; 大师数 | question 5: plain arithmetic words |
| Pythagorean; Chaldean | school names | 毕达哥拉斯; 迦勒底 | question 6: proper names; no claim about origin is made |
| Standard, With final letters, Ordinal, Small, Atbash | cipher names | 标准值, 含末尾字母, 序数值, 小数值, 阿特巴什 | question 7: the Hebrew terms are not shown |
| Personal year, month, day | the panel | 个人年, 个人月, 个人日 | question 8: the panel only; a date input with a visible label and no default |
| Master numbers (11, 22 and 33 / 11 and 22 / None); Y a consonant / a vowel; Life path from the reduced parts / from all the digits | Settings | 大师数: 11, 22 和 33 / 11 和 22 / 无; Y 为辅音 / 元音; 生命路径: 各部分先化简 / 全部数字相加 | question 9: option labels and hints |
| Spelling in Latin letters; Spelling in Hebrew letters; "Points and accents are removed when you save"; the hint that the field is used to count letters and is not the display name | the entity form | 拉丁字母拼写; 希伯来字母拼写 | question 10: the hint is about the field, never about a person |
| The fix texts: "Type a spelling on the entry", "Add a date of birth or type a spelling", "The spelling holds a letter that has no value in the table", "A name with no vowel has no soul urge under this setting" | tab, Settings | zh of each, to be given | question 11: one plain sentence each; no sentence says what a number means |
| The settings hint "While it is off, nothing changes" | Charts form | reuse the strings that exist | equal wording |
| The footers `Computed by numerology v1. This is a calculation, not an interpretation.` and `Computed by gematria v1. This is a calculation, not an interpretation.` | tab, copied Markdown | written by the core in English, as for the other charts | check whether the zh tab shows each translated |

A glossary, an (i) button and a Background text for these tabs are not built (owner question 20, answered "none in this slice"; a later glossary needs its own evidence step on public-domain texts): the tab shows no (i) without a term behind it. The strings the product refuses to carry, in this version and any later one, are in `docs/handoffs/mm-3c-status.md` section 10.1 (the meaning or description of any number, letter, pinnacle, challenge, debt or lesson; "matching words" and "words with the same value"; "compatibility", "love match" and "number of the day"; any score, verdict, advice or forecast; any brand name of a numerology service; the spelling itself and any letter-by-letter breakdown in a stored or sent text).

## MM.5c KP

Written by the MM.5c pack-and-docs writer from `docs/handoffs/mm-5c-status.md` section 9 (2026-11-26). **Nothing below is written in Chinese yet and nothing is settled:** each row is a string that the web writer must add to both `en` and `zh-CN` (and `zh-TW` by `corepack pnpm i18n:zh-tw`), and a native reader should give or check the Chinese word. The candidates are suggestions, not decisions. The pack (`packages/packs/methods/kp-default/`) holds Latin spellings of Sanskrit names (the twelve signs and the 27 nakshatras), the nine lord ids and numbers only, with no gloss, so it holds no Chinese string; the tab shows those names as names. No string may say what a lord, a cusp, a body or a part of the table means for a person (P2), none may use the words significator, ruling planet, "houses signified", "horary" as a feature, or a sub lord "of an event", none may carry a score, a verdict, a remedy or a forecast, and none may carry any word of the P2 lists. The Chinese lint refuses U+4F1A (the simplified form of "will" and "meeting") in catalog strings (write 不用 or 没有).

#### Questions for a native reader

1. **The label "KP (Krishnamurti Paddhati)"** (tab, Settings row, copied heading, composer variable group). It is a person's name used as the name of a system, as a plain label of what is computed and not as a claim to the system. A reader gives the usual Chinese name (a candidate: KP 占星, or the transliteration of Krishnamurti with 体系) and confirms that it reads as a label for a calculation and not as a claim about a person.
2. **The four level names: sign lord, star lord, sub lord, sub-sub lord.** Candidates: 星座守护星, 星宿守护星, 细分守护星, 再细分守护星. **主星 is a 紫微 term (main star) and 宫 is a 紫微 word for a house: neither is reused.** Reuse the Western catalogue's word for the ruler of a sign and the Vedic tab's words for nakshatra and graha. A reader checks that the four read as four levels of a table lookup and that none reads as a ranking of the lords.
3. **Nakshatra.** Reuse the Vedic tab's word. **星宿 and 宿 are also the Chinese 二十八宿, a different set of 28** (as in MM.5a): a reader decides whether to keep the Sanskrit word.
4. **"Placidus", "Porphyry" and "cusp"** (the house system actually used and the cusp column). Reuse the Western catalogue's words for the house systems and for the cusps; the tab shows a line that names the system actually used when the backend gave Porphyry cusps inside the polar circle.
5. **"Krishnamurti ayanamsa".** Reuse the word chosen for ayanamsa in the Vedic tab (the app's own is 岁差值) and the app's transliteration of Krishnamurti (克里希那穆提, item 10 of the section "M8 guides and Beginner mode wording" above); the value is shown in degrees.
6. **The fix and reason sentences:** "Add a time of birth: the chart needs it"; "Add a birth place for the house cusps"; "Not shown: the birth place is not part of this export"; the `ephemeris_unavailable` sentence for this tab; and the reasons `location_required` and `place_withheld` for the cusps (their text exists for the Vedic tab and needs wording for this tab). One plain sentence each; each names what is missing and nothing else.
7. **The settings hint "While it is off, nothing changes".** Reuse the existing string.
8. **Option names and values:** `Node` (true, mean) and `Sub-sub lord` (on, off). Plain words: reuse the Vedic and Western catalogue's words for the true and mean node; a native reader gives the word for the fourth level.
9. **The school name "Common"** (the one school) and its one-line hint "The 249-part table derived from the Vimshottari proportions; the classical sign lords." A reader checks that it reads as a plain description of a table.

#### Strings to add (English; Chinese to be given)

| String (en) | Where | Concern |
|---|---|---|
| "KP (Krishnamurti Paddhati)" (tab, Settings) | tab, Settings, copy | question 1: a person's name used as a system's name; the Chinese usual name is for a reader to give |
| Sign lord, Star lord, Sub lord, Sub-sub lord | table heads, render, copied Markdown | question 2: four level names; 主星 and 宫 are 紫微 words and are not reused |
| Nakshatra | table heads | question 3: 星宿 and 宿 are also the 二十八宿 |
| "Placidus", "Porphyry", "Cusp" | cusps table, a line about the system used, Settings | question 4: reuse the Western catalogue's words |
| "Krishnamurti ayanamsa" and its value in degrees | the line under the heading | question 5: reuse the word chosen for ayanamsa in the Vedic tab |
| The fix texts: "Add a time of birth: the chart needs it"; "Add a birth place for the house cusps"; "Not shown: the birth place is not part of this export"; the `ephemeris_unavailable` sentence for this tab | tab | question 6: zh of each, to be given |
| The reason sentences for `location_required` and `place_withheld` on the cusps, and for the birth-time and birth-missing states of this tab | tab reasons | question 6: each says what is missing and nothing else |
| The settings hint "While it is off, nothing changes" | Charts form | reuse the existing string |
| Option names and values: `Node` (true, mean), `Sub-sub lord` (on, off) | Charts form | question 8: plain words |
| The school name "Common" and its hint | Settings school select | question 9: none reads as a verdict |
| The approximate-time line (existing wording), the footer `Computed by kp v1. This is a calculation, not an interpretation.` | tab, copied Markdown | the footer is written by the core in English, as for the other charts; check whether the zh tab shows it translated |

A glossary, an (i) button and a Background text for this tab are not built (owner question 9, "none in this slice"): they need meanings of sub lords and cusps, which this slice does not write, and the tab shows no (i) without a term behind it. The strings the product refuses to carry, in this version and any later one, are in `docs/handoffs/mm-5c-status.md` section 9 (any sentence about what a lord, a cusp, a body or a part of the table means for a person; the words significator, ruling planet, sub lord "of an event" and "houses signified", and any list of houses that a lord is said to give; "horary" as a feature; a score, a verdict, a remedy, a forecast; the words of the P2 lists).

## MM.5b and 5d divisional charts, Ashtakavarga and rule held

Written by the MM.5b and 5d pack-and-docs writer from `docs/handoffs/mm-5b-status.md` section 9 and `docs/handoffs/mm-5d-status.md` section 9 (2026-11-26). **Nothing below is written in Chinese yet and nothing is settled:** each row is a string that the web writer must add to both `en` and `zh-CN` (and `zh-TW` by `corepack pnpm i18n:zh-tw`), and a native reader should give or check the Chinese word. The candidates are suggestions, not decisions. The three new pack files (`vargas.yaml`, `ashtakavarga.yaml`, `rules.yaml` in `packages/packs/methods/vedic-default/`) hold Latin spellings of Sanskrit names, ids and numbers only, with no gloss and no Chinese string; the tab shows those names as names, and a zh interface shows them in Latin letters. No string may say what a division, a sign in a division, a count, a sum or a placement means for a person (P2), none may carry a weight, strength, score, ranking, verdict, remedy or forecast, and none may use a name that the tradition gives a placement.

#### Questions for a native reader

1. **"Divisional charts"** (switch, section heading, tab). 分盘 is the usual word in Chinese texts on Jyotish (to confirm); the Sanskrit "varga" beside it where a reader wants it. (MM.5b)
2. **The division names** Rashi, Hora, Drekkana, Chaturthamsa, Saptamsa, Navamsa, Dashamsa, Dwadashamsa, Shodashamsa, Vimshamsa, Chaturvimshamsa, Saptavimshamsa, Trimshamsa, Khavedamsa, Akshavedamsa, Shashtiamsa (table rows). The sources spell them differently (Dreshkan, Dasamsa, Vimshamsha ...); they are shown in Latin in every locale, as MM.5a keeps the Sanskrit terms. A reader decides whether to add a Chinese name (九分盘 for the Navamsa and the like, by the number of parts). (MM.5b)
3. **"Hora" (D2).** The same Latin word names the panchang's planetary hour in MM.5a: the row reads "D2 Hora" and the panchang line "Hora". A reader decides whether the Chinese words must differ. (MM.5b)
4. **The four set names** Shodasavarga, Dashavarga, Saptavarga, Shadvarga (the "Set" line, the select): names with no gloss; by the number of divisions a candidate is 十六分盘, 十分盘, 七分盘 and 六分盘. (MM.5b)
5. **"Division rules" and its options** ("Brihat Parashara Hora Shastra, chapter 6", "Shashtiamsa counted from Aries", "Hora as PyJHora gives it by default"; Charts form): plain words; the last two are the pack's own names, shown in English. (MM.5b)
6. **"Divisions shown"** (the set select) and **"Not set (the pack's default)"**: reuse the strings of the Western block selects. (MM.5b)
7. **The Ascendant column.** One new sentence for an unavailable column: reuse the fix texts of MM.5a ("Add a birth place ..." and "Not shown: the birth place is not part of this export") and add the column's name. (MM.5b)
8. **"Ashtakavarga"** (tab heading, Settings switch, copy): the tradition's name used as a plain label; a transliteration. (MM.5d)
9. **"Points" and "Seven added"** (table): plain words for the 1 of a table and for the column of sums. The word "point" avoids the conflict between two translations (each uses the same word for the opposite mark); a native reader chooses. (MM.5d)
10. **"Rule held" and "Searched"** (tab): the contract's own phrase; "rule" is meant as geometry, and the Chinese must not read as a rule of conduct. (MM.5d)
11. **The line "Mars is in house 8 from the Ascendant, counted by signs"** and the same sentence with the other graha names. "Counted by signs" explains why the number can differ from the Houses row under equal houses. (MM.5d)
12. **"from the Moon", "from Venus", "from the Ascendant"** (line): reuse the Vedic tab's graha and Lagna words (the MM.5a review). (MM.5d)
13. **The set names and the rule names of `rules.yaml`** (pack data): English ids and names only in the pack; zh shows them in English (as ADR-0121 decision 10). (MM.5d)
14. **The fix texts:** "Add a birth place for the Ascendant row" (`location_required`), "Not shown: the birth place is not part of this export" (`place_withheld`), "This pack has no Ashtakavarga table" (`not_in_pack`), an `ephemeris_not_loaded` sentence for the Saturn line, and, for the divisional block, "The active pack has no divisional-chart table: choose a pack that has one, or switch the block off" (`not_in_pack`). One plain sentence each; each names what is missing and nothing else. (MM.5b and MM.5d)
15. **The settings hint "While it is off, nothing changes"**: reuse the existing string. (MM.5b and MM.5d)

#### Strings to add (English; Chinese to be given)

| String (en) | Where | Concern |
|---|---|---|
| "Divisional charts" (switch, section heading) | Charts form, tab, render | question 1: 分盘 is the usual word (to confirm) |
| The division names (Rashi ... Shashtiamsa) | table rows | question 2: Latin in every locale; a reader decides on Chinese names |
| "Hora" (D2) | table row | question 3: the same Latin word names the panchang's planetary hour |
| Shodasavarga, Dashavarga, Saptavarga, Shadvarga | the "Set" line, the select | question 4: names with no gloss; candidates 十六分盘, 十分盘, 七分盘, 六分盘 |
| "Division rules" and its three options | Charts form | question 5: plain words; two are the pack's own names |
| "Divisions shown", "Not set (the pack's default)" | Charts form | question 6: reuse the Western block selects |
| The sentence for an unavailable Ascendant column | tab | question 7: reuse the MM.5a fix texts and add the column's name |
| "Ashtakavarga" (tab heading, Settings switch) | tab, copy | question 8: a transliteration used as a plain label |
| "Points", "Seven added" | table | question 9: plain words; "point" avoids the two translations' conflict |
| "Rule held", "Searched" | tab | question 10: "rule" as geometry; must not read as a rule of conduct |
| "Mars is in house 8 from the Ascendant, counted by signs" (and the other graha names) | line | question 11: "counted by signs" explains the difference from the Houses row |
| "from the Moon", "from Venus", "from the Ascendant" | line | question 12: reuse the Vedic tab's words |
| The set names and the rule names | pack data | question 13: English only in the pack; zh shows them in English |
| The fix texts of question 14 | tab | question 14: zh of each, to be given |
| The settings hint "While it is off, nothing changes" | Charts form | question 15: reuse the existing string |

A glossary, an (i) button and a Background text for these blocks are not built (MM.5b question 15 and MM.5d question 19, "none in this slice"): they would need the meanings of the divisions, the counts and the rules, which these slices do not write, and the tab shows no (i) without a term behind it. The strings the product refuses to carry, in this version and any later one, are in `docs/handoffs/mm-5b-status.md` section 9 and `docs/handoffs/mm-5d-status.md` section 9 (any sentence about what a division, a sign in a division, a placement, a set, a count, a sum or a table means for a person; a weight, strength or score of a division; any name for the fact that a graha is in one sign in two divisions; the 60 names of the Shashtiamsa parts and their classes; a row total, a grand total, a mark on a sign, a ranking or a threshold on the seven added; the tradition's name for any placement of the rule lines; a count of rules held or a "not held" line; the words of the P2 lists; a score, a verdict, a remedy, a forecast).

## MM.5f Vedic square pictures: every Chinese string of the North and South Indian pictures, as a to-do for a native reader (slice MM.5f, e2e and docs part, 2026-11-26)

Written by the MM.5f e2e-and-docs writer from `docs/handoffs/mm-5f-status.md` section 6 and from the strings as built: `apps/web/src/lib/i18n/zh-CN/charts.ts` (`charts.vd.*`, `charts.export.kind.vedic-*`, `charts.export.refused.*`, `charts.export.leaves.vedic`, `charts.style.family.vedic`) and `packages/core/src/chartviz/vedic-square-strings.ts` (the words of a saved file). **Every Chinese string below is a candidate that the web and core writers chose, not a decision:** a native reader should check or replace each one. Traditional Chinese is generated (`corepack pnpm i18n:zh-tw`, and the file words by the converter of `export-strings.ts`), never set by hand. The screen and a saved file say the same thing, in two tables that must be changed together. Names and numbers only (P2): no sentence says what a sign, a house, a graha or a mark means. The Chinese lint refuses the character for "can" or "meeting" (write 不用 or 没有); none of the strings below has it. The abbreviations are **one character each** because 睺 (in 罗睺) is outside the outlined-text set of a file; only one new character, 吠, had to be added to that set.

#### Questions for a native reader

1. **吠陀·北印度式 and 吠陀·南印度式** (the name of each picture in the Save dialog, in the record line and in the file header), and the file title **吠陀命盘，北印度式** / **吠陀命盘，南印度式**. The tab is already 吠陀占星; the middle dot joins the system and the layout. Does it read as a plain name of a drawing?
2. **版式** (the layout switch: 北印度式（菱形）, 南印度式（方形）). The alternative is 样式; 版式 may read as a page layout. The Chinese names of the two charts (北印度式, 南印度式) and the shape words in brackets are to be confirmed.
3. **九曜** (the nine grahas, in the description of each picture). MM.5a already asked whether 九曜 reads well (the nine of the Chinese esoteric Buddhist texts); the alternative is 九个天体.
4. **日 月 火 水 木 金 土 罗 计** (the nine abbreviations, one character each; Su Mo Ma Me Ju Ve Sa Ra Ke in English). 罗 and 计 stand for Rahu and Ketu because 睺 cannot be drawn in a file; does a single 罗 or 计 read as the node, and should the table (which says 罗睺 and 计都) and the picture differ? zh-TW shows 羅 and 計 by the converter.
5. **上升** (the Ascendant mark, English Asc) and **逆** (the retrograde mark, English R): the same two words as the Western wheel. 命度 and 命宫 are not used (命宫 is a 紫微 word). In a box's spoken name the retrograde word is 逆行 and the Ascendant is 上升.
6. **命盘显示为 / 表格 / 图加表格** (the view switch; "Show the chart as", "Table", "Picture and table"). The same pattern as the 紫微 tab, with its own strings.
7. **详细程度** (the detail switch: 只写缩写, 星座序号和标记, 另加整度数). "Abbreviations only", "Sign numbers and marks", "And whole degrees". 星座序号 is the number 1 to 12 of a sign.
8. **The note under a North picture when the houses are the equal ones** (按星座排布：各格是一个整星座，宫位自上升星座起数。). It says what is drawn, not what it means; a reader checks that 整星座 and 自上升星座起数 are clear.
9. **The sentence that replaces the North picture when there is no birth place** (北印度式命盘以上升点为起点，而上升点需要出生地点。请补充出生地点，或改选南印度式。) and **the same reason in the Save dialog** (北印度式命盘以上升点为起点，而上升点需要出生地点：请补充出生地点；或按当前的脱敏设置，出生地点不能离开本机。南印度式不需要出生地点。). The second is longer because the place may be recorded but not allowed to leave under the redaction setting; a reader checks that 脱敏设置 is the word used elsewhere in the product for the redaction settings.
10. **吠陀占星在设置中处于关闭状态。** (a direct request while the system is off; a person using the page never sees it, an API client does). The word 处于 and 关闭状态: plain enough?
11. **The spoken name of a box** (the accessible name and the line of a pinned box): 第 {house} 宫，星座 {sign}（{rashi}）：{grahas} for North and 星座 {sign}（{rashi}）：{grahas} for South, with 没有九曜 for an empty box. The rashi is the pack's Latin name (Mesha ...), as in the table.
12. **吠陀命盘** (the family name in Settings > Charts > Appearance) and **命盘：上升星座与九曜所在星座，不含地名。** (the line of what a file leaves, in the Save dialog).
13. **The two descriptions of each picture** (the accessible name and the file's description): 北印度式命盘：十二个宫位，各宫标出星座序号和位于其中的九曜。 (and without the numerals: ……各宫标出位于其中的九曜。) and 南印度式命盘：十二个星座各占一格，位置不变，格内标出九曜，上升点另有标记。 (and, with no Ascendant mark: ……格内标出九曜。). 位置不变 says the signs keep their boxes; it is a fact about the drawing.
14. **The approximate-birth-time line of a Vedic file** (出生时间是大约值：上升点、宫位及相关内容可能不准。). The shared line for the other pictures says "the double hour", a 紫微 word, so the Vedic kinds have their own.

#### Strings to check (English; Chinese as built, to be checked)

| String (en) | zh-CN as built | Where | Concern |
|---|---|---|---|
| Vedic, North Indian layout / Vedic, South Indian layout | 吠陀·北印度式 / 吠陀·南印度式 | Save dialog choice, record line (`charts.export.kind.vedic-north`, `-south`) | question 1 |
| Vedic chart, North Indian layout / South Indian layout (file title) | 吠陀命盘，北印度式 / 吠陀命盘，南印度式 | core `vedic-square-strings.ts`, `charts.vd.fig.northTitle`, `southTitle` | question 1 |
| Show the chart as; Table; Picture and table | 命盘显示为；表格；图加表格 | Vedic tab (`charts.vd.view*`) | question 6 |
| Layout; North Indian (diamond); South Indian (square) | 版式；北印度式（菱形）；南印度式（方形） | Vedic tab (`charts.vd.layout*`) | question 2 |
| Detail; Abbreviations only; Sign numbers and marks; And whole degrees | 详细程度；只写缩写；星座序号和标记；另加整度数 | Vedic tab (`charts.vd.detail*`) | question 7 |
| North Indian chart: the twelve houses, each with the number of its sign and the grahas in it. (and the plain one) | 北印度式命盘：十二个宫位，各宫标出星座序号和位于其中的九曜。（……各宫标出位于其中的九曜。） | caption, file description (`charts.vd.fig.northDesc`, `northDescPlain`) | questions 3, 13 |
| South Indian chart: the twelve signs in fixed boxes, with the grahas in each and the Ascendant marked. (and without the Ascendant) | 南印度式命盘：十二个星座各占一格，位置不变，格内标出九曜，上升点另有标记。（……格内标出九曜。） | caption, file description (`charts.vd.fig.southDesc`, `southDescNoAsc`) | questions 3, 13 |
| Drawn by sign: each box is a whole sign, counted from the sign of the Ascendant. | 按星座排布：各格是一个整星座，宫位自上升星座起数。 | under a North picture with equal houses (`charts.vd.fig.bySign`) | question 8 |
| House {house}, sign {sign}, {rashi}: {grahas} / Sign {sign}, {rashi}: {grahas}; Ascendant; retrograde; no grahas | 第 {house} 宫，星座 {sign}（{rashi}）：{grahas} / 星座 {sign}（{rashi}）：{grahas}；上升；逆行；没有九曜 | the name of a box (`charts.vd.fig.box.*`, `ascendant`, `retro`, `noGrahas`) | questions 5, 11 |
| Su Mo Ma Me Ju Ve Sa Ra Ke | 日 月 火 水 木 金 土 罗 计 | the picture and the file (`charts.vd.abbr.*`, core `graha`; a style pack may replace each: `vedic.graha.<id>`) | question 4 |
| Asc; R | 上升；逆 | the picture and the file (`charts.vd.asc`, `charts.vd.retro`; style labels `vedic.asc`, `vedic.retrograde`) | question 5 |
| The North Indian chart is drawn from the Ascendant, and the Ascendant needs the birth place. Add the place, or choose the South Indian chart. | 北印度式命盘以上升点为起点，而上升点需要出生地点。请补充出生地点，或改选南印度式。 | the tab, in place of a North picture (`charts.vd.north.needsPlace`) | question 9 |
| The North Indian chart is drawn from the Ascendant, which needs the birth place: add it, or the place may not leave under this redaction setting. The South Indian chart does not need it. | 北印度式命盘以上升点为起点，而上升点需要出生地点：请补充出生地点；或按当前的脱敏设置，出生地点不能离开本机。南印度式不需要出生地点。 | Save dialog, North greyed (`charts.export.refused.place`); the server's fixed English `detail` of the `CHART_NEEDS_PLACE` finding (`apps/server/src/context/charts-export.ts`) is not translated: the screen shows this catalog string instead | question 9 |
| The Vedic chart is switched off in Settings. | 吠陀占星在设置中处于关闭状态。 | `charts.export.refused.off`; the server's fixed English `detail` of the `CHART_SYSTEM_OFF` finding | question 10 |
| The chart as the Ascendant’s sign and the signs of the nine grahas, no place name. | 命盘：上升星座与九曜所在星座，不含地名。 | Save dialog, what a file leaves (`charts.export.leaves.vedic`) | question 12 |
| Vedic chart | 吠陀命盘 | Settings > Charts > Appearance (`charts.style.family.vedic`) | question 12 |
| Birth time approximate: the Ascendant, the houses and what depends on them may be wrong. | 出生时间是大约值：上升点、宫位及相关内容可能不准。 | the header of a Vedic file (core `approxVedic`) | question 14 |

The existing words that the pictures reuse and that MM.5a already put to a reader: the tab name 吠陀占星, the graha names (the table says 罗睺 and 计都), Lagna and the rashi names. A glossary, an (i) button and a Background text for the squares are not built (the marks reuse existing term ids in a file's term list and the tab shows no (i); question 10 of `docs/handoffs/mm-5f-status.md`); they would need meanings of signs and houses, which this slice does not write. The strings the product refuses to carry, in this version and any later one: any sentence about what a sign, a house, a box, a graha, a mark or a placement means for a person; a colour or an arrow that says benefic, malefic, strong or weak; a house numeral that the picture does not draw; a score, a verdict, a remedy, a forecast.

## MM.D Dreamspell: the Chinese strings of the Dreamspell count, for a native reader (slice D-2b, 2026-11-29)

Written by the D-2b writer. The count is a **modern count (1990), not the traditional Maya count** (SPEC 12.9, round R-3a4; [ADR-0133](adr/0133-mm-dreamspell-count.md)). Every string below is **as built and unchecked by a native reader**; the zh-TW strings are made from zh-CN by `corepack pnpm i18n:zh-tw` (and by hand in core's `mesoamerican.ts` for the copied text, which agrees with the web). Nothing says what a position, a seal or a tone means (P2), and the Chinese lint refuses the character U+4F1A (none is used).

#### Questions for a native reader

1. **The label.** "Dreamspell count (modern, 1990), not the traditional count" is the owner's English label. As built: **Dreamspell 计数（现代，1990 年），不是传统计数** (zh-TW: Dreamspell 計數（現代，1990 年），不是傳統計數). The word "Dreamspell" is left in Latin letters because no established Chinese name was found with a source; a reader may know one (the sites that teach the count use several transliterations). The label must still read as "not the traditional count". Since 2026-11-29 the label is the same in the tab's table, the Markdown copy and the picture (core `dreamLabel`, the title and the file header): the picture had said 不是传统历法 (zh-TW 不是傳統曆法) and now says 不是传统计数 (不是傳統計數); the guide glossary's gloss and its quote of the label follow.
2. **"Seal" and "tone".** As built: 图腾 (zh-TW 圖騰) and 调性 (調性). The traditional count's day signs are 日符, so a different word keeps the two counts apart; 图腾 is what several Chinese sites use for the seal, to be confirmed. Is 调性 right for the thirteen tones (Magnetic to Cosmic)?
3. **"Kin".** As built: KIN in capitals, a Dreamspell word with no Chinese equivalent in use. The traditional count is never called "kin" (it is "position n of 260" in the picture slice).
4. **The five plain position words.** The cross has a centre, one place above, to the right, to the left and below the centre. As built (UI strings, not pack data): **中央, 上, 右, 左, 下** (the same in zh-TW). Are single characters clear in a table column headed 位置, or do they want 上方, 右侧, 左侧, 下方?
5. **The traditional names** (the school "Traditional position names", shown in English in every language, as the pack stores them): Destiny, Guide, Analog, Antipode, Occult. A reader decides whether a Chinese rendering is wanted and gives one (the pack holds `en` only; a pack row may carry `zh-CN`).
6. **The typed states.** "No Dreamspell kin on 29 February (the day is not counted)." as **2 月 29 日没有 Dreamspell KIN（该日不计入）。** and "The school names no Dreamspell row, so nothing is computed." as **该流派未指定 Dreamspell 行，因此不作计算。** Does 行 read as a row of a table? Does 流派 (as in the other Mesoamerican strings) fit here?
7. **The convention line.** "Convention row: default" as **约定行：default** (the row id is shown as the pack writes it), and "The Guide table is a draft." as **指引表为草稿。** The word Guide here is the pack's name of a table, not a meaning.
8. **The names of the seals and tones** (Red Dragon to Yellow Sun; Magnetic to Cosmic): English only in the pack, shown in English in every language. A reader decides whether the pack should get Chinese names (it would need a source for each).

#### Strings to check (English; Chinese as built)

| String (en) | zh-CN as built | Where | Concern |
|---|---|---|---|
| Dreamspell count (modern, 1990), not the traditional count | Dreamspell 计数（现代，1990 年），不是传统计数 | the heading of the section, the Markdown copy and the prompt variable (`charts.mm.dreamspell`, core `T.dreamspell`) | question 1 |
| Position; Kin; Tone; Seal | 位置；KIN；调性；图腾 | the column heads of the table (`charts.mm.ds.position`, `.kin`, `.tone`, `.seal`) | questions 2 and 3 |
| Centre; Top; Right; Left; Bottom | 中央；上；右；左；下 | the first column and the copied text (`charts.mm.ds.centre` to `.bottom`) | question 4 |
| No Dreamspell kin on 29 February (the day is not counted). | 2 月 29 日没有 Dreamspell KIN（该日不计入）。 | the typed state (`charts.mm.ds.leapDay`) | question 6 |
| The school names no Dreamspell row, so nothing is computed. | 该流派未指定 Dreamspell 行，因此不作计算。 | the typed state (`charts.mm.ds.notInPack`) | question 6 |
| Convention row: {row}; The Guide table is a draft. | 约定行：{row}；指引表为草稿。 | under the table (`charts.mm.ds.row`, `.draft`) | question 7 |
| The Dreamspell count (modern, 1990, not the traditional count) of the birth date: the kin, its seal and tone, and the four related kins. | 出生日期的 Dreamspell 计数（现代，1990 年，不是传统计数）：KIN 及其图腾与调性，和另外四个相关的 KIN。 | the description of `{{mesoamerican.dreamspell}}` in the prompt composer (`composer.varDesc.mesoamerican.dreamspell`) | question 1 |
| Centre: {seal}, kin {n}, tone {n} ({name}) | 中央: {seal}, KIN {n}, 调性 {n} ({name}) | one line of the copied Markdown (core `mesoamerican.ts`; the copied text keeps the ASCII colon, comma and brackets of the other Mesoamerican lines) | question 4 |


## MM.D guides and picture words: the Chinese of the Mesoamerican and Feng Shui glossaries and of the three new pictures, for a native reader (slice P2C, core phase 2, 2026-11-29)

Written by the core phase 2 writer. Two built-in guides (`mesoamerican-glossary`, `feng-shui-glossary`: 37 terms, 74 entries, all `review: draft`, `drafted_by: agent`) and the strings of the Mesoamerican birth picture and of the two Feng Shui pictures. **The Chinese text of the guides was NOT written from Chinese sources** (the drafter opened no Chinese page): it follows the app's own strings and the packs' own names. Every string below is as built and unchecked by a native reader. zh-TW is made from zh-CN by the display converter (`corepack pnpm i18n:zh-tw` for the catalogs, `toTraditional` in core for the file strings). Nothing says what a day, a lord, a position, a seal, a mansion, a star or a number means (P2).

#### Words coined for the guides (a native reader settles each)

| zh-CN | English | Where | Concern |
|---|---|---|---|
| 点杠数字 | bar-and-dot numeral (a Maya numeral) | `meso:bar-dot-numeral`, the guide `mesoamerican-glossary` | coined; is there a settled name for the numeral system? |
| 印记 | seal (of a Dreamspell kin) | `meso:seal` | **disagrees with the other two places**: the Dreamspell table of the tab says 图腾 (WORDING-REVIEW "MM.D Dreamspell", question 2); pick one word for all three |
| 音调 | tone (of a Dreamspell kin) | `meso:tone`, and the picture string `tone` ("音调 {n}") | the tab's table says 调性 (same section, question 2); pick one |
| 日（长计历） | the day column of the Long Count | the heading of `meso:long-count-day` | coined; the picture heads the fifth column "day" (日) so that kin stays the Dreamspell word |
| 流年星 | annual star | `fengshui:annual-star` | coined; the tab says 流年 for the annual plate |
| 流月盘 | monthly plate | `fengshui:monthly-plate` | coined; the picture says 流月星盘 |
| 三煞 | the Three Killings | `fengshui:three-killings` | coined as a heading; the names 劫煞, 灾煞, 岁煞 are the pack's |
| 飞行方向 | direction of flight (forward or reverse) | `fengshui:flight` | coined; the picture says 顺飞 and 逆飞 |
| 东四命与西四命 | East group and West group (one heading for the two) | `fengshui:group` | one heading for two names; check that it reads as a pair |

Kept in Latin letters because no settled Chinese form was found: baktun, katun, tun, winal, Imix, K'iche', Dreamspell, kin, and the seal and tone names. The eight mansion names (伏位, 祸害, 绝命, 六煞, 生气, 天医, 五鬼, 延年) and 劫煞, 灾煞, 岁煞 appear only as names with no gloss, exactly as the pack carries them (MM.7 questions 3 and 7 apply unchanged).

#### The words of the pictures and of the file header (as built; for the same reader)

| String (en) | zh-CN as built | Where | Concern |
|---|---|---|---|
| Mesoamerican birth day | 中美洲历法出生日 | scene title and file header line of `mesoamerican-birth` | the owner's words were "oracle of birth"; no source uses that term, so the title says birth day |
| Traditional count; position {n} of 260 | 传统历法；第 {n} 位，共 260 位 | panel A caption and the Tzolk'in cell | never "kin" for the traditional count |
| day | 日 | the fifth Long Count column | see the table above |
| Dreamspell count (modern, 1990), not the traditional count | Dreamspell 计数（现代，1990 年），不是传统计数 (zh-TW 不是傳統計數) | the label of panel B, the scene title, the file header | **the same words as the heading of the tab's table and the Markdown copy since 2026-11-29** (the picture said 不是传统历法 before); if the reader prefers 历法, the tab, the Markdown and the picture change together (MM.D Dreamspell question 1) |
| The Dreamspell count is not in this chart | 此命盘不含 Dreamspell 计数 | the typed state of panel B (no block in an older stored chart) | 命盘 for a calendar page? |
| No Dreamspell kin on 29 February | 2 月 29 日没有 Dreamspell kin | the typed state of panel B | the tab says KIN in capitals |
| Feng Shui, Eight Mansions by direction | 风水八宅方位图 | title and header of `fengshui-mansions` | |
| Feng Shui, Flying Stars plate; annual; monthly | 风水飞星盘；风水流年星盘；风水流月星盘 | titles and header of `fengshui-plate` | |
| South at the top; North at the top | 南在上；北在上 | the note under both pictures and the header option | the owner chose South at the top by default (2026-11-29) |
| Mountain star upper left, water star upper right, base star in the centre. | 左上为山盘星，右上为水盘星，中央为基盘星。 | the plate's note; the corner choice is a drawing choice | |
| Orientation; Plate: flying stars, annual, monthly | 朝向；星盘：飞星、流年、流月 | the header line of the options (core `export-strings.ts`) | 朝向 is also the app's word for card orientation (help.app.orientation) |
| The birth time is approximate: the year read may be wrong. | 出生时间为大约值：所读年份可能有误。 | the approximate-time line of a Feng Shui file (the Mesoamerican picture has none: it reads the civil date only) | |
| Mesoamerican birth day; Feng Shui, Eight Mansions compass; Feng Shui, Flying Stars plate; Calendar and cycle diagrams | 中美洲历法出生日；风水八宅方位；风水飞星盘；历法与周期图 | the save dialog's picture names (`charts.export.kind.mesoamerican-birth`, `.fengshui-mansions`, `.fengshui-plate`) and the Appearance row (`charts.style.family.cycles`) | the file's own title says 风水八宅方位图, but the catalog cannot: the zh-TW converter of the catalog (OpenCC) turns 位图 into 點陣圖 (bitmap), so the dialog says 风水八宅方位; the web writer may add a per-key override and use the longer form |
| Mesoamerican calendars; Feng Shui | 中美洲历法；风水 | the legend headings (`help.chart.group.meso`, `help.chart.group.fengshui`) (the guide scope names `settings.packs.guides.scope.mesoamerican` and `.feng-shui`, 中美洲历法 and 风水, are for the web writer to add with `NAMED` in `help/scopes.ts`) | |


## MM.D pictures: the Chinese strings of the web writer and the core files of the three new pictures, as a to-do for a native reader (slice MM.D wave 1, e2e and docs part, 2026-11-29)

Written by the MM.D e2e-and-docs writer from the strings as built: `apps/web/src/lib/i18n/zh-CN/charts.ts` (`charts.mm.pic.*`, `charts.fs.pic.*`), `apps/web/src/lib/i18n/zh-CN/settings.ts` (`settings.packs.guides.scope.mesoamerican` and `.feng-shui`) and the two core files that write the words of a saved file: `packages/core/src/chartviz/mesoamerican-birth-strings.ts` and `packages/core/src/chartviz/feng-shui-strings.ts`. **Every Chinese string below is as built and has not been checked by a native reader.** The section "MM.D guides and picture words" just above lists the guide terms and the names of the pictures (the Save dialog, the Appearance row, the file titles); this section adds the tab's own switches and sentences. zh-TW is generated (`corepack pnpm i18n:zh-tw` for the catalogs, the converter of core for the file strings). Nothing here says what a day, a position, a mansion, a star or a number means (P2).

#### Questions for a native reader

1. **命盘显示为 / 表格 / 图加表格** (the view switch of the Mesoamerican tab and of the Feng Shui tab: "Show the chart as", "Table", "Picture and table"). The same pattern as the 紫微 and Vedic tabs, with a string of its own for each tab.
2. **详细程度** and its three values on the Mesoamerican tab: **只写数符和数字 / 数符、数字和名称 / 全部细节** ("Numerals and numbers only", "Numerals, numbers and names", "Every detail"). 数符 is coined here for a Maya numeral drawn with bars and dots; the guide says 点杠数字 for the same thing. One word for the numeral should be chosen for the screen and the guide together.
3. **The same switch on the Feng Shui tab: 数字和简称 / 名称和数字 / 全部细节** ("Numbers and short names", "Names and numbers", "Every detail"). 简称 is the short form of a mansion name that the compass draws at the lowest detail.
4. **哪一端在上 / 南在上 / 北在上** ("Which end is at the top", "South at the top", "North at the top"). The owner chose South at the top as the default (2026-11-29). The core file says the same two phrases (南在上, 北在上) in the note under a picture and in the header of a file; a reader checks that 哪一端在上 reads as a question about the picture and not about a person.
5. **星盘 / 飞星 / 流年 / 流月** (the group that offers the plates a chart holds: "Plate", "Flying stars", "Annual", "Monthly"). 星盘 is also the word the core file uses for the plate in the header option (星盘：飞星、流年、流月) and 飞星盘 is its title; 流年 and 流月 are the words of the tab's tables (流年盘, 流月盘). Does 飞星 alone read as "the flying-stars plate" next to the other two?
6. **The sentence under a plate that has no annual part** (流年盘和流月盘需要在排盘设置中输入年份或日期。输入之前，星盘只显示飞星。) followed by the link 打开排盘设置 (an existing string). 排盘设置 is the word the rest of the app uses for the chart settings.
7. **The sentence when nothing can be drawn** (这张盘画不出图。表格里写明缺什么。): a plain statement that the tables say what is missing.
8. **The two reasons a figure is greyed out in the Save dialog** (八宅方位图依据命卦数画出，而这张盘没有命卦数。飞星盘不需要它。 and 星盘依据房屋的朝向或输入的年份、日期画出，而这张盘两者都没有。八宅方位图不需要它们。). A property has no Kua number; a person has no facing. The second sentence of each says the other picture is not affected.
9. **The line of what a file leaves, for each picture** (出生日期换算成的历法位置：长计历、卓尔金历、哈布历、历轮、十三日组、夜之主、年载日、阿兹特克日和 Dreamspell 计数。不含地名。 and 命卦数和按方位排列的八宅名称，或星盘上的星，由出生日期或朝向算出。不含地名。). They list names; 换算成 and 算出 say how the numbers were obtained, not what they mean.
10. **中美洲历法在设置中处于关闭状态。** and **风水在设置中处于关闭状态。** (a direct request while the system is off; a person using the page never sees it, an API client does). The server's English `detail` is fixed ("The Mesoamerican chart is switched off in Settings."), as for the Vedic chart.
11. **中美洲历法 and 风水** as the names of the two guides' scopes in Settings > Packs (`settings.packs.guides.scope.mesoamerican`, `.feng-shui`). The Chinese name of the Mesoamerican calendars (中美洲历法) is the one the tab and the legend already use.

#### Strings to check (English; Chinese as built, to be checked)

| String (en) | zh-CN as built | Where | Concern |
|---|---|---|---|
| Show the chart as; Table; Picture and table | 命盘显示为；表格；图加表格 | `charts.mm.pic.view*`, `charts.fs.pic.view*` | question 1 |
| Detail | 详细程度 | `charts.mm.pic.detail`, `charts.fs.pic.detail` | |
| Numerals and numbers only; Numerals, numbers and names; Every detail | 只写数符和数字；数符、数字和名称；全部细节 | `charts.mm.pic.detail.*` | question 2 |
| Numbers and short names; Names and numbers; Every detail | 数字和简称；名称和数字；全部细节 | `charts.fs.pic.detail.*` | question 3 |
| Which end is at the top; South at the top; North at the top | 哪一端在上；南在上；北在上 | `charts.fs.pic.orientation*` | question 4 |
| Plate; Flying stars; Annual; Monthly | 星盘；飞星；流年；流月 | `charts.fs.pic.plate*` | question 5 |
| The annual and monthly plates need a year or a date typed in the chart settings. Until then the plate shows the flying stars only. | 流年盘和流月盘需要在排盘设置中输入年份或日期。输入之前，星盘只显示飞星。 | `charts.fs.pic.noAnnual` | question 6 |
| No picture can be drawn from this chart. The tables say what is missing. | 这张盘画不出图。表格里写明缺什么。 | `charts.fs.pic.none` | question 7 |
| The compass is drawn from the Kua number, and this chart has none. The Flying Stars plate does not need it. | 八宅方位图依据命卦数画出，而这张盘没有命卦数。飞星盘不需要它。 | `charts.fs.pic.noKua` (Save dialog) | question 8 |
| The plate is drawn from the facing of a property or from a typed year or date, and this chart has neither. The compass does not need them. | 星盘依据房屋的朝向或输入的年份、日期画出，而这张盘两者都没有。八宅方位图不需要它们。 | `charts.fs.pic.noPlate` (Save dialog) | question 8 |
| The birth date as calendar positions: the Long Count, the Tzolk'in, the Haab, the Calendar Round, the thirteen-day group, the Lord of the Night, the year bearer, the Aztec day and the Dreamspell count. No place name. | 出生日期换算成的历法位置：长计历、卓尔金历、哈布历、历轮、十三日组、夜之主、年载日、阿兹特克日和 Dreamspell 计数。不含地名。 | `charts.mm.pic.leaves` (Save dialog) | question 9 |
| The Kua number and the eight mansion names by direction, or the stars of the plate, worked out from the birth date or the facing. No place name. | 命卦数和按方位排列的八宅名称，或星盘上的星，由出生日期或朝向算出。不含地名。 | `charts.fs.pic.leaves` (Save dialog) | question 9 |
| The Mesoamerican calendars are switched off in Settings. | 中美洲历法在设置中处于关闭状态。 | `charts.mm.pic.off` | question 10 |
| Feng Shui is switched off in Settings. | 风水在设置中处于关闭状态。 | `charts.fs.pic.off` | question 10 |
| Mesoamerican calendars; Feng Shui | 中美洲历法；风水 | `settings.packs.guides.scope.mesoamerican`, `settings.packs.guides.scope.feng-shui` | question 11 |

#### The two core files (to-do; every word is a candidate for the same reader)

These strings are drawn in the pictures and written in the saved files, so the screen and the file say the same. They are listed in full in the two files; this is the to-do, not a second copy.

- `packages/core/src/chartviz/mesoamerican-birth-strings.ts` (zh-CN table): the title 中美洲历法出生日, the description, 传统历法, 长计历 (with baktun, katun, tun, winal kept in Latin letters), the fifth column 日 (the picture says "day", not "kin", on purpose), 卓尔金历, 第 {n} 位，共 260 位, 哈布历, 历轮, 十三日组, 第 {n} 组，共 20 组, 夜之主, 年载日, 阿兹特克日, 对位 {id}, 对应常数, 日数, the label of the second panel **Dreamspell 计数（现代，1990 年），不是传统计数**, the five plain position words 中心, 上, 左, 右, 下, 音调 {n} and kin {n}, and the two typed states (此命盘不含 Dreamspell 计数, 2 月 29 日没有 Dreamspell kin). The calendar names are written with 曆 in zh-TW by a list of fixes in the same file (长计历, 卓尔金历, 哈布历, 历轮) and 阿兹特克 with 克.
- `packages/core/src/chartviz/feng-shui-strings.ts` (zh-CN table): the four titles (风水八宅方位图, 风水飞星盘, 风水流年星盘, 风水流月星盘), the five descriptions, 南在上 and 北在上, 左上为山盘星，右上为水盘星，中央为基盘星。, 每格一颗该盘的星。, the nine compass words (北, 东北, 东, 东南, 南, 西南, 西, 西北, 中), 命卦, 所读年份, 年份起算, 原始数, 基盘, 山, 水, 星, 向, 坐, 运, 顺飞, 逆飞, 山盘, 水盘, 流年盘，年份, 流月盘，第几月, 年份, 支, 太岁, 五黄, and the two typed states (此盘不含流年盘。, 此盘不含流月盘。). The header lines (the picture's name, the approximate-time sentence 出生时间为大约值：所读年份可能有误。, the option words 朝向 and 星盘) are in the same file.

The existing contradictions of the previous section still stand: 图腾 (the tab) against 印记 (the guide) for the seal, 调性 (the tab) against 音调 (the picture and the guide) for the tone, and 不是传统历法 against 不是传统计数 in the label of the second panel (the picture, the tab and the Markdown copy now say 计数). They are to be settled once for the screen, the guide and the file together.

## CP-3 diagram packs: the Chinese strings of the pictures of imported packs on the chart page, for a native reader (plugin phase 3, web writer 1, 2026-11-30)

Written by the web writer of plugin phase 3 (ADR-0134 item 5), in `apps/web/src/lib/i18n/zh-CN/charts.ts` (the `charts.dp.*` keys) and `zh-CN/common.ts` (the `error.DIAGRAM_*` keys); zh-TW is generated from them. Not read by a native speaker yet. The section says what a pack draws and who drew it, and nothing about what a chart means (P2). The pack's own words (its name, labels, credits) are shown as the pack gives them and are not translated here. The Chinese lint refuses 会 in these strings (the test is `charts/diagram-words.test.ts`).

#### Questions for the reader

1. **资料包** for "pack" (a diagram pack), against **扩展包** which the error sentences of the other packs use (`error.PACK_INVALID`: 扩展包未通过校验). The chart page and the guides already say 资料包 for the chart data packs; the import dialog (another writer) may say 扩展包. One word should be chosen for the screen.
2. **图示资料包** for "diagram pack" in the error sentences, and plain **资料包** in the section on the page. Is 图示 the word a reader takes for "draws a picture from a template", or would 绘图资料包 read better?
3. **来自已导入资料包的图** (the section's title, "Pictures from imported packs") and the lead sentence that says an administrator imported the pack and that the pack, not the app, draws the picture (由管理员导入、并在设置中选定的图示资料包绘制). The lead ends "这里也没有任何解读": that nothing here interprets the chart.
4. **由资料包 {id} {version} 绘制，管理员导入。** (the label that the picture is the pack's, shown under every picture and on the printed page). 绘制 for "drawn".
5. **图案 / 版式 / 文字** for the three things a credit can be about (`art`, `layout`, `text`), and **署名** for any other credit. 版式 is the arrangement of a drawing. The credit line reads "图案：许可 CC0-1.0，作者 …。用途：仅限个人 / 可共享。" 用途 is the pack's `use` (`personal` or `shared`); 可共享 says it may be copied out of the instance with the mirror, and is not a statement about the licence.
6. **详细程度** and its three values **只有标记 / 标记和名称 / 全部细节** ("Marks only", "Marks and names", "Every detail"). 标记 is the word for a mark of a figure (a focusable thing in the picture), not a "label". The three tabs with their own pictures each have their own wording (数符, 简称); a pack's picture has no word of its own for what it draws, so the plainest one is used.
7. **这个资料包已不可用。** ("This pack is not available any more.") and the three notes that go with it: **当前版本的应用读不了这个资料包，所以它什么也画不出。** (a newer grammar or a damaged file), **这个资料包是为另一版本的盘数据写的，所以它什么也画不出。** (the pack was written for another version of the chart's data) and **这个资料包画不出这张盘。**. 盘数据 is the data of the chart as the other tabs call it.
8. **The Save dialog's lines:** 由导入的资料包绘制的图：资料包从这张盘的数据画出的一切都在文件里。; 图下有一行字，写明资料包及其署名，无法关闭： (followed by the credit line itself, which is ASCII); 这个资料包读取出生地点。出生地点不得离开时，图要么不含地点，要么在资料包没有对应画法时被拒绝。 The last one says what happens to a pack that reads the birth place when the place may not leave.
9. **The refusals of the save route:** 资料包的文字或署名行里有一个字无法画成图形。可编辑文字能保留每个字。; 这个资料包读取出生地点，而出生地点没有记录，或按隐私设置不得离开，资料包又没有不含地点的画法。; 这个资料包所绘的排盘系统在设置里已关闭。
10. **The error sentences** (`error.DIAGRAM_PACK_UNKNOWN` and its four reasons, `error.DIAGRAM_ACK_REQUIRED`): 这幅图的图示资料包不可用。; …已不再安装。 (not installed); …已关闭。 (switched off); …未通过当前版本的检查，无法绘制。 (it does not pass the checks of this version); …是为另一版本的盘数据写的。 (another version of the chart's data); 导入这个图示资料包前，请先确认你有权使用并保存它。 The last asks the importer to confirm the right to use and store the pack; the import dialog has the longer sentence ("the importer is responsible for having the right to use and store it") with another writer's string.

#### Strings to check (English; Chinese as built, to be checked)

| String (en) | zh-CN as built | Where | Concern |
|---|---|---|---|
| Pictures from imported packs | 来自已导入资料包的图 | `charts.dp.title` | question 3 |
| Drawn by pack {id} {version}, imported by an administrator. | 由资料包 {id} {version} 绘制，管理员导入。 | `charts.dp.drawnBy` | question 4 |
| Detail; Marks only; Marks and names; Every detail | 详细程度；只有标记；标记和名称；全部细节 | `charts.dp.detail*` | question 6 |
| {what}: licence {licence}, by {author}. Use: {use}. | {what}：许可 {licence}，作者 {author}。用途：{use}。 | `charts.dp.credit` | question 5 |
| Source: {source} (shown as text, not as a link). | 来源：{source}（仅作文字显示，不是链接）。 | `charts.dp.source` | |
| This pack is not available any more. | 这个资料包已不可用。 | `charts.dp.gone` | question 7 |
| This version of the app cannot read this pack, so it draws nothing. | 当前版本的应用读不了这个资料包，所以它什么也画不出。 | `charts.dp.invalid` | question 7 |
| This pack was written for another version of this chart's data, so it draws nothing. | 这个资料包是为另一版本的盘数据写的，所以它什么也画不出。 | `charts.dp.incompatible` | question 7 |
| This pack could not draw this chart. | 这个资料包画不出这张盘。 | `charts.dp.cannotDraw` | question 7 |
| A picture drawn by an imported pack: whatever the pack draws from this chart's data is in the file. | 由导入的资料包绘制的图：资料包从这张盘的数据画出的一切都在文件里。 | `charts.dp.leaves` (Save dialog) | question 8 |
| A line under the picture names the pack and its credits, and it cannot be switched off: | 图下有一行字，写明资料包及其署名，无法关闭： | `charts.dp.leaves.credit` (Save dialog) | question 8 |
| This pack reads the birth place. When the place may not leave, the picture is drawn without it, or refused when the pack has no such drawing. | 这个资料包读取出生地点。出生地点不得离开时，图要么不含地点，要么在资料包没有对应画法时被拒绝。 | `charts.dp.leaves.place` (Save dialog) | question 8 |
| A character in this pack's words or credit line cannot be drawn as shapes. Editable text keeps every character. | 资料包的文字或署名行里有一个字无法画成图形。可编辑文字能保留每个字。 | `charts.dp.err.glyph` | question 9 |
| This pack reads the birth place, and no place is recorded or the place may not leave under the privacy settings, and the pack has no drawing without it. | 这个资料包读取出生地点，而出生地点没有记录，或按隐私设置不得离开，资料包又没有不含地点的画法。 | `charts.dp.err.place` | question 9 |
| The chart system that this pack draws is switched off in Settings. | 这个资料包所绘的排盘系统在设置里已关闭。 | `charts.dp.err.off` | question 9 |
| The diagram pack for this picture is not available. (and the four reasons) | 这幅图的图示资料包不可用。（以及四个原因） | `error.DIAGRAM_PACK_UNKNOWN*` | questions 1, 2, 10 |
| Confirm that you have the right to use and store this diagram pack before importing it. | 导入这个图示资料包前，请先确认你有权使用并保存它。 | `error.DIAGRAM_ACK_REQUIRED` | question 10 |

#### Settings screens for diagram packs and for glyph sets (plugin phase 3, web writer 2, 2026-11-30)

The picker "Pictures from imported packs" (Settings, Charts), the import review on the Packs page and the glyph-set upload (Settings, Charts, Mesoamerican) are in `apps/web/src/lib/i18n/zh-CN/settings.ts` (the `settings.dp.*`, `settings.glyphUp.*` and `diagrams.import.responsible` keys); zh-TW is generated. Not read by a native speaker yet. They say what a pack is, who may import it and what its credits say, and nothing about what a chart means (P2). The pack's own words (names, credits, attributions, the notes' words) are shown as the pack gives them. The Chinese lint refuses 会 in these strings (the test is `settings/diagram-settings-words.test.ts`).

##### Questions for the reader

1. **资料包 or 扩展包 for "pack" in the import dialog.** Web writer 1 chose 资料包 for a diagram pack on the chart page; the other import sentences of the dialog (`settings.packs.*`) still say 卡包, which is right for a deck and wrong for a diagram pack. This section follows web writer 1: **图示资料包** for "diagram pack", plain **资料包** inside the screens. One word for "pack" is still to be chosen for the whole Packs page.
2. **导入者有责任确保自己有权使用并保存它。** is the owner's sentence "the importer is responsible for having the right to use and store it", written as a statement about the importer (the checkbox beside it says **我已读过署名，并承担责任。**, "I have read the credits and I take responsibility"). 署名 is used for "credits" in the table heading and the checkbox, and 署名行 for the pack's one-line `attribution`.
3. **The credits table headings:** 内容 (what: 图案 / 版式 / 文字), 许可, 作者, 来源, 署名行, 用途 (可共享 / 仅限个人使用). 内容 stands for `what` (what the credit is for). The same three words 图案 / 版式 / 文字 are on the chart page (question 5 above).
4. **The notes of the P2 lint:** 关于资料包文字的提示（{count} 条） with the sentence 资料包的文字要符合“图里只有名称和数字”的规则。提示不阻止导入。 and one line for each finding: {file}，{pointer}：{category}，词语“{word}”。 The three families are named **第二人称**, **预告** and **价值判断** ("second person", "a forecast", "a value judgement"). 预告 for a pack's word that says what will happen is the plainest word found; 预测 is the other candidate.
5. **导入对整台服务器生效：每个账号都能在列表里看到这个资料包。各人自己选择之前，没有人得到它的图。** says that an import is for the whole server and that choosing is each person's own. 
6. **仅限个人使用：镜像不含它** is the badge for a pack with a personal-use credit ("Personal use only: the mirror leaves it out"). 镜像 is the plain-file mirror. With it, **有署名写明仅限个人使用：备份保留这个资料包，镜像不含它的文件。** in the review.
7. **已选，但不可用** (the group of a chosen picture whose pack is gone) and its note **不可用：资料包未安装、已关闭，或当前版本读不了它。取消勾选即可从所选中移除。**
8. **添加自备的图集** ("Add a set of your own pictures", the owner's words) and its lead, which says the pictures are for the page and not for a saved file: **这些图只显示在这个页面，不放进保存的文件。** 图集 for "glyph set" (a set of pictures for the twenty day signs); the day-sign choice above it already says 字形.

##### Strings to check (English; Chinese as built, to be checked)

| String (en) | zh-CN as built | Where | Concern |
|---|---|---|---|
| Pictures from imported packs | 来自已导入资料包的图 | `settings.dp.title` (the same words as `charts.dp.title`) | question 1 |
| The importer is responsible for having the right to use and store it. | 导入者有责任确保自己有权使用并保存它。 | `diagrams.import.responsible` | question 2 |
| I have read the credits and I take responsibility. | 我已读过署名，并承担责任。 | `settings.dp.review.ack` | question 2 |
| Imported by an administrator, for every account on this server. | 由管理员导入，服务器上的每个账号都能看到。 | `settings.dp.visible` | question 5 |
| Personal use only: the mirror leaves it out | 仅限个人使用：镜像不含它 | `settings.dp.personal` | question 6 |
| What; Licence; Author; Source; Attribution; Use | 内容；许可；作者；来源；署名行；用途 | `settings.dp.review.*` | question 3 |
| Art; Layout; Text; Shared; Personal use only | 图案；版式；文字；可共享；仅限个人使用 | `settings.dp.what.*`, `settings.dp.use.*` | question 3 |
| second person; a forecast; a value judgement | 第二人称；预告；价值判断 | `settings.dp.p2.*` | question 4 |
| Chosen, but not available | 已选，但不可用 | `settings.dp.missing` | question 7 |
| Add a set of your own pictures | 添加自备的图集 | `settings.glyphUp.title` | question 8 |
| The pictures are shown on this page only and are never put into a saved file. | 这些图只显示在这个页面，不放进保存的文件。 | `settings.glyphUp.lead` | question 8 |

##### Added later the same day: the sentence for a zip with a diagram pack and other packs

| String (en) | zh-CN as built | Where | Concern |
|---|---|---|---|
| This zip holds a diagram pack that cannot be reviewed here. A diagram pack is imported on its own, so that its credits can be read and acknowledged: choose a zip with only that pack in it. | 这个压缩包里有一个无法在这里审阅的图示资料包。图示资料包要单独导入，以便读过署名并确认：请选择只含这个资料包的压缩包。 | `settings.dp.review.alone` | Shown when the server asks for the acknowledgement of a diagram pack that the screen could not review (a zip with a deck and a diagram pack, or a review that failed). 压缩包 for "zip". |


## MM.D Wave 2 guides: the Chinese of the Vedic, numerology and Hebrew glossaries, for a native reader (slice MM.D wave 2, guide writer, 2026-11-30)

Written by the wave 2 guide writer. Three built-in guides (`vedic-glossary` 6 terms, `numerology-glossary` 8 terms, `hebrew-glossary` 5 terms: 19 terms, 38 entries, all `review: draft`, `drafted_by: agent`) that serve the Beginner-mode (i) tooltips of the Vedic dasha picture, the numerology pinnacles picture and the Hebrew year picture. **The Chinese text of these guides was NOT written from Chinese sources** (the drafter opened no Chinese page): it follows the app's own strings (`charts.vd.*`, `charts.num.*`, `charts.he.*`) and the packs' own names, and every string below is as built and unchecked by a native reader. zh-TW is made from zh-CN by the display converter (`toTraditional`; the conversion table was regenerated for the guide names). Every entry says what a word is or how a number is worked out; none says what a period, a lord, a nakshatra, a number, a pinnacle, a challenge, a debt, a lesson, a month or a day of the count means (P2). The Chinese lint refuses 会 and the guide text has none; the numerology words test also refuses 配对 (see the Hebrew table).

#### Questions for a native reader

1. **Latin letters kept.** Dasha, Nakshatra, Pada, Vimshottari, Yogini, all month names, all sefirah names and `she-be` stay in Latin letters, as the app does (MM.3b questions 1, 3 and 4 are still open). Is that right for a beginner's tooltip, or should the first mention carry a Chinese word?
2. **Words coined for these guides:** 运行周期链 (running chain), 主周期, 子周期 and 再细分周期 (the three levels), Sefirah 配对 (a heading), and the names 复合数 and 任一步 for the two debt rules `compound` and `any-step`. Is each a word a reader would know?
3. **配对.** The app writes the pairing of an Omer day as 配对 (`charts.he.pairing`), but the numerology words test refuses 配对 (matchmaking). The Hebrew guide follows the app. Keep, or use 组合?
4. **Numerology "compound".** The entry says the compound is the total a reduction starts from (for 58, 13 and 4 the compound is 58), which is what the code does; the brief of this guide had worded it as "the sum before the last reduction". Does 复合数 with this sentence read right?
5. **度 and 分** for degree and minute of arc (13 度 20 分, 3 度 20 分): is 分 clear next to 度 in an astrology text, or should it say 角分?
6. **大运 and 大限** are not used for the dasha periods on purpose (they are 八字 and 紫微 words, and the Vedic catalog test refuses them). The periods are called 周期. Agreed?

The guide scope names (`settings.packs.guides.scope.vedic`, `.numerology`, `.hebrew`) are 吠陀占星, 数字命理 and 希伯来历 (zh-TW 吠陀占星, 數字命理 and 希伯來曆; en Vedic astrology, Numerology, Hebrew calendar).

#### Vedic glossary (6 terms): `vedic-glossary`

Guide name: 吠陀占星术语 (en: Vedic glossary). Guide description: 吠陀占星 Dasha 图里的词指什么、怎样计数或排列：Dasha、层级、余额、运行周期链、Nakshatra 和 Pada。只讲词是什么，不讲任何周期、主星或 Nakshatra 的含义。

| Term id | zh-CN term | short | body (paragraphs joined with " / ") | Concern |
|---|---|---|---|---|
| `vedic:dasha` | Dasha | 一个固定的主星环，每位主星有一个年数。第一个周期属于出生时月亮所在 Nakshatra 的主星，之后的周期按环的次序排下去。图中用横条画出。 | Dasha 表是一个主星环，每位主星有一个年数。本应用有两张表：Vimshottari 有九位主星，即七颗行星加罗睺和计都，合计 120 年；Yogini 有八位主星，每位是一个 yogini 名称，在资料包里各对应一颗行星，合计 36 年。 / 出生时月亮的恒星黄经落在 27 个 Nakshatra 之一里，每个 Nakshatra 对应环中的一位主星，这位主星的周期是第一个。之后的周期按环的次序接续，每个周期的长度就是该主星的年数。年数换算成日数时，用设置里选定的一年长度。 | Dasha, Yogini and Vimshottari stay in Latin letters, as `charts.vd.dasha` does; 七颗行星加罗睺和计都 for "the seven planets with Rahu and Ketu"; no yogini name is glossed |
| `vedic:period-level` | 层级 | 周期在嵌套中的深度。第 1 层是主周期，第 2 层是它里面的子周期，第 3 层是子周期里的再细分周期。图中用嵌套的横条画出各层。 | 一个周期按环的次序分成若干份，每位主星一份，从这个周期自己的主星开始。每一份的长度是这个周期的长度乘该份主星的年数，再除以这张表的总年数。各份正好填满这个周期。 / 保存下来的周期树最深到第 3 层，第 4 和第 5 层只能在运行周期链里读到。设置决定盘读几层，可选 1 至 5 层，默认是 3 层。 | 层级 is the app's word (`charts.vd.level`); 主周期, 子周期 and 再细分周期 are coined; 大运 and 大限 are left out on purpose (other traditions' words) |
| `vedic:balance` | 出生时的余额 | 出生时第一个周期还没有走完的部分，按盘里的写法：同一段长度，写成年数，也写成日数。 | 第一个周期在出生之前就已开始。它的起点由出生时月亮已走过本 Nakshatra 的多少决定：已走过的份额乘主星年数，落在出生之前；还没走过的份额乘主星年数，落在出生之后。后一部分就是余额。 / 盘里用两个单位写余额，年和日。这是同一段长度的两种写法，不是两段长度相加。日数等于年数乘设置里的一年长度。 | 余额 is the app's word (`charts.vd.balance`); is "same length in two units" clear to a reader of 年数 and 日数? |
| `vedic:running-chain` | 运行周期链 | 包含计算日期的各个周期，每一层一个，从第 1 层往下排。图中在横条上标出这个日期。 | 一个周期的起点不晚于这个日期、终点晚于这个日期，就包含这个日期。周期链为盘读取的每一层列出一个这样的周期，并写明它的主星、起点和终点。 / 这个日期是盘的计算时刻（UTC），不是出生日期。如果日期落在盘所保存的这一圈主星环之外，即第一个周期开始之前或最后一个周期结束之后，就没有周期链。 | 运行周期链 is coined (the app says 在计算时刻运行的周期); 计算时刻 is the app's word for the as-of date |
| `vedic:nakshatra` | Nakshatra | 黄道圈的 27 等份之一，每份 13 度 20 分，从恒星黄道的 0 度数起，各有名称，第一个是 Ashvini。 | 27 份从 Ashvini 到 Revati 依次相接。一个黄经落在哪一份，用它距 0 度的度数除以 13 度 20 分来求；恰好在分界上的点属于后一份。资料包里没有第 28 份。 / 这里的黄道是恒星黄道，所以设置里的岁差值（ayanamsa）决定每一条分界的位置。图中要用月亮所在的 Nakshatra 来找出 Dasha 的第一个周期。 | Nakshatra stays Latin (`charts.vd.nakshatra`); 岁差值 is the app's word for ayanamsa; 黄经 and 黄道圈 for the longitude and the circle |
| `vedic:pada` | Pada | 一个 Nakshatra 的四分之一，宽 3 度 20 分，编号 1 至 4。整个圆周共有 108 个。 | 圆周分成 108 份，每份 3 度 20 分。Pada 是这一份在所属 Nakshatra 里的位置，1 至 4；Ashvini 的第 1 个 Pada 从 0 度开始。应用把 Pada 记在 Nakshatra 旁边。 | Pada stays Latin (`charts.vd.pada`); 度 and 分 for degree and minute of arc: is 分 clear here? |

#### Numerology glossary (8 terms): `numerology-glossary`

Guide name: 数字命理术语 (en: Numerology glossary). Guide description: 数字命理图和标签页里的词指什么、各个数字怎样由日期或拼写算出。只讲数字怎样算，不讲任何数字、巅峰数、挑战数、业力债数或业力课题的含义。

| Term id | zh-CN term | short | body (paragraphs joined with " / ") | Concern |
|---|---|---|---|---|
| `numerology:life-path` | 生命路径数 | 只由出生日期算出的一个数，并附上它的复合数。流派规定日期的两种相加方式之一；所选的大师数集合含有某个数时，化简到它就停下。 | 本应用有两种算法。“各部分先化简”：日、月、年各自化简（所选大师数集合里的数保留），再相加，再化简。“全部数字相加”：把年、月、日的每一位数字相加，再化简。同一个日期用两种算法，结果可以不同。 / 盘里的数字是化简的结果，复合数是最后一次化简开始时的那个和。只读取公历日期，不读取时辰、地点或姓名。 | 生命路径数 is the app's word; 各部分先化简 and 全部数字相加 are the app's two method labels (`charts.num.lp.*`) |
| `numerology:pinnacle` | 巅峰数 | 由出生的月、日、年算出的四个数之一，每个对应一段年龄。图中把它们画成沿年龄线排开的四段。 | 月、日、年各自化简，并保留大师数。第一个巅峰数是月加日，第二个是日加年，第三个是前两个相加，第四个是月加年。每个和再化简一次，并附上复合数。 / 年龄按资料包表里的规则：第一段在 36 减去化为个位数的生命路径数处结束，第二段和第三段各长 9 年，第四段没有终点。 | 巅峰数 is the app's word; 化为个位数 for "reduced to one digit" |
| `numerology:challenge` | 挑战数 | 由出生的月、日、年之间的差算出的四个数之一，各先化为个位数。差为 0 就记作 0。应用不给它们附上年龄。 | 先把月、日、年各自化为个位数，不保留大师数。第一个挑战数是月与日的差，第二个是日与年的差，第三个是前两个差之间的差，第四个是月与年的差。 / 差一律不带正负号，所以没有负的挑战数，也可以是 0。图中把四个数排成一行，不写年龄。 | 挑战数 is the app's word; 差一律不带正负号 for "without its sign" |
| `numerology:compound-number` | 复合数 | 一次化简开始时的那个和，写在化简后的数字旁边。例如 58 化简时经过 13，最后得 4；旁边写的复合数是 58。 | 化简一个数，就是把它的各位数字一次次相加，直到只剩一位；遇到所选大师数集合里的数就立即停下。复合数是这次化简开始时的总数：日期各部分化简后的和，或拼写各字母数值的和。生日数的复合数就是当月的日子。 / 已经是个位数的数，或者大师数，也带着它由来的复合数。化简途中的各个总数，例如 58 途中的 13，本身不是复合数，不过业力债数的“任一步”规则要读到它们。 | 复合数 is the app's word; the entry says the compound is the total the reduction starts from (for 58, 13 and 4 the compound is 58), which the brief of this guide worded as "before the last reduction" |
| `numerology:master-number-set` | 大师数 | 化简到这些数就停下、不再相加各位数字的数。资料包有三套集合：11、22 和 33；11 和 22；以及空集合。盘里写明所用的一套。 | 化简遇到集合里的数就立即停下，不再化为个位数。不在集合里的数继续化简：44 不在任何一套里，化简得 8。资料包的毕达哥拉斯流派用 11、22 和 33；迦勒底流派不用，所以每个总数都化为个位数，复合数写在旁边。设置里可以改选另一套。 / “大师”是传统对集合里的数的叫法；本应用不给它附加任何说法，这个集合只是算术里的一条停止规则。 | 大师数 is the app's word (`charts.num.masters`); 毕达哥拉斯 and 迦勒底 are the app's names of the two schools |
| `numerology:bridge` | 桥梁数 | 盘里两个数之间的差（不带正负号），两个数各先化为个位数。哪两个数配成一对，由流派决定。 | 只用已经算出的数字。资料包的毕达哥拉斯流派把生命路径数与表达数配成一对，把灵魂渴望数与人格数配成一对；资料包里的另一套把生命路径数与表达数配成一对，把生命路径数与生日数配成一对。 / 一对数字里只要有一个算不出来，例如条目上没有输入拼写，这一对就不写成数字，盘里改为说明原因。 | 桥梁数 is the app's word; 配成一对 is used for "pairs", not the word 配对 of the numerology refused list |
| `numerology:karmic-debt` | 业力债数 | 资料包列出的四个数（13 和 14，16 和 19）之一，出现在生日数、生命路径数或表达数的复合数里。盘里写明找到哪个数，以及出自这三者中的哪一个。 | 资料包检查生日数、生命路径数和表达数的复合数。“复合数”规则下，复合数本身必须是这四个数之一；“任一步”规则下，化为个位数途中的任何一个总数都算：58 化简时先得 13 再得 4，所以途中找到了 13。资料包的两个流派都用“复合数”规则。 / 只有这三个数都算得出来时才列出清单，因为缺一个数不等于没有业力债数。“业力”是传统的叫法；本应用不给它附加任何说法，也不说业力债数除了在算术里的位置之外是什么。 | 业力债数 is the app's word; 任一步 and 复合数 name the two rules `any-step` and `compound` (the app has no Chinese name for them: coined) |
| `numerology:karmic-lesson` | 业力课题 | 字母表数值范围内（毕达哥拉斯表是 1 至 9）、输入的拼写里没有任何字母取到的数值。盘里按从小到大列出剩下的这些数值。 | 资料包的字母表给每个字母一个数值。毕达哥拉斯表的范围是 1 至 9，迦勒底表是 1 至 8。应用读取条目上输入的拉丁字母拼写，业力课题就是这个范围内、拼写里没有任何字母取到的数值。 / 没有任何字母的拼写没有清单。盘里不保存拼写本身。“业力”是传统的叫法，本应用不给它附加任何说法。 | 业力课题 is the app's word; 课题 for "lesson" |

#### Hebrew calendar glossary (5 terms): `hebrew-glossary`

Guide name: 希伯来历术语 (en: Hebrew calendar glossary). Guide description: 希伯来历年图里的词指什么、怎样计数或排列：月、闰年、俄梅珥计数、某一天的配对，以及连接两个名称的词。只讲词是什么，不讲任何月、日或名称的含义。

| Term id | zh-CN term | short | body (paragraphs joined with " / ") | Concern |
|---|---|---|---|---|
| `hebrew:month` | 月（希伯来历） | 希伯来历一年里 12 个或 13 个月之一，按历法的次序从 Tishri 起排。图中按这个次序列出各月，并标出日期所在的月。 | 平年有 12 个月，闰年有 13 个月。次序从 Tishri 起。平年依次是 Tishri、Heshvan、Kislev、Tevet、Shevat、Adar、Nisan、Iyar、Sivan、Tammuz、Av 和 Elul；闰年用 Adar I 和 Adar II 代替 Adar。 / 一个月有 29 日或 30 日。Heshvan 和 Kislev 的长度随这一年的长度而定，其余各月长度固定。月名取自资料包，照原样写出，这里不作解释。 | month names stay Latin (MM.3b question 1 is open); 平年 and 闰年 are the app's words (`charts.he.common`, `charts.he.leap`) |
| `hebrew:leap-year` | 闰年（希伯来历） | 有 13 个月的希伯来历年，每 19 年里有 7 个。应用由年份算出：年份的 7 倍加 1，除以 19，余数小于 7，就是闰年。 | 闰年里，Adar 月由 Adar I 和 Adar II 两个月代替，全年 383 至 385 日，平年则是 353 至 355 日。月键 adar-i 和 adar-ii 只在闰年出现，adar 只在平年出现。 / 19 年里有 7 个闰年，是历法本身的算术。应用不再就闰年多说什么。 | 闰年 is the app's word; "13 个月的年" as an alias |
| `hebrew:omer` | 俄梅珥计数 | 从 1 数到 49 的日子计数。第 1 天是 Nisan 16 日，第 49 天是 Sivan 5 日，其余日期都在计数之外。一日设为从日落起算时，计数在日落时进一天。 | 应用从出生日期的希伯来历日期读出这一天是计数的第几天。第一天在代码里固定为 Nisan 16 日。49 天是七个星期，每个星期七天：星期数是天数除以 7 再进位取整，星期里的第几天是计数在这个星期里剩下的天数。 / 计数之外的日期没有这个数。一日设为从日落起算时，日期，也就是计数的天数，取决于出生地点，所以不能带出出生地点的文件里没有这一项。 | 俄梅珥计数 is the app's word (`charts.he.omer`); Nisan 16 日 follows the app's string `charts.he.omerOutside` |
| `hebrew:sefirah-pairing` | Sefirah 配对 | 计数中某一天的名称，由七个名称里的两个组成：星期里的第几天定出内侧的一个，第几个星期定出外侧的一个，例如 “Hesed she-be-Gevurah”。 | 七个名称按星期和星期里各天的次序是：Hesed、Gevurah、Tiferet、Netzach、Hod、Yesod 和 Malkhut。第 1 天是 Hesed she-be-Hesed，第 2 天是 Gevurah she-be-Hesed，第 8 天是 Hesed she-be-Gevurah。七个名称乘七，共 49 个配对。 / 配对只是一个名称：应用不翻译它，也不说它代表什么。 | Sefirah 配对 is coined as a heading from the app's 配对 (`charts.he.pairing`); **配对 is also a word the numerology words test refuses (matchmaking)**: is 配对 right here, or a plainer 组合? |
| `hebrew:she-be` | she-be | 俄梅珥配对名称里连接内侧名称和外侧名称的词，例如 “Hesed she-be-Gevurah”。应用照原样写出，不作解释。 | 配对名称里，内侧的 sefirah 在前，接着是 she-be，最后是外侧的 sefirah。资料包也用同样的次序，以拉丁字母写出每个配对的键：内侧、she-be、外侧。 / 这个词在应用的每一种语言里都保持原样，不翻译，因为应用对配对名称不作任何说明。希伯来历标签页里的七十二名与它无关。 | kept as written in every language (MM.3b question 4); the guide says it is not translated and the 72 names are not part of it |


## MM.D Wave 2 pictures: the Chinese strings of the web writer (dasha bars, nakshatra ring, pinnacles, Hebrew year), as a to-do for a native reader (slice MM.D wave 2, web part, 2026-11-30)

Every new string of `apps/web/src/lib/i18n/zh-CN/charts.ts` (and the three group names of `help.ts`) for the four pictures. Names and numbers only (P2); no 会; `Dasha`, `Nakshatra` and `Pada` stay Latin as the tabs write them. zh-TW is generated from zh-CN (`corepack pnpm i18n:zh-tw`). The words INSIDE the pictures are core's own tables (`vedic-dasha-strings.ts`, `vedic-nakshatra-strings.ts`, `numerology-pinnacles-strings.ts`, `hebrew-year-strings.ts`), listed in the core writers' own sections; the page draws exactly those, except the Hebrew sentence below.

| Key | zh-CN | en | Concern |
|---|---|---|---|
| `charts.export.kind.vedic-dasha` | 吠陀·Dasha 周期 | Vedic, dasha periods | Same pattern as `vedic-north` (吠陀·北印度式). |
| `charts.export.kind.vedic-nakshatra` | 吠陀·Nakshatra 环 | Vedic, nakshatra ring | 环 is the word core's title uses (吠陀 Nakshatra 环). |
| `charts.export.kind.numerology-pinnacles` | 数字命理巅峰数与挑战数 | Numerology, pinnacles and challenges | 巅峰数 and 挑战数 are the tab's words. |
| `charts.export.kind.hebrew-year` | 希伯来历年与俄梅珥计数 | Hebrew year and Omer count | The tab writes 俄梅珥计数 and 希伯来历. |
| `charts.vd.layout.dasha` | Dasha 周期（条形） | Dasha periods (bars) | An option of the "Layout" choice (版式) beside 北印度式（菱形） and 南印度式（方形）; 条形 for the bars. |
| `charts.vd.layout.nakshatra` | Nakshatra 环 | Nakshatra ring | 环 for the ring. |
| `charts.vd.nk.table` | 各行星所在的 Nakshatra | Nakshatra of each graha | Heading of the table twin of the ring; 行星 is the tab's word for a graha (`charts.vd.graha`). |
| `charts.vd.nk.number` | 环上序号 | Number in the ring | Column head: the number 1 to 27 of the part. |
| `charts.he.pic.sefirot` | 计数的七个名称，按次序 | The seven names of the count, in order | Caption of the table of the seven names; the names themselves are the payload's. |
| `charts.pic.view` | 命盘显示为 | Show the chart as | The same words as the Mesoamerican, Feng Shui and Vedic tabs. |
| `charts.pic.viewTable` | 表格 | Table | |
| `charts.pic.viewPicture` | 图加表格 | Picture and table | |
| `charts.pic.detail` | 详细程度 | Detail | |
| `charts.pic.detail.glyphs` | 数字和简称 | Numbers and short names | The Feng Shui word. |
| `charts.pic.detail.labelled` | 名称和数字 | Names and numbers | The Feng Shui word. |
| `charts.pic.detail.full` | 全部细节 | Every detail | |
| `charts.pic.none` | 这张盘画不出图。表格里写明缺什么。 | No picture can be drawn from this chart. The tables say what is missing. | The Feng Shui sentence; shown when core cannot draw a scene. |
| `charts.pic.leaves.dasha` | Dasha 各周期的主星和起止日期，以及出生时的余数，由出生日期和时间算出。不含地名。 | The lords of the dasha periods with their dates, and the balance at birth, worked out from the birth date and time. No place name. | A line of the dialog "what leaves the system". 余数 for the balance (core's picture says 出生时余下). |
| `charts.pic.leaves.nakshatra` | 27 个 nakshatra 的名称，和九曜在环上的位置，由出生日期和时间算出。不含地名。 | The 27 nakshatra names and the nine grahas at their places in the ring, worked out from the birth date and time. No place name. | 九曜 for the nine grahas (the squares' word). |
| `charts.pic.leaves.pinnacles` | 生命路径数、四个巅峰数及其年龄、四个挑战数，由出生日期算出。不含地名。 | The life path number, the four pinnacle numbers with their ages and the four challenge numbers, worked out from the birth date. No place name. | |
| `charts.pic.leaves.hebrew` | 希伯来历本年的各月、日期所在的月与日；日期在计数内时，另有俄梅珥计数的日序。由出生日期算出（以日落起算时还用到出生地点）。不含地名。 | The months of the Hebrew year, the date among them and, when the date is in the count, the day of the Omer count, worked out from the birth date (and the birth place, when the day turns at sunset). No place name. | Says honestly that the sunset rule reads the place (the server's gate may withhold the date). |
| `help.chart.group.vedic` | 吠陀占星 | Vedic astrology | Heading of the symbol legend for the namespace `vedic`. |
| `help.chart.group.numerology` | 数字命理 | Numerology | Heading of the legend. |
| `help.chart.group.hebrew` | 希伯来历 | Hebrew calendar | Heading of the legend. |

**Page and file differ in one sentence, on purpose.** A date that turns at sunset and may not leave without the birth place is one frame with one sentence. The page says it in the tab's own words (`charts.he.withheld`, with its full stop taken off): 未列出：此日期以日落起算，取决于出生地点，而出生地点不在此次导出范围内。 A saved file says core's sentence (未列出：此日期以日落起算，与出生地点有关，而此图不含出生地点) because three characters of the tab's sentence (导 范 围) are outside the outlined character set. A native reader may want one sentence for both; changing the file's means regenerating the set.


## MM.D Wave 3 guides: the Chinese of the KP glossary and of the new entries of the Vedic, Western and Feng Shui glossaries, for a native reader (slice MM.D wave 3, guide writer, 2026-11-30)

Written by the wave 3 guide writer. One new built-in guide (`kp-glossary`, scope `kp`, 5 terms) and 10 new terms in three existing guides (`vedic-glossary` 1.1.0: `vedic:bindu`, `vedic:sarva`; `western-astrology-glossary` 1.2.0: `element:fire|earth|air|water` and `modality:cardinal|fixed|mutable` under two new namespaces; `feng-shui-glossary` 1.1.0: `fengshui:mountain`), and `fengshui:direction` rewritten: 15 new terms and 1 rewritten, 32 entries in all (one for each of `en` and `zh-CN`), every one `review: draft`, `drafted_by: agent`. They serve the Beginner-mode (i) tooltips of the Vedic Ashtakavarga picture, the KP sub lord picture, the Western counts grid and the Feng Shui ring of the 24 mountains. **The Chinese text was NOT written from Chinese sources** (the drafter opened no Chinese page): it follows the app's own strings (`charts.vd.*`, `charts.kp.*`, `charts.wc.*`) and the packs' own names, and every string below is as built and unchecked by a native reader. zh-TW is made from zh-CN by the display converter (`toTraditional`; the conversion table was checked with `corepack pnpm i18n:zh-tw --check`). Every entry says what a word is, how a count is made or how a lord is found; none says what a point, a lord, a cusp, an element, a modality or a mountain means (P2). The Chinese lint refuses 会 and the guide text has none. The KP guide has **no entry for a significator or a ruling planet** (the app computes neither, SPEC 12.17), and no mountain name is glossed, listed with a meaning or translated.

#### Questions for a native reader

1. **The four KP level names disagree between the tab and the picture.** The tab's catalog says 星座守护星, Nakshatra 守护星, 细分守护星 and 再细分守护星 (`charts.kp.*`); the picture's own strings (core `kp-sublords-strings.ts`, not written by this guide) say 星座主星, 星宿主星, 分主星 and 分分主星. The MM.5c review asked that 主星 (a 紫微 term) and 星宿 (also the 二十八宿) not be reused. The guide follows the tab and lists the picture's words as aliases. Which set is right, and should the picture follow the tab?
2. **守护星环** is coined in the KP entries for the ring of nine lords. The Vedic guide calls the dasha ring 主星环. One word for both?
3. **Rahu and Ketu** are written in Latin letters in the KP entries, as the KP picture writes them; the Vedic guide writes 罗睺 and 计都. One form for both?
4. **点（Bindu）** is coined as the heading of the Ashtakavarga point; the app writes only 点数 for the count. Is 点 alone clear next to 上升点 and 月交点, which also end in 点?
5. **元素 and 模式 entries.** The headings 火（元素）, 土（元素）, 风（元素）, 水（元素） and 本位（模式）, 固定（模式）, 变动（模式） add the bracket to the app's words (`charts.wc.*`) to tell them from the planets and the 八字 elements, and the body calls a set of signs a 组 (the app says 分类 for the column of its table). Is 组 right, and should the bracket stay?
6. **Sign names.** The Western entries write the signs with 座 (白羊座), as the Western guide does; the counts picture writes 白羊 without it. The KP and Ashtakavarga entries keep the Sanskrit names (Mesha ...) as the tabs do. Agreed?
7. **山（二十四山）.** The picture says 山 and 二十四山; the older Feng Shui entries write 24山 with Arabic digits, and so does the new one. One form for all?
8. **度 and 分** for degree and minute of arc (13 度 20 分): the same question as Wave 2 question 5.
9. **普拉西德制 and 波菲利制** for Placidus and Porphyry are the app's words; 后端 for "the backend" in the cusp entry is plain. Does the cusp sentence about the polar circle read as a note about a calculation?

#### Vedic glossary, 1.1.0 (2 new terms of 8): `vedic-glossary`

| Term id | zh-CN term | short | body (paragraphs joined with " / ") | Concern |
|---|---|---|---|---|
| `vedic:bindu` | 点（Bindu） | Ashtakavarga 表里计数的一个点。一张表为十二个星座各记一个点数，从 0 到 8；图中把它写成该星座格子里的一个数字。 | Ashtakavarga 是按星座记点数的一组表，共有八张：太阳、月亮、火星、水星、木星、金星、土星各一张，上升点一张。每张表有八个来源，就是这七颗行星和上升点。资料包为每个来源列出给出一个点的宫位。宫位从来源所在的星座起算，并且计入这个星座本身，所以第 1 宫就是它所在的星座；每个来源给列表中每个宫所落入的星座各一个点。 / 一个星座在一张表里的点数，是八个来源给它的点的个数，是 0 到 8 的整数。上升点是每张表的来源，所以出生地点不详、或者出生地点不随文件带出时，应用不画出任何数字。应用把每个点数写成一个数字，从不把一张表的十二个点数加在一起，也不在任何数字上做标记。 | 点（Bindu） is coined as a heading: the app writes only 点数 for the count and never the word Bindu; is 点 alone clear next to 上升点 and 月交点, which also end in 点? 星座 is used for the sign (the picture says 星座, the app caption keeps Rashi in Latin letters); 宫位 for the houses of a table's list, as the Vedic tab does |
| `vedic:sarva` | 七曜相加（Sarva） | 把太阳到土星的七张表按星座逐个相加得到的点数。上升点的表不相加。图中在十二个格子里各写一个数字。 | 对每个星座，把太阳、月亮、火星、水星、木星、金星和土星这七张表给它的七个点数加成一个数字。上升点的表列在它们旁边，不计入这个和。和是按星座逐个求的，所以共有十二个，从 Mesha 起。 / 应用不对这十二个数字做合计，不设门槛，也不在任何星座上做标记。它所加的表依赖出生地点，所以没有出生地点就不画这张图。 | 七曜相加 is the app's word (`charts.vd.sevenAdded`); Sarva in brackets is the tradition's word and is not glossed; 七曜 for the seven grahas follows the app |

#### KP glossary (5 terms): `kp-glossary`

Guide name: KP 术语 (en: KP glossary). Guide description: KP 分主星图里的词指什么、怎样查出：星座守护星、Nakshatra 守护星、细分守护星、再细分守护星和宫头。只讲守护星怎样按黄经在 249 段的表里查出，不讲守护星或宫头的含义。

| Term id | zh-CN term | short | body (paragraphs joined with " / ") | Concern |
|---|---|---|---|---|
| `kp:sign-lord` | 星座守护星 | 一个黄经的第一级守护星：资料包的十二星座表为它所在的星座指定的那一位。星座是恒星黄道上的 30 度，从 0 度数起。 | 资料包把十二个星座从 Mesha 起一一列出，每个星座一位守护星：Mesha 和 Vrischika 是火星，Vrishabha 和 Tula 是金星，Mithuna 和 Kanya 是水星，Karka 是月亮，Simha 是太阳，Dhanu 和 Meena 是木星，Makara 和 Kumbha 是土星。一个黄经所在的星座，是它距 0 度的度数除以 30 后取整数部分。 / 守护星在这里只是表里的一个名称，只由星座查出：Nakshatra 守护星、细分守护星和再细分守护星是分别从 Nakshatra 和表中的段查出的。应用对守护星不作任何其他说明。黄道是恒星黄道，岁差值采用克里希那穆提岁差（Ayanamsa）。 | the tab's word (`charts.kp.signLord`); the picture says 星座主星; Rahu and Ketu stay in Latin letters as the KP picture writes them (the Vedic guide writes 罗睺 and 计都); the twelve sign names stay in Latin letters as the tab shows them |
| `kp:star-lord` | Nakshatra 守护星 | 一个黄经的第二级守护星：守护星环赋予它所在 Nakshatra 的那一位。共有 27 个 Nakshatra，每个宽 13 度 20 分，环在其间用了三遍。 | 九位守护星按资料包的次序排成一个环：Ketu、金星、太阳、月亮、火星、Rahu、木星、土星、水星。第 1 个 Nakshatra 即 Ashvini 取环中的第一位，第 2 个取下一位，依次类推，27 个 Nakshatra 把这个环用了三遍。一个黄经所在的 Nakshatra，是它距 0 度的度数除以 13 度 20 分后取整数部分；恰好在分界上的点属于后一个 Nakshatra。 / 这个环和它的次序，与吠陀页签里 Vimshottari Dasha 所用的相同。同一个环也把一个 Nakshatra 分成若干段（见细分守护星）。图中下条画出这 27 个 Nakshatra，每一个都对应它的守护星。 | the tab's word is Nakshatra 守护星; the picture says 星宿主星, with 星宿 also the 二十八宿 (MM.5c question 2); 守护星环 is coined for the ring of nine lords (the Vedic guide says 主星环 for the dasha ring) |
| `kp:sub-lord` | 细分守护星 | 一个黄经的第三级守护星：它所在的那一段（249 段的表中的一段）的守护星。每个 Nakshatra 分成九段，每位守护星一段；星座分界把其中六段一分为二。 | 每个 Nakshatra 的九段从这个 Nakshatra 自己的守护星开始，沿守护星环排下去。每一段占这个 Nakshatra 的份额，等于它的守护星年数占环的 120 年的份额，所以九段正好填满这个 Nakshatra 的 13 度 20 分。27 个 Nakshatra 乘 9 得 243 段。星座分界落在某一段里面时，把这一段分成两半，共有六处，所以表共有 249 段。 / 一个黄经属于起点不晚于它、终点晚于它的那一段，所以恰好在分界上的点属于后一段。图中上条按各段的弧度画出宽度，每一段对应它的细分守护星。 | the tab's word (`charts.kp.subLord`); the picture says 分主星; 度 and 分 for degree and minute of arc (Wave 2 question 5 applies); the numbers 243, 249 and 120 are the pack's |
| `kp:sub-sub-lord` | 再细分守护星 | 一个黄经的第四级守护星：它所在细分段再分出的那一小段的守护星。整个细分段从细分守护星起按环分成九份，每份占该守护星年数在 120 年里的份额。 | 黄经所在的细分段分成九份，从细分守护星开始，沿守护星环排下去，每份占细分段的份额，等于它的守护星年数占环的 120 年的份额。被分的是整个细分段，不是星座分界切开后留下的那一块，所以一段被星座分界切成的两块，共用同一套九份。 / 设置可以不列这一级：关闭后这一级留空，其余三级不变。图中不画这一级，页签里的表格列出它。 | the tab's word (`charts.kp.subSubLord`, `charts.set.kpSubSub`); the picture says 分分主星; the sentence on the setting says only that it can leave the level out |
| `kp:cusp` | 宫头 | 宫的起点，由出生地点和时刻算出，写成恒星黄经。共十二个，从第 1 个起编号。每个宫头像行星一样，按它的黄经在表里查出各级守护星。 | 宫头是出生地点的普拉西德制宫头，用与天体相同的岁差值换到恒星黄道，从 1 起编号。在极圈内，普拉西德制没有定义，后端改给波菲利制宫头，盘上注明这一点。宫头需要出生地点：没有出生地点，或者出生地点不随文件带出时，不画宫头，图里写明原因。 / 宫头的查法与行星相同：黄经决定它的星座守护星、Nakshatra 守护星、细分守护星和再细分守护星，用的是同一张 249 段的表。图中行星标在一行的上方，宫头标在一行的下方，各在各自的黄经上。 | the tab's word (`charts.kp.cusp`), the picture says the same; 普拉西德制 and 波菲利制 are the app's words for Placidus and Porphyry; 后端 (the calculation backend) is plain |

#### Western glossary, 1.2.0 (7 new terms of 80): `western-astrology-glossary`, namespaces `element` and `modality`

| Term id | zh-CN term | short | body (paragraphs joined with " / ") | Concern |
|---|---|---|---|---|
| `element:fire` | 火（元素） | 计数表四行中的一行，由三个星座组成：白羊座、狮子座和射手座。天体统计在它所在星座那一行。 | 十二个星座从白羊座起按黄道次序排列，依次序分成四组，每组三个。第 1、5、9 个星座是火组：白羊座、狮子座和射手座。第 2、6、10 个星座是土组，第 3、7、11 个星座是风组，第 4、8、12 个星座是水组。 / 每个星座在两种分组里各属于一组，所以计数表十二个格子（一行与一列的交叉）各含恰好一个星座。每个天体只统计一次，统计在它所在星座那一行，四个角点不统计。恒星盘里的星座是恒星星座。应用只给这一组一个名称，不说这个名称代表什么。 | 火（元素）, 土（元素）, 风（元素）, 水（元素）: the app's words 火 土 风 水 (`charts.wc.*`) with （元素） added to tell the entry from the planets and the 八字 elements; 组 for a set of signs is coined (the app says 分类 for the column of the table); signs are written with 座 as the Western guide does, the picture without it |
| `element:earth` | 土（元素） | 计数表四行中的一行，由三个星座组成：金牛座、处女座和摩羯座。天体统计在它所在星座那一行。 | 十二个星座从白羊座起按黄道次序排列，依次序分成四组，每组三个。第 2、6、10 个星座是土组：金牛座、处女座和摩羯座。第 1、5、9 个星座是火组，第 3、7、11 个星座是风组，第 4、8、12 个星座是水组。 / 每个星座在两种分组里各属于一组，所以计数表十二个格子（一行与一列的交叉）各含恰好一个星座。每个天体只统计一次，统计在它所在星座那一行，四个角点不统计。恒星盘里的星座是恒星星座。应用只给这一组一个名称，不说这个名称代表什么。 | same as 火 |
| `element:air` | 风（元素） | 计数表四行中的一行，由三个星座组成：双子座、天秤座和水瓶座。天体统计在它所在星座那一行。 | 十二个星座从白羊座起按黄道次序排列，依次序分成四组，每组三个。第 3、7、11 个星座是风组：双子座、天秤座和水瓶座。第 1、5、9 个星座是火组，第 2、6、10 个星座是土组，第 4、8、12 个星座是水组。 / 每个星座在两种分组里各属于一组，所以计数表十二个格子（一行与一列的交叉）各含恰好一个星座。每个天体只统计一次，统计在它所在星座那一行，四个角点不统计。恒星盘里的星座是恒星星座。应用只给这一组一个名称，不说这个名称代表什么。 | same as 火; 风 not 空气 |
| `element:water` | 水（元素） | 计数表四行中的一行，由三个星座组成：巨蟹座、天蝎座和双鱼座。天体统计在它所在星座那一行。 | 十二个星座从白羊座起按黄道次序排列，依次序分成四组，每组三个。第 4、8、12 个星座是水组：巨蟹座、天蝎座和双鱼座。第 1、5、9 个星座是火组，第 2、6、10 个星座是土组，第 3、7、11 个星座是风组。 / 每个星座在两种分组里各属于一组，所以计数表十二个格子（一行与一列的交叉）各含恰好一个星座。每个天体只统计一次，统计在它所在星座那一行，四个角点不统计。恒星盘里的星座是恒星星座。应用只给这一组一个名称，不说这个名称代表什么。 | same as 火; 水（元素） and the 水星 of the planets share a character, as in the app |
| `modality:cardinal` | 本位（模式） | 计数表三列中的一列，由四个星座组成：白羊座、巨蟹座、天秤座和摩羯座。天体统计在它所在星座那一列。 | 十二个星座从白羊座起按黄道次序排列，依次序分成三组，每组四个。第 1、4、7、10 个星座是本位组：白羊座、巨蟹座、天秤座和摩羯座。第 2、5、8、11 个星座是固定组，第 3、6、9、12 个星座是变动组。 / 每个星座在两种分组里各属于一组，所以计数表十二个格子（一行与一列的交叉）各含恰好一个星座。每个天体只统计一次，统计在它所在星座那一列，四个角点不统计。恒星盘里的星座是恒星星座。应用只给这一组一个名称，不说这个名称代表什么。 | 本位 固定 变动 are the app's words for the three modalities (`charts.wc.*`); （模式） added; 本位 is also a word of other uses |
| `modality:fixed` | 固定（模式） | 计数表三列中的一列，由四个星座组成：金牛座、狮子座、天蝎座和水瓶座。天体统计在它所在星座那一列。 | 十二个星座从白羊座起按黄道次序排列，依次序分成三组，每组四个。第 2、5、8、11 个星座是固定组：金牛座、狮子座、天蝎座和水瓶座。第 1、4、7、10 个星座是本位组，第 3、6、9、12 个星座是变动组。 / 每个星座在两种分组里各属于一组，所以计数表十二个格子（一行与一列的交叉）各含恰好一个星座。每个天体只统计一次，统计在它所在星座那一列，四个角点不统计。恒星盘里的星座是恒星星座。应用只给这一组一个名称，不说这个名称代表什么。 | same as 本位 |
| `modality:mutable` | 变动（模式） | 计数表三列中的一列，由四个星座组成：双子座、处女座、射手座和双鱼座。天体统计在它所在星座那一列。 | 十二个星座从白羊座起按黄道次序排列，依次序分成三组，每组四个。第 3、6、9、12 个星座是变动组：双子座、处女座、射手座和双鱼座。第 1、4、7、10 个星座是本位组，第 2、5、8、11 个星座是固定组。 / 每个星座在两种分组里各属于一组，所以计数表十二个格子（一行与一列的交叉）各含恰好一个星座。每个天体只统计一次，统计在它所在星座那一列，四个角点不统计。恒星盘里的星座是恒星星座。应用只给这一组一个名称，不说这个名称代表什么。 | same as 本位 |

#### Feng Shui glossary, 1.1.0 (1 new term of 19, 1 rewritten; 2 more change only their `see` list and one sentence): `feng-shui-glossary`

| Term id | zh-CN term | short | body (paragraphs joined with " / ") | Concern |
|---|---|---|---|---|
| `fengshui:mountain` | 山（二十四山） | 罗盘上24个等宽范围之一，每个15度，从正北起顺时针按次序命名。第一座是子，居中在0度。每个宫里有三座。 | 罗盘圆周分成24个15度的范围，从正北起顺时针，按资料包的次序，从1起编号，子是第1座。子居中在0度，所以它的范围是352.5度到7.5度。刚好落在边界上的读数归入顺时针方向的后一个范围，读数取0以上、不含360。资料包写明每座山所在的宫，每个宫三座。 / 一座山就是一个名称和一个范围，没有哪个名称有单独的词条。图里的朝向和坐向各是24座山中的一座，向山图的环画出全部24座，各标序号和名称。飞星盘里的山盘是另一回事：它是九个数组成的盘，不是这些范围之一。 | 山（二十四山）: the picture says 山 and 二十四山 (`feng-shui-facing-strings.ts`); the entry writes 24山 with Arabic digits as the older entries do, the picture 二十四山: one form for both? No mountain name is listed, glossed or translated; 范围 for span |
| `fengshui:direction` | 方位 | 罗盘方位的名称：北、东、南、西，在罗盘图和飞星盘上还有东北、东南、西南、西北。每个方位在从正北起顺时针计的固定度数上。默认南在上。 | 方位角从正北起顺时针计，正北是0度：东北45度，东90度，东南135度，南180度，西南225度，西270度，西北315度。字从不旋转，所以两种朝向下字的上下方向相同；“北在上”只移动位置。 / 在八宅方位图和飞星盘上有八个方位，各是一个45度扇区的中心，同样这八个方位也是飞星盘外围八个宫的名称。向山图的环上只写出北、东、南、西，环由24个15度的范围组成。方位是一个方向度数的名称，不是山：八个方位各含24山中的三座。 | rewritten so that it is true of the four names of the ring and of the eight points of the compass and the plate; the earlier text said eight points on the rim only; 方位 is unchanged; the picture draws the characters 北 东 南 西, the English text speaks of letters |

`fengshui:facing` and `fengshui:sitting` (zh-CN) change only their `see` lists, which gain `fengshui:mountain`; the body of `fengshui:facing` loses the sentence that said there is no entry for a single mountain (now: 24座山在“山”这一条里统一说明，没有哪个名称有单独的词条。).

#### Catalog strings added with the guides (generated for zh-TW by `corepack pnpm i18n:zh-tw`)

| Key | zh-CN | en | Where |
|---|---|---|---|
| `settings.packs.guides.scope.kp` | KP（Krishnamurti Paddhati） | KP (Krishnamurti Paddhati) | the name of the guide scope in Settings, Packs (the tab's own title `charts.tab.kp`) |
| `help.chart.group.kp` | KP（Krishnamurti Paddhati） | KP (Krishnamurti Paddhati) | heading of the symbol legend for the namespace `kp` |
| `help.chart.group.element` | 元素 | Elements | heading of the legend for the namespace `element` (the app's `charts.wc.elements`) |
| `help.chart.group.modality` | 模式 | Modalities | heading of the legend for the namespace `modality` (the app's `charts.wc.modalities`) |


## MM.D Wave 3 pictures: the Chinese strings of the web writer (Ashtakavarga points, KP sub lord table, Western counts grid, Feng Shui ring of the 24 mountains, Mesoamerican cycles), as a to-do for a native reader (slice MM.D wave 3, web part, 2026-11-30)

Every new string of `apps/web/src/lib/i18n/zh-CN/charts.ts` for the five pictures; zh-TW is generated from zh-CN (`corepack pnpm i18n:zh-tw`). Names and numbers only (P2); no 会; `Ashtakavarga`, `Nakshatra` and `KP` stay Latin as the tabs write them. The Chinese was written from the app's own strings (`charts.vd.*`, `charts.kp.*`, `charts.wc.*`, `charts.mm.*`, `charts.fs.*`), not from Chinese sources, and is unchecked by a native reader. The words INSIDE the pictures and in their table twins are core's own tables (`vedic-ashtakavarga-strings.ts`, `kp-sublords-strings.ts`, `western-counts-strings.ts`, `feng-shui-facing-strings.ts`, `mesoamerican-cycles-strings.ts`), listed in the core writers' own sections; the page draws exactly those. The view switch, the detail choice and the sentence of a picture that cannot be drawn reuse the wave 2 words (`charts.pic.*`), and the symbol legend headings `help.chart.group.kp|element|modality` are the guide writer's.

| Key | zh-CN | en | Concern |
|---|---|---|---|
| `charts.export.kind.vedic-ashtakavarga` | 吠陀·Ashtakavarga 点数 | Vedic, Ashtakavarga points | Same pattern as the other Vedic kinds (吠陀·Dasha 周期). 点数 for the points, the tab's word (`charts.set.vdAshtakavargaTable` is 点数表). |
| `charts.export.kind.western-counts` | 西方·元素与模式 | Western, elements and modalities | 元素 and 模式 are the Western tab's words for the two groups (`charts.wc.elements`, `charts.wc.modalities`). |
| `charts.export.kind.kp-sublords` | KP·细分守护星表 | KP, sub lord table | 细分守护星 is the tab's name of the sub lord (`charts.kp.subLord`); 表 for the table of parts. |
| `charts.export.kind.fengshui-facing` | 风水·二十四山与朝向 | Feng Shui, twenty-four mountains and the facing | 二十四山 is the pack's name for the 24 mountains; 朝向 is the tab's word (`charts.fs.facing`). |
| `charts.export.kind.mesoamerican-cycles` | 中美洲历法·卓尔金历、哈布历与历轮 | Mesoamerican, Tzolk'in, Haab and Calendar Round | The tab's three words (卓尔金历, 哈布历, 历轮). |
| `charts.pic.leaves.ashtakavarga` | 十二星座各自的 Ashtakavarga 点数（一张表），以及上升点所在的星座，由出生日期、时间和地点算出。不含地名。 | The number of points of one Ashtakavarga table in each of the twelve signs, with the sign of the Ascendant, worked out from the birth date, time and place. No place name. | A line of the dialog "what leaves the system". It says honestly that the place is an input (the counts are place-derived; the server's gate may withhold them, and the file then says so on its face). |
| `charts.pic.leaves.counts` | 本命天体落在各元素与各模式中的个数，由出生日期和时间算出。不含地名。 | The number of natal bodies in each element and each modality, worked out from the birth date and time. No place name. | |
| `charts.pic.leaves.kp` | 把恒星黄道分成十二行，按表分段，标出九曜；已记录出生地点且地点可以带出时，另有十二个宫头，每个都写出各层守护星的名称。由出生日期、时间和地点算出。不含地名。 | The sidereal zodiac as twelve rows cut into the parts of the table, with the nine planets and, when the birth place is recorded and may leave, the twelve cusps, each with the names of its lords, worked out from the birth date, time and place. No place name. | 恒星黄道 for the sidereal zodiac, 宫头 for a cusp (the tab's word). 各层守护星 for the lords of each level. |
| `charts.pic.leaves.facing` | 二十四山、朝向的度数，以及朝向山与坐山，由为房产记录的朝向算出。不含地名。 | The twenty-four mountains, the bearing of the facing and the facing and sitting mountains, worked out from the facing recorded for the property. No place name. | 朝向山 and 坐山 follow the plate's words 朝向 and 坐向; a native reader may prefer 向山 and 坐山. |
| `charts.pic.leaves.cycles` | 这个日期在卓尔金历 260 位中、哈布历 365 日中和历轮里的位置，由出生日期算出。不含地名。 | The position of the date among the 260 of the Tzolk'in, among the 365 of the Haab and in the Calendar Round, worked out from the birth date. No place name. | 位 for a position (第 {n} 位，共 260 位 is the birth picture's phrase). |
| `charts.vd.layout.ashtakavarga` | Ashtakavarga 点数 | Ashtakavarga points | A fifth option of the "Layout" choice (版式). |
| `charts.vd.av.table` | 所画的表 | Table drawn | Label of the choice among the seven grahas', the Ascendant's and the seven added tables. |
| `charts.vd.av.off` | Ashtakavarga 点数已关闭，没有可画的内容。请在图表设置（吠陀，Ashtakavarga）中打开。 | The Ashtakavarga points are switched off, so there is nothing to draw. Switch them on in the chart settings (Vedic, Ashtakavarga). | The same pattern as `charts.vd.division.off` (分盘已关闭 ...). |
| `charts.we.pic` | 图 | Picture | Label of the choice between the wheel and the grid on the Western tab. |
| `charts.we.pic.wheel` | 星盘 | Wheel | The Western tab calls the wheel 星盘 elsewhere. |
| `charts.we.pic.counts` | 元素与模式 | Elements and modalities | The tab's two group names. |
| `charts.mm.pic.layout` | 图 | Picture | Label of the choice between the birth day and the cycles on the Mesoamerican tab. |
| `charts.mm.pic.layout.birth` | 出生日 | Birth day | The birth picture's name (中美洲历法出生日). |
| `charts.mm.pic.layout.cycles` | 卓尔金历、哈布历与历轮 | Tzolk'in, Haab and Calendar Round | |
| `charts.kp.pic.off` | KP 在设置中处于关闭状态。 | KP is switched off in Settings. | The sentence of a refusal when the KP system is off; the Feng Shui and Mesoamerican ones are 风水在设置中处于关闭状态 and 中美洲历法在设置中处于关闭状态. |

## MM.D Wave 4 Human Design centres and channels: every Chinese string of the picture, its guide and the page, as a to-do for a native reader (slice MM.D wave 4, e2e and docs part, 2026-12-01)

Three groups: the words of the picture (core, `packages/core/src/chartviz/human-design-centres-strings.ts`, the file's and the page's words), the web strings (`apps/web/src/lib/i18n/zh-CN/charts.ts`, `help.ts`, `settings.ts`, changed since `c3d7b94`), and the built-in guide `human-design-glossary` (`packages/packs/guides/human-design-glossary/`, `review: draft`, drafted by an AI assistant from the repository's files and from the picture's own Chinese, not from Chinese literature). zh-TW is the converted zh-CN (`corepack pnpm i18n:zh-tw` for the catalogs, the display converter for core and the guide). Ids and numbers only (P2): nothing says what a centre, a channel or a gate is or means; no 会; no word of the tradition beyond the four structure words 中心, 通道, 门 and 已定义. For the reader to judge: whether **人类图** (the tab's label since MM.6), **中心**, **通道**, **门** and **已定义 / 未定义** read naturally, or whether the Chinese-speaking community has a fixed word that should replace one of them (the words were chosen to be plain, not to match a particular school); and whether 内环 (the second ring) is clear.

### The words of the picture (core; the file and the page say these)

| Key | zh-CN | en | Concern |
|---|---|---|---|
| `title` | 人类图：中心与通道 | Human Design centres and channels | The scene title and the header name of the kind (`kinds.human-design-centres`). |
| `desc` | 人类图：九个中心排成一环，36 条通道是连接相应中心的线，每端标出门号。 | Human Design: nine centres on a ring and 36 channels as lines between the centres they join, each end marked with its gate number. | The description read by a screen reader and under the figure. 排成一环 for "on a ring"; 相应中心 for "the centres they join". |
| `descGlyphs` | 人类图：九个中心排成一环，36 条通道是连接相应中心的线。 | Human Design: nine centres on a ring and 36 channels as lines between the centres they join. | The same without the gate numbers (the detail `glyphs`). |
| `caption` | 中心与通道 | Centres and channels | Drawn at the top from the detail `labelled`. |
| `centre` | 中心 | Centre | Head of the first twin table and the word in a mark's name (中心 3，已定义). |
| `channel` | 通道 | Channel | Head of the second twin table and in a mark's name. |
| `gate` | 门 | Gate | The word for the number at a channel's end. One character: a native reader may prefer 门号 or a longer word. |
| `defined` | 已定义 | Defined | Told in the table twin, in a mark's name and beside a centre at the detail `full`. |
| `notDefined` | 未定义 | Not defined | The other word of the same pair. |
| `legendRing` | 内环：已定义的中心 | Second ring: a defined centre | One of the three rows of the key under the picture. 内环 for "second ring" (a ring inside the circle). |
| `legendSolid` | 实线：已定义的通道 | Solid line: a defined channel | Key row. |
| `legendDashed` | 虚线：未定义的通道 | Dashed line: a channel that is not defined | Key row. |
| `definedCentres` | 已定义的中心 | Defined centres | Head of a list in the description (followed by ids and commas). |
| `definedChannels` | 已定义的通道 | Defined channels | Head of the second list. |
| `none` | 无 | none | The word for an empty list. |
| `standardOnly` | 此图只按标准的表绘制，而这张盘用的是另一个数据包，所以不显示。 | This picture is drawn only for the standard tables, and this chart was calculated with another chart-data pack, so it is not drawn. | The calm sentence of a chart calculated with another chart-data pack; the page and the Save dialog show it. 数据包 is the app's word for a chart-data pack. |
| `comma`, `stop`, `colon` | ，。： | , . : | The separators of the description (full-width in Chinese). |
| `approxHumanDesign` | 出生时间是大约值：已定义的中心和通道可能不准。 | Birth time approximate: the defined centres and channels may be wrong. | The line under the title of a file made from an approximate time. 大约值 for "approximate"; 可能不准 is a plain statement that the result may be wrong, not a prediction. |

### The web strings (changed since `c3d7b94`)

| Key | zh-CN | en | Concern |
|---|---|---|---|
| `charts.hd.pic.centres` | 中心 | Centres | Caption of the first table twin of the picture. |
| `charts.hd.pic.channels` | 通道 | Channels | Caption of the second table twin. |
| `charts.hd.pic.status` | 状态 | Status | Head of the second column of both twins (the word is 已定义 or 未定义). |
| `charts.hd.pic.leaves` | 九个中心和 36 条通道（每条通道两端的门号），以及这张盘列为已定义的中心和通道，由出生日期和时间算出。不含地名。 | The nine centres and the 36 channels with the number of the gate at each end, and which of them the chart lists as defined, worked out from the birth date and time. No place name. | The line of the Save dialog "what this file shows". It says honestly that the birth date and time are the input and the place is not. |
| `charts.export.kind.human-design-centres` | 人类图·中心与通道 | Human Design, centres and channels | The name of the picture in the Save dialog and in the record line; the pattern of the other kinds (吠陀·Dasha 周期). |
| `help.chart.group.human-design` | 人类图 | Human Design | Heading of the symbol legend for the namespace `human-design`. |
| `settings.packs.guides.scope.human-design` | 人类图 | Human Design | The name of the guide scope in Settings, Packs. |

### The guide `human-design-glossary` (zh-CN; draft, structural text only)

`guide.yaml`: name **Human Design 术语** (en: Human Design glossary), description **中心与通道图里四个词指什么、图怎样画它们：中心、通道、门和已定义。只讲每个标记怎样画、编号从哪里来，不对任何中心、通道、门或数字作解读。** (en: What the four words of the centres and channels picture are and how the picture draws them, namely the centre, the channel, the gate and defined. It says how each mark is drawn and where its number comes from, and offers no reading of a centre, a channel, a gate or a number.)

| Term id | term | short (zh-CN) | body (zh-CN) | Concern |
|---|---|---|---|---|
| `human-design:centre` | 中心 | 图中环上九个圆圈之一，是一组门；64 个门里的每一个都只属于一个中心。 | 资料包用 1 到 9 给中心编号，并列出每个中心所含的门，编号写在圆圈里。这个环是本项目自己的排法：中心 1 在顶部，其余的按顺时针方向每隔 40 度排一个。 | Says it is the project's own layout, not the conventional arrangement. 圆圈 for the circle; 一组门 for "a group of gates". |
| `human-design:channel` | 通道 | 连接两个中心的一条线，用线两端的两个门号表示，小的在前，中间加连字符。 | 资料包列出 36 条通道，每条是分属两个不同中心的一对门。图把每条通道画成从一个圆圈边缘到另一个圆圈边缘的直线，两端各标一个门号。 | 连字符 for the hyphen of `11-56`. |
| `human-design:gate` | 门 | 轮上 64 个有编号的位置之一，编号写在通道的一端；轮把回归黄经的 360 度平分为 64 份，每份 5.625 度。 | 资料包把这 64 个编号按固定的次序，从黄经 302 度起排开。一个门若是几条通道的端点，就在每条通道的那一端各写一次编号。 | 回归黄经 for tropical longitude (the Human Design tab's own note on the wheel uses it); 轮 for the wheel of 64. |
| `human-design:defined` | 已定义 | 列在这张盘自己的“已定义的中心”或“已定义的通道”里；图用中心里的内环和通道的实线表示，不用颜色。 | 一条通道的两个门在盘中都是激活的，它才列入已定义的通道；激活，是指盘中十三个天体之一在出生时或设计时刻落在这个门里。没有列入的中心只有一个圆，没有列入的通道画成虚线。 | 激活 for "active" (a gate with one of the 13 bodies in it); 设计时刻 for the design moment (the tab's 在设计时刻). It defines the word as the chart's own listing, not as a state of the person. |

The `aliases` of the zh-CN entries are the English words and the two words 门号 and 未定义 (so a search for either finds the entry).
