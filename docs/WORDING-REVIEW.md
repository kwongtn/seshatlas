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
