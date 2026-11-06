# ADR-0044: Traditional Chinese (zh-TW) as an interface language

Status: accepted, 2026-11-05. The owner asked: "No need for simplified rendering [of the classical I Ching text]. Rather, please add a
traditional chinese system language option." The classical I Ching text in the pack is already Traditional and shows as it is.

## Decisions

1. **`zh-TW` (Traditional characters, Taiwan usage) is a third interface language.** It joins `UiLocale` in `core`
   (`en`, `zh-CN`, `zh-TW`), so settings, the session, `SESHATLAS_UI_LOCALE`, the server's settings store and the bundle's
   `user.locale` accept it with no other change. Settings and the setup screen offer "繁體中文" (always written in its own
   language, like "简体中文" and "English"); the card-language list offers it too. `<html lang>` is `zh-TW`. Dates, numbers, plurals and
   sorting use `Intl` with `zh-TW`.
2. **Browser negotiation.** `zh-TW`, `zh-HK`, `zh-MO` and every `zh-Hant*` tag select zh-TW; `zh-CN`, `zh-SG`, `zh-Hans*`, plain `zh`
   and any other `zh*` stay zh-CN. The first language in the browser's list that the app ships wins, as before.
3. **Content-locale chain.** Nothing new was needed: `effectiveLocaleChain` already puts the other region and script of the same
   Chinese after the preferred one. For zh-TW the chain is `zh-TW, zh, zh-HK, zh-MO, zh-Hant, zh-CN, zh-SG, zh-Hans, en` (then the
   deck's first locale), the SPEC's `zh-CN, zh-TW, en` read from the Traditional side. A pack entry with its own zh-TW text wins.
   The legacy stored `locale_chain` is untouched.
4. **Simplified pack text is converted for display, never stored.** The built-in packs ship `zh-CN` and `en` only. When the chain
   prefers Traditional and the text that resolves is Simplified (`zh-CN`, `zh-SG`, `zh-Hans`, or script-less `zh`), it goes through
   `toTraditional` (core `i18n/hant.ts`). The conversion lives in `resolveI18nDisplay`, `resolveI18nDisplayEntry` and `toDisplayText`
   (core), and is used by: the pack views the server returns (names, labels, descriptions, positions), `resolveMeaning` (keywords,
   text, orientation and position text, notes), the bundle (`bundle/text.ts`, the prompt composer, a stored context snapshot's
   zh-CN text), and a few web components. Plain `resolveI18n` and `resolveI18nEntry` never convert: they stay the way to read
   text that will be saved (the composer's block editor does). Bundles convert only when the chosen bundle language is zh-TW, because
   the chain only prefers Traditional then. Bare `zh` is converted too: the I Ching pack writes hexagram names there, some
   Simplified (既济, 离, 兑) and some not (乾); the classical judgment and line texts are separate fields (`judgment_zh`, `lines_zh`)
   that nothing converts, so they show exactly as the pack has them (`lang="zh-Hant"`).
5. **Conversion trade-offs (OpenCC was measured and not shipped).** `opencc-js` 1.4.2 (MIT AND Apache-2.0) needs about 450 kB
   gzipped for the Simplified-to-Traditional dictionaries (its phrase dictionary is 1 MB), against the 250 kB limit for the lazy
   chunk, and a server would have to carry it too. Instead `hant-table.generated.ts` holds OpenCC's single-character table
   (STCharacters plus the Taiwan variants, 3,910 characters) and the few multi-character phrases the shipped text needs (皇后 stays
   皇后, not 皇後; 干支, 农历 and 历法 become 干支, 農曆 and 曆法; 紫微斗数 becomes 紫微斗數, not 紫微鬥數; 头发; 制作; ...), generated
   by `scripts/i18n-zh-tw.mjs` from OpenCC (a dev dependency). About 21 kB gzipped. What this means: for the shipped packs and
   renderers the result equals OpenCC `cn` to `tw` exactly (a test fails when a pack gains Simplified text the table converts
   differently); for text the table has never seen (a user's own pack or overlay) conversion is character by character, so an
   ambiguous character takes its most common Traditional form (头发 outside the list would read 頭發). There is no Taiwan
   vocabulary swapping in this path (it does not turn 软件 into 軟體); the catalogs, which are written once, get the full `s2twp`
   treatment (decision 6). One deliberate difference from OpenCC: the Cups are 聖杯 (OpenCC writes 聖盃). Converted text is machine
   made and has not been read by a native reader: `docs/WORDING-REVIEW.md` lists what to look at.
6. **UI catalogs are generated.** `apps/web/src/lib/i18n/zh-TW/*.ts` mirror the zh-CN area files and are written by
   `corepack pnpm i18n:zh-tw` from zh-CN with OpenCC `s2twp` (Taiwan characters and phrases), then the curated terms and per-key
   overrides in `zh-TW/overrides.ts` (权限 stays 權限, not OpenCC's 許可權; 類型, not 型別; 資料夾, 軟體, 設定, 儲存, 密碼, 垃圾桶, 信箱,
   用戶端, 存取, ...), then Taiwan quotation marks (「」). The files carry a do-not-edit header. Other agents add strings to `en` and
   `zh-CN` only and regenerate (or leave it to the person who does). `corepack pnpm i18n:zh-tw --check` lists missing, stale and
   outdated keys and exits 1; it is deliberately not part of `corepack pnpm check` yet (decision 8).
7. **Runtime fallback is key by key: zh-TW, then zh-CN converted on the spot, then English.** A key the generator has not
   produced yet shows the Simplified text through the same table instead of mixed scripts. The zh-TW catalogs and the table are one
   lazy group (`loadLocale('zh-TW')`, about 50 kB gzipped catalogs plus 21 kB table, off the first load); the service worker
   precaches them with every other chunk, so the language works offline. Choosing zh-TW keeps the old language on screen until the
   catalogs arrive (no flash of Simplified); offline without the chunk the app falls back to zh-CN.
8. **What is not wired.** The completeness check is not in `pnpm check`: other agents are still adding strings, so the orchestrator
   adds `corepack pnpm i18n:zh-tw --check` once they have landed. The `ms` and `ja` catalogs stay empty.
9. **Lunar labels.** The calendar and sky panel, the wizard's sky line and the birth-date fields show the 农历 names (月, 干支, 节气,
   时辰, 闰月) converted (農曆, 閏月, 節氣, 時辰) and tagged `lang="zh-TW"`. Stored snapshots keep `zh-CN` and `en`; a zh-TW reader
   gets the zh-CN text converted. The web font stack lists Traditional faces first under `:lang(zh-TW)` ("PingFang TC", "Noto Sans TC",
   "Microsoft JhengHei", serif "Songti TC", "Noto Serif TC", "PMingLiU") and after the Simplified ones elsewhere.

## SPEC-adjacent notes (for the owner; SPEC.md was not edited)

- SPEC section 14.5 says "UI locales in v1: `en`, `zh-CN`; prepared: `zh-TW`, `ms`, `ja`". `zh-TW` is now shipped on your request; the
  SPEC sentence is out of date by that one word. No `schemas/*.json` carries a UI-locale enum (the settings document is not one of the
  appendix schemas), so nothing there needed widening.
- SPEC section 17 item 3 proposes the content chain `zh-CN, zh-TW, en`. Since ADR-0020 the chain is derived (decision 3), so the
  proposal still describes the stored legacy field only.

## Consequences

- Wording is machine converted. The Taiwan-versus-Mainland choices worth a native look are in `docs/WORDING-REVIEW.md`.
- A user pack with Simplified-only text shows in Traditional characters in the zh-TW UI, converted character by character; the
  stored pack is not touched, and a user who wants exact wording adds a `zh-TW` entry (it wins).
- Adding a UI string is unchanged for authors: `en` and `zh-CN` only. Until someone runs `corepack pnpm i18n:zh-tw`, zh-TW readers
  see the converted zh-CN text for it.
