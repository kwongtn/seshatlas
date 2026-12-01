// The glossary terms a chart picture can carry (ADR-0083, plan m8-beginner-mode.md 3.6): the CLOSED set of term ids, per chart, that a
// scene builder may put on a node (`node.term`), and the helpers the builders and the interactive renderer share. A term id NAMES a thing
// (`planet:mars`, `ziwei-palace:命宫`, `bazi-ten-god:正官`); the guide pack defines the word (SPEC 6.10). Nothing here says what a placement
// means (P2): the house SUBJECT MATTER, the "nature" of a star or a ten god and the strength of a placement are interpretation and have no
// term. An id never depends on the language, the birth place or a privacy gate: it comes from the payload's language independent keys,
// and a mark that has no such key (an older payload, a name a pack replaced) simply has no term. docs/CHART-TERMS.md prints this list for
// the people who write the guides; a test holds the two together.
import { KIND_ROWS, type TermKind } from './kinds.js';
import { type Scene, TERM_ID, walkNodes } from './scene.js';

/** The kinds whose marks carry term ids: the registry rows marked `termKind`. Each needs a row in `SPACES` below (a compile error until it has one). */
export type ChartTermKind = TermKind;
export const CHART_TERM_KINDS: readonly ChartTermKind[] = KIND_ROWS.flatMap((r) =>
  'termKind' in r ? [r.id] : [],
);

export type ChartTerm = {
  /** `<namespace>:<name>`. */
  readonly id: string;
  /** What the id names, in plain English. */
  readonly names: string;
  /** The scene node that carries it (the key pattern of the node or the group). */
  readonly node: string;
};

type Space = {
  ns: string;
  /** `{}` is the name. */
  what: string;
  node: string;
  names: readonly string[];
};

const PLANETS = [
  'sun',
  'moon',
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
] as const;
const SIGNS = [
  'aries',
  'taurus',
  'gemini',
  'cancer',
  'leo',
  'virgo',
  'libra',
  'scorpio',
  'sagittarius',
  'capricorn',
  'aquarius',
  'pisces',
] as const;

/** The twelve palace roles as the calculation names them (zh-CN, the payload's `key`), then the two marks drawn on a palace. */
const ZIWEI_ROLES = [
  '命宫',
  '兄弟',
  '夫妻',
  '子女',
  '财帛',
  '疾厄',
  '迁移',
  '仆役',
  '官禄',
  '田宅',
  '福德',
  '父母',
] as const;
const ZIWEI_MARKS = ['身宫', '来因宫'] as const;
/**
 * The stars of the default placement (iztro 2.6.4), in the three lists the provider files them under: `majorStars` (the 14 主星),
 * `minorStars` (the 14 辅星) and `adjectiveStars` (the 38 杂曜). A star a pack adds has no term until it is listed here.
 */
const ZIWEI_MAJOR = '紫微 天机 太阳 武曲 天同 廉贞 天府 太阴 贪狼 巨门 天相 天梁 七杀 破军'.split(
  ' ',
);
const ZIWEI_AUX = '左辅 右弼 文昌 文曲 天魁 天钺 禄存 天马 地空 地劫 火星 铃星 擎羊 陀罗'.split(
  ' ',
);
const ZIWEI_MISC =
  '红鸾 天喜 天姚 咸池 解神 三台 八座 恩光 天贵 龙池 凤阁 天才 天寿 台辅 封诰 天巫 华盖 天官 天福 天厨 天月 天德 月德 天空 旬空 截路 空亡 孤辰 寡宿 蜚廉 破碎 天刑 阴煞 天哭 天虚 天使 天伤 年解'.split(
    ' ',
  );
const ZIWEI_STARS = [...ZIWEI_MAJOR, ...ZIWEI_AUX, ...ZIWEI_MISC];
/** The 四化 as drawn on a star and as a 飞化 line. */
export const ZIWEI_HUA = { lu: '化禄', quan: '化权', ke: '化科', ji: '化忌' } as const;

const STEMS = [...'甲乙丙丁戊己庚辛壬癸'];
const BRANCHES = [...'子丑寅卯辰巳午未申酉戌亥'];
const TEN_GODS = [...'比肩 劫财 食神 伤官 偏财 正财 七杀 正官 偏印 正印'.split(' '), '日主'];
const ELEMENTS = [...'木火土金水'];
const NAYIN =
  '海中金 炉中火 大林木 路旁土 剑锋金 山头火 涧下水 城头土 白蜡金 杨柳木 泉中水 屋上土 霹雳火 松柏木 长流水 沙中金 山下火 平地木 壁上土 金箔金 覆灯火 天河水 大驿土 钗钏金 桑柘木 大溪水 沙中土 天上火 石榴木 大海水'.split(
    ' ',
  );
const STAGES = [...'长生 沐浴 冠带 临官 帝旺 衰 病 死 墓 绝 胎 养'.split(' ')];
/** The words of the row heads and strip captions of the 八字 picture. */
const BAZI_CONCEPTS = ['十神', '天干', '地支', '藏干', '纳音', '十二长生', '大运', '五行'];
const SOLAR_TERMS = [
  ...'立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至 小寒 大寒'.split(
    ' ',
  ),
];
const SKY_BODIES = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn'];

