// Fixed data tables for the RWS 1909 deck. Everything here is hand-written reference data; nothing is
// derived from the network, so the generated YAML cannot drift when an upstream source changes.

export const SUITS = ['wands', 'cups', 'swords', 'pentacles'] as const;
export type Suit = (typeof SUITS)[number];

export const COURTS = ['page', 'knight', 'queen', 'king'] as const;
export type Court = (typeof COURTS)[number];

export const SUIT_NAMES: Record<Suit, { en: string; 'zh-CN': string }> = {
  wands: { en: 'Wands', 'zh-CN': '权杖' },
  cups: { en: 'Cups', 'zh-CN': '圣杯' },
  swords: { en: 'Swords', 'zh-CN': '宝剑' },
  pentacles: { en: 'Pentacles', 'zh-CN': '星币' },
};

export const COURT_NAMES: Record<Court, { en: string; 'zh-CN': string }> = {
  page: { en: 'Page', 'zh-CN': '侍从' },
  knight: { en: 'Knight', 'zh-CN': '骑士' },
  queen: { en: 'Queen', 'zh-CN': '王后' },
  king: { en: 'King', 'zh-CN': '国王' },
};

// Ace is written 首牌 (as in SPEC 7.1: 权杖首牌); 2 to 10 use the Chinese numeral, written after the suit
// (SPEC 7.1 and Appendix B: 圣杯三, 权杖五, 宝剑二, 星币八).
export const NUMBERED = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'] as const;
export const RANK_NAMES: Record<string, { en: string; 'zh-CN': string }> = {
  '01': { en: 'Ace', 'zh-CN': '首牌' },
  '02': { en: 'Two', 'zh-CN': '二' },
  '03': { en: 'Three', 'zh-CN': '三' },
  '04': { en: 'Four', 'zh-CN': '四' },
  '05': { en: 'Five', 'zh-CN': '五' },
  '06': { en: 'Six', 'zh-CN': '六' },
  '07': { en: 'Seven', 'zh-CN': '七' },
  '08': { en: 'Eight', 'zh-CN': '八' },
  '09': { en: 'Nine', 'zh-CN': '九' },
  '10': { en: 'Ten', 'zh-CN': '十' },
};

export interface MajorRow {
  n: number;
  en: string;
  zh: string;
  /** File name stem used by the Wikimedia Commons "Rider-Waite tarot deck (Roses & Lilies)" set. */
  commons: string;
}

// RWS numbering: 8 Strength, 11 Justice. Chinese names are the standard Simplified 韦特塔罗 names, as listed
// on Chinese Wikipedia (韦特塔罗牌, zh-cn variant) and checked against mainland tarot sites. Known variants:
// Owner decision (2026-11-01): Page is 侍从 and The Hermit is 隐士. Other variants: 教宗 for 教皇, 吊人 for 倒吊人,
// 塔 for 高塔, 魔鬼 for 恶魔; 钱币 for 星币 is common too. The suit and court names (权杖 圣杯 宝剑 星币, 侍从 骑士 王后 国王).
export const MAJORS: readonly MajorRow[] = [
  { n: 0, en: 'The Fool', zh: '愚者', commons: '00 Fool' },
  { n: 1, en: 'The Magician', zh: '魔术师', commons: '01 Magician' },
  { n: 2, en: 'The High Priestess', zh: '女祭司', commons: '02 High Priestess' },
  { n: 3, en: 'The Empress', zh: '皇后', commons: '03 Empress' },
  { n: 4, en: 'The Emperor', zh: '皇帝', commons: '04 Emperor' },
  { n: 5, en: 'The Hierophant', zh: '教皇', commons: '05 Hierophant' },
  { n: 6, en: 'The Lovers', zh: '恋人', commons: '06 Lovers' },
  { n: 7, en: 'The Chariot', zh: '战车', commons: '07 Chariot' },
  { n: 8, en: 'Strength', zh: '力量', commons: '08 Strength' },
  { n: 9, en: 'The Hermit', zh: '隐士', commons: '09 Hermit' },
  { n: 10, en: 'Wheel of Fortune', zh: '命运之轮', commons: '10 Wheel of Fortune' },
  { n: 11, en: 'Justice', zh: '正义', commons: '11 Justice' },
  { n: 12, en: 'The Hanged Man', zh: '倒吊人', commons: '12 Hanged Man' },
  { n: 13, en: 'Death', zh: '死神', commons: '13 Death' },
  { n: 14, en: 'Temperance', zh: '节制', commons: '14 Temperance' },
  { n: 15, en: 'The Devil', zh: '恶魔', commons: '15 Devil' },
  { n: 16, en: 'The Tower', zh: '高塔', commons: '16 Tower' },
  { n: 17, en: 'The Star', zh: '星星', commons: '17 Star' },
  { n: 18, en: 'The Moon', zh: '月亮', commons: '18 Moon' },
  { n: 19, en: 'The Sun', zh: '太阳', commons: '19 Sun' },
  { n: 20, en: 'Judgement', zh: '审判', commons: '20 Judgement' },
  { n: 21, en: 'The World', zh: '世界', commons: '21 World' },
];

