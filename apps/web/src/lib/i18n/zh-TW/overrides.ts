// Hand-curated Taiwan wording for scripts/i18n-zh-tw.mjs (ADR-0044). Edit this file, never the generated
// area files next to it, then run `corepack pnpm i18n:zh-tw`. Machine converted and not yet reviewed by a
// native reader: docs/WORDING-REVIEW.md lists what to look at.
export default {
  /**
   * Applied, in order, to the OpenCC `s2twp` output of every message: [converted text, Taiwan wording].
   * Each pair either repairs a known OpenCC mistake or picks the Taiwan term over a Mainland one.
   */
  terms: [
    // Divination. Tarot's Cups are 聖杯 in Taiwan (OpenCC writes 聖盃); 更多占卜 is not 更多佔卜.
    ['聖盃', '聖杯'],
    ['佔卜', '占卜'],
    // OpenCC mistakes.
    ['許可權', '權限'],
    ['型別', '類型'],
    ['擴充套件', '擴充'],
    ['進位制', '進制'],
    ['分割槽', '分區'],
    ['隻能', '只能'],
    ['復制', '複製'],
    ['程式碼', '代碼'],
    ['資料資料夾', '資料目錄'],
    // Taiwan terms where Mainland and Taiwan differ.
    ['映象', '鏡像'],
    ['回收站', '垃圾桶'],
    ['郵箱', '信箱'],
    ['訪問', '存取'],
    ['質量', '品質'],
    ['配置', '設定'],
    ['客戶端', '用戶端'],
    ['許可協議', '授權條款'],
    ['脫敏', '遮蔽'],
    ['退出登入', '登出'],
    ['構建', '建置'],
    ['壓縮包', '壓縮檔'],
    ['當前', '目前'],
    // Astrology (M6): OpenCC writes 迴歸 for the tropical zodiac; Taiwan writes 回歸 and 行運 for transits.
    ['迴歸', '回歸'],
    ['過運', '行運'],
    // Mesoamerican calendars (MM.3a): the calendar names are written with 曆 (OpenCC gives 歷, the word for history), and 克 is a
    // syllable of 阿茲特克, not 剋. The core's own zh-TW text (the copied Markdown) writes them this way too.
    ['長計歷', '長計曆'],
    ['卓爾金歷', '卓爾金曆'],
    ['哈布歷', '哈布曆'],
    ['歷輪', '曆輪'],
    ['個歷日', '個曆日'],
    ['阿茲特剋', '阿茲特克'],
  ] as [string, string][],
  /** A whole message replaced by hand, by catalog key. */
  keys: {
    // Language names are written in their own language, whatever the interface language is.
    'locale.zh-CN': '简体中文',
    // A web address is 網址 in Taiwan (地址 is a street address).
    'about.repoPending': 'GitHub 頁面：網址待補充',
    // Iconography is 圖像 (the pictures a tradition draws); 影像 is footage or a photograph.
    'background.kind.iconography': '圖像',
  } as Record<string, string>,
};