/**
 * The marks of a Vedic square picture (MM.5f): the nine grahas by the ids of the Western guide (the seven planets, and Rahu and Ketu as
 * the north and the south node), the Ascendant mark and the retrograde mark. Boxes, sign numerals, rashi names and degrees carry no id
 * (as the Western wheel's house numbers have none), so no namespace and no guide are added.
 */
const vedicSpaces = (layout: 'north' | 'south'): readonly Space[] => [
  {
    ns: 'planet',
    what: 'the planet or luminary {} (the same id as in the Western chart)',
    node: `\`vedic.${layout}.body.<id>\` (the graha group)`,
    names: SKY_BODIES,
  },
  {
    ns: 'point',
    what: 'the calculated point {} (Rahu is the north node, Ketu the south node)',
    node: `\`vedic.${layout}.body.rahu\` and \`vedic.${layout}.body.ketu\` (the graha groups)`,
    names: ['north-node', 'south-node'],
  },
  {
    ns: 'angle',
    what: 'the chart angle {}',
    node: `\`vedic.${layout}.mark.asc\` (the Ascendant mark, drawn from the density labelled up)`,
    names: ['ascendant'],
  },
  {
    ns: 'motion',
    what: 'the apparent motion {}',
    node: `\`vedic.${layout}.mark.retro.<id>\` (the mark)`,
    names: ['retrograde'],
  },
];

/**
 * The terms of the Mesoamerican birth picture (MM.D), namespace `meso`: the traditional page and the Dreamspell panel. No id names a
 * day sign, a Haab period or a Dreamspell seal (their names come from the payload and are not glossary words); `kin`, `seal` and `tone`
 * name the Dreamspell parts. Served by the `mesoamerican-glossary` guide.
 */
export const MESOAMERICAN_BIRTH_TERMS = [
  'tzolkin',
  'haab',
  'calendar-round',
  'long-count',
  'baktun',
  'katun',
  'tun',
  'winal',
  'long-count-day',
  'thirteen-day-group',
  'lord-of-night',
  'year-bearer',
  'aztec-day',
  'correlation',
  'bar-dot-numeral',
  'dreamspell',
  'kin',
  'seal',
  'tone',
] as const;
export type MesoamericanBirthTerm = (typeof MESOAMERICAN_BIRTH_TERMS)[number];
/** The terms of the Feng Shui compass, namespace `fengshui`. `eight-mansions` is the one id the eight mansion names share (a mark per mansion would need eight guide entries that gloss a name). */
export const FENG_SHUI_MANSIONS_TERM_NAMES = [
  'kua',
  'trigram',
  'group',
  'eight-mansions',
  'direction',
] as const;
/** The terms of the Feng Shui plate, namespace `fengshui`; the last five are the annual and monthly parts. */
export const FENG_SHUI_PLATE_TERM_NAMES = [
  'base-plate',
  'mountain-plate',
  'water-plate',
  'palace',
  'period',
  'facing',
  'sitting',
  'flight',
  'annual-star',
  'star-5',
  'tai-sui',
  'three-killings',
  'monthly-plate',
] as const;

/** One space for each name, with the text and the node of that name (a compile error when a name has none). */
const each = <N extends string>(
  ns: string,
  names: readonly N[],
  text: Readonly<Record<N, readonly [what: string, node: string]>>,
): readonly Space[] => names.map((n) => ({ ns, what: text[n][0], node: text[n][1], names: [n] }));

const mesoSpaces: readonly Space[] = each('meso', MESOAMERICAN_BIRTH_TERMS, {
  tzolkin: [
    "the Tzolk'in day: its number and sign, and the position in the 260-day count",
    '`meso.a.tzolkin` (the cartouche group)',
  ],
  haab: ['the Haab day: the day and the month', '`meso.a.haab` (the cell group)'],
  'calendar-round': [
    "the Calendar Round: the Tzolk'in day and the Haab day together",
    '`meso.a.round` (the cell group)',
  ],
  'long-count': [
    'the Long Count, the linear count of days (the caption of its five columns)',
    '`meso.a.lc.caption`',
  ],
  baktun: ['the baktun column of the Long Count', '`meso.a.lc.baktun` (the column group)'],
  katun: ['the katun column of the Long Count', '`meso.a.lc.katun` (the column group)'],
  tun: ['the tun column of the Long Count', '`meso.a.lc.tun` (the column group)'],
  winal: ['the winal column of the Long Count', '`meso.a.lc.winal` (the column group)'],
  'long-count-day': [
    'the day column of the Long Count, the last of the five',
    '`meso.a.lc.day` (the column group)',
  ],
  'thirteen-day-group': [
    'the thirteen-day group the day stands in (one of 20) and its day 1 to 13',
    '`meso.a.group` (the strip group)',
  ],
  'lord-of-night': [
    'the Lord of the Night, G1 to G9 (a ring of nine)',
    '`meso.a.lord` (the ring group)',
  ],
  'year-bearer': ["the year bearer, a day of the Tzolk'in", '`meso.a.bearer` (the cell group)'],
  'aztec-day': [
    'the Aztec day: its number and Nahuatl sign, and its group of 20',
    '`meso.a.aztec` (the cell group)',
  ],
  correlation: [
    'the correlation constant of the Long Count (drawn from the density full)',
    '`meso.a.correlation` (the cell group)',
  ],
  'bar-dot-numeral': [
    'a number drawn as bars and dots (a dot is 1, a bar is 5, a shell is 0)',
    '`meso.a.<cell>.numeral` and `meso.a.lc.<column>.numeral` (the numeral groups)',
  ],
  dreamspell: [
    'the Dreamspell count (modern, 1990), not the traditional count: the label of the second panel',
    '`meso.b.label.0` (the first line of the label) and `meso.b.state` (the typed state)',
  ],
  kin: [
    'a kin of the Dreamspell count (1 to 260): one cell of the cross',
    '`meso.b.<centre|top|left|right|bottom>` (the cell group)',
  ],
  seal: [
    'the seal of a Dreamspell kin (one of 20), by its name',
    '`meso.b.<position>.seal` (the name group)',
  ],
  tone: [
    'the tone of a Dreamspell kin (1 to 13), drawn as bars and dots',
    '`meso.b.<position>.tone` (the numeral group)',
  ],
});