export const pad2 = (n: number): string => String(n).padStart(2, '0');

export interface CardRow {
  key: string;
  canonical: string;
  arcana: 'major' | 'minor';
  number?: number;
  suit?: Suit;
  rank?: string;
  en: string;
  zh: string;
  /** Commons file title without the "File:" prefix. */
  commonsFile: string;
}

const commonsRankNumber = (rank: string): string => {
  const court = COURTS.indexOf(rank as Court);
  return court >= 0 ? String(11 + court) : rank;
};

export function buildCards(): CardRow[] {
  const cards: CardRow[] = [];
  for (const m of MAJORS) {
    cards.push({
      key: `major-${pad2(m.n)}`,
      canonical: `tarot:major:${pad2(m.n)}`,
      arcana: 'major',
      number: m.n,
      en: m.en,
      zh: m.zh,
      commonsFile: `RWS1909 - ${m.commons}.jpeg`,
    });
  }
  for (const suit of SUITS) {
    const s = SUIT_NAMES[suit];
    for (const rank of [...NUMBERED, ...COURTS]) {
      const isCourt = (COURTS as readonly string[]).includes(rank);
      const en = isCourt
        ? `${COURT_NAMES[rank as Court].en} of ${s.en}`
        : `${RANK_NAMES[rank]?.en} of ${s.en}`;
      const zh = isCourt
        ? `${s['zh-CN']}${COURT_NAMES[rank as Court]['zh-CN']}`
        : `${s['zh-CN']}${RANK_NAMES[rank]?.['zh-CN']}`;
      cards.push({
        key: `${suit}-${rank}`,
        canonical: `tarot:${suit}:${rank}`,
        arcana: 'minor',
        suit,
        rank,
        en,
        zh,
        commonsFile: `RWS1909 - ${s.en} ${commonsRankNumber(rank)}.jpeg`,
      });
    }
  }
  return cards;
}

// ---------------------------------------------------------------------------------------------
// Golden Dawn correspondences.
//
// Source: the Hermetic Order of the Golden Dawn attributions as published in "Book T: The Tarot" (a Golden
// Dawn manuscript, late 19th century, attributed to S. L. MacGregor Mathers; public domain) and
// tabulated in Aleister Crowley, "777" (1909, public domain). Checked against Book T's own tables.
// Where the two disagree this table follows the Golden Dawn / Waite arrangement, not the later Thoth
// arrangement: the Emperor is Heh and Aries, and the Star is Tzaddi and Aquarius (Crowley's Book of
// Thoth, 1944, swaps them). Strength is Teth and Leo, Justice is Lamed and Libra, whatever number the deck prints
// (Waite swapped the numbers, not the attributions).
//
// Keys follow SPEC 7.1: element, planet, zodiac, hebrew_letter. `element` is only given where the Golden
// Dawn gives one directly (the three elemental cards) or where it is the element of the card's sign.
// Uranus, Neptune and Pluto on the three elemental cards are the later, widely used modern planetary
// attributions (SPEC 7.1 shows Uranus for the Fool); the Golden Dawn itself gives those cards an
// element only.
// ---------------------------------------------------------------------------------------------

export interface MajorCorrespondence {
  element?: string;
  planet?: string;
  zodiac?: string;
  hebrew_letter: string;
}