const fengShuiMansionsSpaces: readonly Space[] = each('fengshui', FENG_SHUI_MANSIONS_TERM_NAMES, {
  kua: ['the Kua number (with the year read)', '`fengshui.mansions.centre.kua` (the centre group)'],
  trigram: [
    'the trigram of the Kua number',
    '`fengshui.mansions.centre.trigram` (the centre group)',
  ],
  group: [
    'the group the Kua number belongs to',
    '`fengshui.mansions.centre.group` (the centre group)',
  ],
  'eight-mansions': [
    'the mansion named in a sector (the group term of all eight names)',
    '`fengshui.mansions.sector.<N|NE|E|SE|S|SW|W|NW>` (the sector group)',
  ],
  direction: [
    'a compass direction on the rim',
    '`fengshui.mansions.rim.<N|NE|E|SE|S|SW|W|NW>` (the letter group)',
  ],
});

const fengShuiPlateSpaces: readonly Space[] = each('fengshui', FENG_SHUI_PLATE_TERM_NAMES, {
  'base-plate': [
    'the base star of a palace (the number in the middle of a cell)',
    '`fengshui.plate.cell.<palace>.base` (the number)',
  ],
  'mountain-plate': [
    'the mountain star of a palace (the number at the upper left of a cell)',
    '`fengshui.plate.cell.<palace>.mountain` (the number)',
  ],
  'water-plate': [
    'the water star of a palace (the number at the upper right of a cell)',
    '`fengshui.plate.cell.<palace>.water` (the number)',
  ],
  palace: [
    'one of the nine palaces of the plate (a cell)',
    '`fengshui.plate.cell.<palace>` (the cell group)',
  ],
  period: ['the period of the plate', '`fengshui.plate.period` (the note group)'],
  facing: [
    'the facing of the property: the mountain and the palace it faces',
    '`fengshui.plate.mark.facing` (the mark group)',
  ],
  sitting: [
    'the sitting of the property: the mountain and the palace it sits at',
    '`fengshui.plate.mark.sitting` (the mark group)',
  ],
  flight: [
    'the direction of flight of the mountain plate and the water plate',
    '`fengshui.plate.flight` (the note group)',
  ],
  'annual-star': [
    'the star of a palace in the annual plate',
    '`fengshui.plate.cell.<palace>.star` (the number, annual plate)',
  ],
  'star-5': [
    'the palace that holds star 5 in the annual plate',
    '`fengshui.plate.mark.star5` (the mark group)',
  ],
  'tai-sui': [
    'the palace of Tai Sui in the annual plate',
    '`fengshui.plate.mark.taisui` (the mark group)',
  ],
  'three-killings': [
    'a palace of the Three Killings in the annual plate',
    '`fengshui.plate.mark.killing.<id>` (the mark group)',
  ],
  'monthly-plate': [
    'the star of a palace in the monthly plate',
    '`fengshui.plate.cell.<palace>.star` (the number, monthly plate)',
  ],
});

/**
 * The terms of the Numerology pinnacles picture (MM.D), namespace `numerology`, served by the `numerology-glossary` guide. `bridge`,
 * `karmic-debt` and `karmic-lesson` are not here: nothing of them is drawn (they read the name or mix it in).
 */
export const NUMEROLOGY_PINNACLES_TERMS = [
  'life-path',
  'pinnacle',
  'challenge',
  'compound-number',
  'master-number-set',
] as const;
export type NumerologyPinnaclesTerm = (typeof NUMEROLOGY_PINNACLES_TERMS)[number];

/**
 * The terms of the Vedic dasha picture (MM.D), namespace `vedic` (the `vedic-glossary` guide), and the lords: the nine grahas as the
 * lord of a period carry the ids of the squares (`planet:*`, `point:*`, the Western guide's); a Yogini lord has none.
 */
const vedicDashaSpaces: readonly Space[] = [
  ...each('vedic', ['dasha', 'period-level', 'balance', 'running-chain'], {
    dasha: [
      'the dasha system drawn: the name of the system, and the bar of its periods',
      '`vedic.dasha.caption` (the caption)',
    ],
    'period-level': [
      'a level of the dasha periods (the main period, then the sub-periods), one row of bars',
      '`vedic.dasha.level.<n>` (the level caption)',
    ],
    balance: [
      'the balance of the first period at birth: the part of it that was left',
      '`vedic.dasha.balance` (the mark group)',
    ],
    'running-chain': [
      'the periods that run at the as-of date, one for each level (the running list and the marker)',
      '`vedic.dasha.running.title`, `vedic.dasha.running.chain.<n>` and `vedic.dasha.running.asof` (the groups)',
    ],
  }),
  {
    ns: 'planet',
    what: 'the planet or luminary {} as the lord of a period (the same id as in the Western chart)',
    node: '`vedic.dasha.period.<path>` (the period group, a lord that is one of the nine grahas)',
    names: SKY_BODIES,
  },
  {
    ns: 'point',
    what: 'the calculated point {} as the lord of a period (Rahu is the north node, Ketu the south node)',
    node: '`vedic.dasha.period.<path>` (the period group, a lord that is Rahu or Ketu)',
    names: ['north-node', 'south-node'],
  },
];

/**
 * The terms of the Vedic nakshatra picture (MM.D), namespace `vedic` again (the `vedic-glossary` guide serves all six of the namespace),
 * and the nine grahas on the rim: the ids of the squares (`planet:*`, `point:*`).
 */
const vedicNakshatraSpaces: readonly Space[] = [
  ...each('vedic', ['nakshatra', 'pada'], {
    nakshatra: [
      'a nakshatra, one of the 27 parts of the ring (a part and the word in the middle)',
      '`vedic.nakshatra.part.<n>` (the part group) and `vedic.nakshatra.caption` (the word in the middle)',
    ],
    pada: [
      'a pada, one of the four quarters of a nakshatra (the ticks of a part, and the number beside a graha at the density full)',
      '`vedic.nakshatra.pada.<n>` (the tick group) and `vedic.nakshatra.body.<id>.pada` (the number)',
    ],
  }),
  {
    ns: 'planet',
    what: 'the planet or luminary {} on the rim (the same id as in the Western chart)',
    node: '`vedic.nakshatra.body.<id>` (the graha group)',
    names: SKY_BODIES,
  },
  {
    ns: 'point',
    what: 'the calculated point {} on the rim (Rahu is the north node, Ketu the south node)',
    node: '`vedic.nakshatra.body.rahu` and `vedic.nakshatra.body.ketu` (the graha groups)',
    names: ['north-node', 'south-node'],
  },
];

/** The terms of the Hebrew year picture (MM.D), namespace `hebrew`, served by the `hebrew-glossary` guide (which also defines `she-be`, a word no mark carries). */
export const HEBREW_YEAR_TERM_NAMES = ['month', 'leap-year', 'omer', 'sefirah-pairing'] as const;
export type HebrewYearTermName = (typeof HEBREW_YEAR_TERM_NAMES)[number];

const hebrewYearSpaces: readonly Space[] = each('hebrew', HEBREW_YEAR_TERM_NAMES, {
  month: [
    'a month of the year, one segment of the ring',
    '`hebrew.month.<n>` (the month cell group)',
  ],
  'leap-year': [
    'the word of the centre that says the year is a leap year or a common one',
    '`hebrew.centre.leap` (the group)',
  ],
  omer: [
    'a day of the Omer count, one cell of the grid of 49',
    '`hebrew.omer.<n>` (the cell group)',
  ],
  'sefirah-pairing': [
    'the pairing of a day of the count: the names of the rows and columns of the grid, and the pairing written under it',
    '`hebrew.omer.week.<w>` and `hebrew.omer.day.<d>` (the name groups) and `hebrew.omer.pairing` (the pairing group)',
  ],
});

const numerologyPinnaclesSpaces: readonly Space[] = each('numerology', NUMEROLOGY_PINNACLES_TERMS, {
  'life-path': [
    'the life path number and the compound it was reduced from',
    '`numerology.life-path` (the cell group)',
  ],
  pinnacle: [
    'a pinnacle: one of the four bands of ages, its number and its compound',
    '`numerology.pinnacle.<1..4>` (the band group)',
  ],
  challenge: [
    'a challenge number (the four are drawn without ages)',
    '`numerology.challenge.<1..4>` (the cell group)',
  ],
  'compound-number': [
    'the compound number a number was reduced from',
    '`numerology.life-path.compound` and `numerology.pinnacle.<1..4>.compound` (the number groups)',
  ],
  'master-number-set': [
    "the master numbers the reduction stops at (the school's list, drawn from the density full)",
    '`numerology.note.masters` (the note group)',
  ],
});

/**
 * The terms of the Vedic Ashtakavarga picture (MM.D wave 3), namespace `vedic` again (the `vedic-glossary` guide): `bindu` on the count of
 * a box of a graha's or the Ascendant's table and `sarva` on the count of a box of the seven added. The name of a table in the middle
 * carries the id of the square's marks (the seven planets, the Ascendant) or `vedic:sarva`. No id names a sign, a table's total or a count.
 */