export const MAJOR_CORRESPONDENCES: Record<number, MajorCorrespondence> = {
  0: { element: 'air', planet: 'uranus', hebrew_letter: 'aleph' },
  1: { planet: 'mercury', hebrew_letter: 'beth' },
  2: { planet: 'moon', hebrew_letter: 'gimel' },
  3: { planet: 'venus', hebrew_letter: 'daleth' },
  4: { element: 'fire', zodiac: 'aries', hebrew_letter: 'heh' },
  5: { element: 'earth', zodiac: 'taurus', hebrew_letter: 'vav' },
  6: { element: 'air', zodiac: 'gemini', hebrew_letter: 'zayin' },
  7: { element: 'water', zodiac: 'cancer', hebrew_letter: 'cheth' },
  8: { element: 'fire', zodiac: 'leo', hebrew_letter: 'teth' },
  9: { element: 'earth', zodiac: 'virgo', hebrew_letter: 'yod' },
  10: { planet: 'jupiter', hebrew_letter: 'kaph' },
  11: { element: 'air', zodiac: 'libra', hebrew_letter: 'lamed' },
  12: { element: 'water', planet: 'neptune', hebrew_letter: 'mem' },
  13: { element: 'water', zodiac: 'scorpio', hebrew_letter: 'nun' },
  14: { element: 'fire', zodiac: 'sagittarius', hebrew_letter: 'samekh' },
  15: { element: 'earth', zodiac: 'capricorn', hebrew_letter: 'ayin' },
  16: { planet: 'mars', hebrew_letter: 'peh' },
  17: { element: 'air', zodiac: 'aquarius', hebrew_letter: 'tzaddi' },
  18: { element: 'water', zodiac: 'pisces', hebrew_letter: 'qoph' },
  19: { planet: 'sun', hebrew_letter: 'resh' },
  20: { element: 'fire', planet: 'pluto', hebrew_letter: 'shin' },
  21: { element: 'earth', planet: 'saturn', hebrew_letter: 'tav' },
};

export const SUIT_ELEMENT: Record<Suit, string> = {
  wands: 'fire',
  cups: 'water',
  swords: 'air',
  pentacles: 'earth',
};

// Decan rulers of the numbered minor arcana 2 to 10 (Book T; the "Chaldean order" starting from Mars
// in the first decan of Aries). Aces carry only the suit's element (the Golden Dawn calls them the
// roots of the element); court cards carry only the suit's element here, because the Golden Dawn
// court attributions (Kings and Princes by sign quadrants) use different court titles from the
// Waite-Smith Page / Knight / Queen / King and would need a mapping the SPEC does not ask for.
export const DECANS: Record<Suit, Record<string, string>> = {
  wands: {
    '02': 'Mars in Aries',
    '03': 'Sun in Aries',
    '04': 'Venus in Aries',
    '05': 'Saturn in Leo',
    '06': 'Jupiter in Leo',
    '07': 'Mars in Leo',
    '08': 'Mercury in Sagittarius',
    '09': 'Moon in Sagittarius',
    '10': 'Saturn in Sagittarius',
  },
  cups: {
    '02': 'Venus in Cancer',
    '03': 'Mercury in Cancer',
    '04': 'Moon in Cancer',
    '05': 'Mars in Scorpio',
    '06': 'Sun in Scorpio',
    '07': 'Venus in Scorpio',
    '08': 'Saturn in Pisces',
    '09': 'Jupiter in Pisces',
    '10': 'Mars in Pisces',
  },
  swords: {
    '02': 'Moon in Libra',
    '03': 'Saturn in Libra',
    '04': 'Jupiter in Libra',
    '05': 'Venus in Aquarius',
    '06': 'Mercury in Aquarius',
    '07': 'Moon in Aquarius',
    '08': 'Jupiter in Gemini',
    '09': 'Mars in Gemini',
    '10': 'Sun in Gemini',
  },
  pentacles: {
    '02': 'Jupiter in Capricorn',
    '03': 'Mars in Capricorn',
    '04': 'Sun in Capricorn',
    '05': 'Mercury in Taurus',
    '06': 'Moon in Taurus',
    '07': 'Saturn in Taurus',
    '08': 'Sun in Virgo',
    '09': 'Venus in Virgo',
    '10': 'Mercury in Virgo',
  },
};