const vedicAshtakavargaSpaces: readonly Space[] = [
  ...each('vedic', ['bindu', 'sarva'], {
    bindu: [
      "a point (bindu): the number in a box of one graha's table or of the Ascendant's table",
      '`vedic.ashtakavarga.box.<sign>.points` (the count)',
    ],
    sarva: [
      'the seven added (sarvashtakavarga): the number in a box of that table, and the name of the table in the middle',
      '`vedic.ashtakavarga.box.<sign>.points` (the count) and `vedic.ashtakavarga.caption.sav` (the name)',
    ],
  }),
  {
    ns: 'planet',
    what: "the planet or luminary {} as the name of the graha's table in the middle (the same id as in the Western chart)",
    node: '`vedic.ashtakavarga.caption.<id>` (the name of the table)',
    names: SKY_BODIES,
  },
  {
    ns: 'angle',
    what: 'the chart angle {}, as the name of the Ascendant table in the middle and as the mark on the box of the Ascendant',
    node: '`vedic.ashtakavarga.caption.lagna` (the name) and `vedic.ashtakavarga.mark.asc` (the Ascendant mark, from the density labelled)',
    names: ['ascendant'],
  },
];

/**
 * The terms of the Western counts picture (MM.D wave 3): the name of a row (`element:*`) and of a column (`modality:*`), served by the
 * `western-astrology-glossary` guide (its `namespaces` gain `element` and `modality`), and the sign mark in the corner of a cell (the
 * Western chart's own `sign:*`). No id names a count, a total or what a cell means.
 */
const westernCountsSpaces: readonly Space[] = [
  {
    ns: 'element',
    what: 'the element {}: the name of one row of the grid',
    node: '`western.counts.row.<id>` (the row name)',
    names: ['fire', 'earth', 'air', 'water'],
  },
  {
    ns: 'modality',
    what: 'the modality {}: the name of one column of the grid',
    node: '`western.counts.column.<id>` (the column name)',
    names: ['cardinal', 'fixed', 'mutable'],
  },
  {
    ns: 'sign',
    what: 'the zodiac sign {}: the one sign of a cell (the same id as in the Western chart)',
    node: '`western.counts.cell.<element>.<modality>.sign` (the sign mark)',
    names: SIGNS,
  },
];

/**
 * The terms of the KP sub lord picture (MM.D wave 3), namespace `kp` (the `kp-glossary` guide): a part of the upper bar, a nakshatra of the
 * lower bar and a cusp mark; the nine planet marks carry the Western ids as the squares do. `sign-lord` and `sub-sub-lord` are not here:
 * no mark stands for either (they are columns of the table twin).
 */
const kpSublordsSpaces: readonly Space[] = [
  ...each('kp', ['sub-lord', 'star-lord', 'cusp'], {
    'sub-lord': [
      'a part of the zodiac bar: one of the 249 divisions, each told by its sub lord',
      '`kp.sublords.part.<n>` (the part group)',
    ],
    'star-lord': [
      'a nakshatra of the lower bar, told by its star lord',
      '`kp.sublords.nak.<row>.<n>` (the nakshatra group)',
    ],
    cusp: [
      'a cusp: the mark of a house cusp under a row (only with the birth place)',
      '`kp.sublords.cusp.<n>` (the cusp group, layer houses)',
    ],
  }),
  {
    ns: 'planet',
    what: 'the planet or luminary {} (the same id as in the Western chart)',
    node: '`kp.sublords.body.<id>` (the planet group)',
    names: SKY_BODIES,
  },
  {
    ns: 'point',
    what: 'the calculated point {} (Rahu is the north node, Ketu the south node)',
    node: '`kp.sublords.body.rahu` and `kp.sublords.body.ketu` (the planet groups)',
    names: ['north-node', 'south-node'],
  },
];

/**
 * The terms of the Feng Shui facing picture (MM.D wave 3), namespace `fengshui`: the 24 mountains of the ring by one id (a mark per
 * mountain would need 24 guide entries that gloss a name), the facing and the sitting mark, and the four letters inside the ring.
 */
const fengShuiFacingSpaces: readonly Space[] = each(
  'fengshui',
  ['mountain', 'facing', 'sitting', 'direction'],
  {
    mountain: [
      'one of the 24 mountains: a span of 15 degrees of the ring (the group term of all 24 names)',
      '`fengshui.facing.mountain.<n>` (the span group)',
    ],
    facing: [
      'the facing of the property: the mountain its bearing falls in, with the needle',
      '`fengshui.facing.mark.facing` (the mark group)',
    ],
    sitting: [
      'the sitting of the property: the mountain opposite the facing one',
      '`fengshui.facing.mark.sitting` (the mark group)',
    ],
    direction: [
      'a compass direction: one of the four letters inside the ring',
      '`fengshui.facing.rim.<N|E|S|W>` (the letter group)',
    ],
  },
);

/**
 * The terms of the Mesoamerican cycles picture (MM.D wave 3): ids of the `meso` namespace the birth picture owns (the `mesoamerican-glossary`
 * guide serves them), carried here on the table of the 260 positions, the ring of the 19 periods, the Calendar Round and the correlation.
 * No id names a day sign, a period or a position.
 */
const mesoamericanCyclesSpaces: readonly Space[] = each(
  'meso',
  ['tzolkin', 'haab', 'calendar-round', 'thirteen-day-group', 'correlation'],
  {
    tzolkin: [
      "the Tzolk'in: a position of the table of 260, and the caption of the table and the Tzolk'in entry of the Calendar Round",
      '`meso.cycles.tzolkin.<position>` (the cell group), `meso.cycles.caption.a` and `meso.cycles.round.tzolkin` (the entry)',
    ],
    haab: [
      'the Haab: a period of the ring of 19, and the caption of the ring and the Haab entry of the Calendar Round',
      '`meso.cycles.haab.<period>` (the period group), `meso.cycles.caption.b` and `meso.cycles.round.haab` (the entry)',
    ],
    'calendar-round': [
      "the Calendar Round: the two rings, the Haab outside and the Tzolk'in inside, with the date's two positions (the caption)",
      '`meso.cycles.caption.c` (the caption)',
    ],
    'thirteen-day-group': [
      'the thirteen-day group of the date: the dashed outline in the table and the word of its legend',
      '`meso.cycles.legend.group` (the legend group)',
    ],
    correlation: [
      'the correlation constant the dates are counted with (drawn from the density full)',
      '`meso.cycles.correlation` (the summary group)',
    ],
  },
);

/**
 * The terms of the Human Design centres picture (MM.D wave 4), namespace `human-design` (the `human-design-glossary` guide): the structure
 * words only. `centre` is one of the nine on the ring, `channel` a line joining two of them, `gate` the number written at a channel's end,
 * `defined` the second ring of a centre or the solid line of a channel that the chart lists. No id names a centre, a channel or a gate, and
 * none says what any of them means.
 */
export const HUMAN_DESIGN_CENTRES_TERMS = ['centre', 'channel', 'gate', 'defined'] as const;
export type HumanDesignCentresTerm = (typeof HUMAN_DESIGN_CENTRES_TERMS)[number];

const humanDesignCentresSpaces: readonly Space[] = each(
  'human-design',
  HUMAN_DESIGN_CENTRES_TERMS,
  {
    centre: [
      'a centre: one of the nine circles on the ring, a group of gates',
      '`hd.centre.<n>` (the centre group)',
    ],
    channel: [
      'a channel: a line joining two centres, written as the two gate numbers at its ends',
      '`hd.channel.<a-b>` (the channel group)',
    ],
    gate: [
      'a gate: a numbered place on the wheel, the number written at one end of a channel',
      '`hd.channel.<a-b>.gate.<g>` (the number)',
    ],
    defined: [
      "defined: listed in the chart's own list of defined centres or channels, told by the second ring of a centre and the solid line of a channel",
      '`hd.centre.<n>.ring` (the second ring), `hd.channel.<a-b>.line` (a solid line) and `hd.legend.ring`, `hd.legend.solid` (the key)',
    ],
  },
);

const SPACES: Readonly<Record<ChartTermKind, readonly Space[]>> = {
  western: [
    {
      ns: 'planet',
      what: 'the planet or luminary {}',
      node: '`western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups)',
      names: PLANETS,
    },
    {
      ns: 'point',
      what: 'the calculated point {}',
      node: '`western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups)',
      names: ['north-node', 'south-node', 'lilith'],
    },
    {
      ns: 'asteroid',
      what: 'the minor body {}',
      node: '`western.body.<id>`, `western.transit.body.<id>`, `western.grid.body.<id>` (groups)',
      names: ['chiron', 'ceres', 'pallas', 'juno', 'vesta'],
    },
    {
      ns: 'angle',
      what: 'the chart angle {}',
      node: '`western.angle.<id>` (spoke), and for ascendant and midheaven also `western.body.<id>`, `western.grid.body.<id>`',
      names: ['ascendant', 'midheaven', 'descendant', 'imum-coeli'],
    },
    {
      ns: 'sign',
      what: 'the zodiac sign {}',
      node: '`western.sign.<id>` (group)',
      names: SIGNS,
    },
    {
      ns: 'aspect',
      what: 'the aspect {}',
      node: '`western.aspect.<a>.<id>.<b>` (line or ring), `western.transit.aspect.<a>.<id>.<b>`, `western.grid.<a>.<b>` (the grid cell groups)',
      names: [
        'conjunction',
        'semi-sextile',
        'semi-square',
        'sextile',
        'quintile',
        'square',
        'trine',
        'sesquiquadrate',
        'biquintile',
        'quincunx',
        'opposition',
      ],
    },
    {
      ns: 'house-system',
      what: 'the house system {} that divided the chart (only when houses are drawn)',
      node: '`western.house.<n>` (the house groups)',
      names: [
        'placidus',
        'koch',
        'whole-sign',
        'equal',
        'porphyry',
        'regiomontanus',
        'campanus',
        'topocentric',
      ],
    },
    {
      ns: 'motion',
      what: 'the apparent motion {}',
      node: '`western.body.<id>.retro` and `western.transit.body.<id>.retro` (the mark)',
      names: ['retrograde'],
    },
  ],
  ziwei: [
    {
      ns: 'ziwei-palace',
      what: 'the palace role {} (the role the palace has in the period shown)',
      node: '`ziwei.palace.<branch>` (the palace group)',
      names: ZIWEI_ROLES,
    },
    {
      ns: 'ziwei-palace',
      what: 'the palace mark {}',
      node: '`ziwei.palace.<branch>.mark.soul` (命宫, with the role above), `.mark.body` (身宫), `.mark.original` (来因宫)',
      names: ZIWEI_MARKS,
    },
    {
      ns: 'ziwei-star',
      what: 'the star named {} (as a name: 主星, 辅星 or 杂曜)',
      node: '`ziwei.star.<name>` (the star group)',
      names: ZIWEI_STARS,
    },
    {
      ns: 'ziwei-hua',
      what: 'the 四化 transformation {}',
      node: '`ziwei.mutagen.<lu|quan|ke|ji>` (the mark on a star) and `ziwei.flying.<lu|quan|ke|ji>` (a 飞化 line)',
      names: Object.values(ZIWEI_HUA),
    },
  ],
  'bazi-pillars': [
    {
      ns: 'bazi-pillar',
      what: 'the {} pillar',
      node: '`bazi.pillar.<year|month|day|hour>` (the pillar column)',
      names: ['year', 'month', 'day', 'hour'],
    },
    {
      ns: 'bazi-stem',
      what: 'the heavenly stem {}',
      node: '`bazi.pillar.<p>.stem`, `bazi.pillar.<p>.hidden.<i>` (藏干)',
      names: STEMS,
    },
    {
      ns: 'bazi-branch',
      what: 'the earthly branch {}',
      node: '`bazi.pillar.<p>.branch`',
      names: BRANCHES,
    },
    {
      ns: 'bazi-ten-god',
      what: 'the ten-god row entry {} (日主 is the day stem itself)',
      node: '`bazi.god.<name>` (the ten god of a stem, a hidden stem or a 大运)',
      names: TEN_GODS,
    },
    {
      ns: 'bazi-element',
      what: 'the element {}',
      node: '`bazi.pillar.<p>.stem.element`, `bazi.pillar.<p>.branch.element`, `bazi.element.<wood|fire|earth|metal|water>` (the bars)',
      names: ELEMENTS,
    },
    {
      ns: 'bazi-nayin',
      what: 'the 纳音 name {}',
      node: '`bazi.pillar.<p>.nayin` (only when the chart shows 纳音)',
      names: NAYIN,
    },
    {
      ns: 'bazi-stage',
      what: 'the 十二长生 stage {}',
      node: '`bazi.pillar.<p>.twelve_stage` (only when the chart shows the stages)',
      names: STAGES,
    },
    {
      ns: 'bazi-concept',
      what: 'the word {} of a row head or a caption',
      node: '`bazi.row.<god|stem|branch|hidden|nayin|twelve_stage>` (row heads), `bazi.dayun.caption` and `bazi.dayun.<i>` (大运), `bazi.elements.caption` (五行)',
      names: BAZI_CONCEPTS,
    },
  ],
  'bazi-sky': [
    {
      ns: 'bazi-branch',
      what: 'the month branch {}',
      node: '`bazi.sky.branch.<branch>` (the sector group)',
      names: BRANCHES,
    },
    {
      ns: 'bazi-solar-term',
      what: 'the solar term {}',
      node: '`bazi.sky.term.<name>` (the 节气 group)',
      names: SOLAR_TERMS,
    },
    {
      ns: 'planet',
      what: 'the planet or luminary {} (the same id as in the Western chart)',
      node: '`bazi.sky.body.<id>` (the body group)',
      names: SKY_BODIES,
    },
  ],
  'vedic-north': vedicSpaces('north'),
  'vedic-south': vedicSpaces('south'),
  'mesoamerican-birth': mesoSpaces,
  'fengshui-mansions': fengShuiMansionsSpaces,
  'fengshui-plate': fengShuiPlateSpaces,
  'vedic-dasha': vedicDashaSpaces,
  'numerology-pinnacles': numerologyPinnaclesSpaces,
  'vedic-nakshatra': vedicNakshatraSpaces,
  'hebrew-year': hebrewYearSpaces,
  'vedic-ashtakavarga': vedicAshtakavargaSpaces,
  'western-counts': westernCountsSpaces,
  'kp-sublords': kpSublordsSpaces,
  'fengshui-facing': fengShuiFacingSpaces,
  'mesoamerican-cycles': mesoamericanCyclesSpaces,
  'human-design-centres': humanDesignCentresSpaces,
};

const fill = (what: string, name: string) => what.replace('{}', name);

/** The closed set of term ids per chart, with what each names and which node carries it. One place; docs/CHART-TERMS.md prints it. */
export const CHART_TERMS: Readonly<Record<ChartTermKind, readonly ChartTerm[]>> = Object.freeze(
  Object.fromEntries(
    CHART_TERM_KINDS.map((kind) => [
      kind,
      Object.freeze(
        SPACES[kind].flatMap((s) =>
          s.names.map((name) => ({
            id: `${s.ns}:${name}`,
            names: fill(s.what, name),
            node: s.node,
          })),
        ),
      ),
    ]),
  ) as Record<ChartTermKind, readonly ChartTerm[]>,
);

const ALL_IDS: ReadonlySet<string> = new Set(
  Object.values(CHART_TERMS).flatMap((list) => list.map((t) => t.id)),
);

/** The namespaces of all charts in the order a legend groups them. A guide that serves a chart lists the ones it defines in `namespaces`. */
export const CHART_TERM_NAMESPACES: readonly string[] = [
  ...new Set(CHART_TERM_KINDS.flatMap((kind) => SPACES[kind].map((s) => s.ns))),
];

/** Is this id one a chart picture can carry? */
export const isChartTerm = (id: string): boolean => ALL_IDS.has(id);

/** `<namespace>:<name>` when the closed set has it, else undefined (so a builder can never put a stray id in a scene). */
export function chartTerm(namespace: string, name: string | undefined): string | undefined {
  if (name === undefined) return undefined;
  const id = `${namespace}:${name}`;
  return ALL_IDS.has(id) && TERM_ID.test(id) ? id : undefined;
}

/** `{ term }` for a node's extras, or nothing: spread it where a node is made. */
export function termProp(namespace: string, name: string | undefined): { term?: string } {
  const term = chartTerm(namespace, name);
  return term === undefined ? {} : { term };
}

/** A Western body, point or angle id of the payload (`north_node`, `asc`) as [namespace, name]. */
const BODY_TERM: Readonly<Record<string, readonly [string, string]>> = {
  ...Object.fromEntries(PLANETS.map((p) => [p, ['planet', p] as const])),
  north_node: ['point', 'north-node'],
  south_node: ['point', 'south-node'],
  lilith: ['point', 'lilith'],
  ...Object.fromEntries(
    ['chiron', 'ceres', 'pallas', 'juno', 'vesta'].map((p) => [p, ['asteroid', p] as const]),
  ),
  asc: ['angle', 'ascendant'],
  mc: ['angle', 'midheaven'],
  dsc: ['angle', 'descendant'],
  ic: ['angle', 'imum-coeli'],
};

/** The term of a Western body id (`sun`, `north_node`, `asc`), as extras for the node that draws it. */
export function bodyTermProp(body: string): { term?: string } {
  const pair = Object.hasOwn(BODY_TERM, body) ? BODY_TERM[body] : undefined;
  return pair ? termProp(pair[0], pair[1]) : {};
}

/** The distinct terms a scene carries, in the order the nodes are drawn (the order of the chart itself, never sorted by anything else). */
export function sceneTerms(scene: Pick<Scene, 'layers'>): string[] {
  const seen = new Set<string>();
  for (const n of walkNodes(scene.layers)) if (n.term !== undefined) seen.add(n.term);
  return [...seen];
}

/** Node key -> term, for the nodes that have one. */
export function termsByKey(scene: Pick<Scene, 'layers'>): Map<string, string> {
  const out = new Map<string, string>();
  for (const n of walkNodes(scene.layers)) if (n.term !== undefined) out.set(n.key, n.term);
  return out;
}

/** The namespace of a term id (`ziwei-star` of `ziwei-star:紫微`). */
export const termNamespace = (id: string): string => id.slice(0, id.indexOf(':'));

/** The group term that explains a whole kind of mark (ADR-0085): not in the closed list above (no mark carries it), but an id of the same guide. */
const GROUP_OF_NAMESPACE: ReadonlyMap<string, string> = new Map([
  ['planet', 'western-astrology:planet'],
  ['bazi-stem', 'bazi-concept:天干'],
  ['bazi-branch', 'bazi-concept:地支'],
  ['bazi-element', 'bazi-concept:五行'],
  ['bazi-nayin', 'bazi-concept:纳音'],
  ['bazi-stage', 'bazi-concept:十二长生'],
  ['bazi-solar-term', 'bazi-concept:节气'],
]);
/** A star's group follows the provider's own three lists, not a second hand-typed table. */
const GROUP_OF_STAR: ReadonlyMap<string, string> = new Map([
  ...ZIWEI_MAJOR.map((name) => [name, 'ziwei:主星'] as const),
  ...ZIWEI_AUX.map((name) => [name, 'ziwei:辅星'] as const),
  ...ZIWEI_MISC.map((name) => [name, 'ziwei:杂曜'] as const),
]);

/**
 * The glossary id whose text explains `id` when no guide defines `id` itself (ADR-0085): `bazi-stem:甲` is explained by
 * `bazi-concept:天干`, `ziwei-star:左辅` by `ziwei:辅星`, `planet:mercury` by `western-astrology:planet`. Pure and fixed: an id outside the
 * closed list, or one with no group, has none. A fallback never points at another fallback. The web looks it up; no scene carries it.
 */
export function chartTermFallback(id: string): string | undefined {
  if (!ALL_IDS.has(id)) return undefined;
  const namespace = termNamespace(id);
  return namespace === 'ziwei-star'
    ? GROUP_OF_STAR.get(id.slice(namespace.length + 1))
    : GROUP_OF_NAMESPACE.get(namespace);
}
