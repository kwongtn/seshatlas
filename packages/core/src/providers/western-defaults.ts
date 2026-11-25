// The built-in western-astrology data, the same as packages/packs/methods/western-astrology/*.yaml (a test compares them).
// Core is browser-safe and cannot read the pack folder, so the provider uses this when no pack data is passed
// (`opts.chart_data`). Edit the YAML, then copy the change here; `western-data.test.ts` fails until they match.
import type {
  LotsData,
  ParallelsData,
  PatternsData,
  StarsData,
  TimingData,
  WesternData,
} from './western-data.js';

export const DEFAULT_WESTERN_DATA: WesternData = {
  aspects: [
    {
      id: 'conjunction',
      angle: 0,
      kind: 'major',
      names: {
        en: 'conjunction',
        'zh-CN': '合相',
        'zh-TW': '合相',
      },
    },
    {
      id: 'semi-sextile',
      angle: 30,
      kind: 'minor',
      names: {
        en: 'semi-sextile',
        'zh-CN': '半六分相',
        'zh-TW': '半六分相',
      },
    },
    {
      id: 'semi-square',
      angle: 45,
      kind: 'minor',
      names: {
        en: 'semi-square',
        'zh-CN': '半四分相',
        'zh-TW': '半四分相',
      },
    },
    {
      id: 'sextile',
      angle: 60,
      kind: 'major',
      names: {
        en: 'sextile',
        'zh-CN': '六分相',
        'zh-TW': '六分相',
      },
    },
    {
      id: 'quintile',
      angle: 72,
      kind: 'minor',
      names: {
        en: 'quintile',
        'zh-CN': '五分相',
        'zh-TW': '五分相',
      },
    },
    {
      id: 'square',
      angle: 90,
      kind: 'major',
      names: {
        en: 'square',
        'zh-CN': '四分相',
        'zh-TW': '四分相',
      },
    },
    {
      id: 'trine',
      angle: 120,
      kind: 'major',
      names: {
        en: 'trine',
        'zh-CN': '三分相',
        'zh-TW': '三分相',
      },
    },
    {
      id: 'sesquiquadrate',
      angle: 135,
      kind: 'minor',
      names: {
        en: 'sesquiquadrate',
        'zh-CN': '补八分相',
        'zh-TW': '補八分相',
      },
    },
    {
      id: 'biquintile',
      angle: 144,
      kind: 'minor',
      names: {
        en: 'biquintile',
        'zh-CN': '双五分相',
        'zh-TW': '雙五分相',
      },
    },
    {
      id: 'quincunx',
      angle: 150,
      kind: 'minor',
      names: {
        en: 'quincunx',
        'zh-CN': '十二分之五相',
        'zh-TW': '十二分之五相',
      },
    },
    {
      id: 'opposition',
      angle: 180,
      kind: 'major',
      names: {
        en: 'opposition',
        'zh-CN': '对分相',
        'zh-TW': '對分相',
      },
    },
  ],
  presets: [
    {
      id: 'modern',
      default: true,
      names: {
        en: 'Modern',
        'zh-CN': '现代',
        'zh-TW': '現代',
      },
      by: 'aspect',
      orbs: {
        conjunction: 8,
        opposition: 8,
        trine: 8,
        square: 7,
        sextile: 5,
        quincunx: 3,
        'semi-sextile': 2,
        'semi-square': 2,
        sesquiquadrate: 2,
        quintile: 2,
        biquintile: 2,
      },
    },
    {
      id: 'traditional',
      names: {
        en: 'Traditional (Lilly moieties)',
        'zh-CN': '传统（利利半容许度）',
        'zh-TW': '傳統（利利半容許度）',
      },
      by: 'body',
      aspects: ['conjunction', 'sextile', 'square', 'trine', 'opposition'],
      body_orbs: {
        default: 5,
        sun: 15,
        moon: 12,
        saturn: 9,
        jupiter: 9,
        mars: 7,
        venus: 7,
        mercury: 7,
      },
      default: false,
    },
    {
      id: 'tight',
      names: {
        en: 'Tight',
        'zh-CN': '紧密',
        'zh-TW': '緊密',
      },
      by: 'aspect',
      orbs: {
        conjunction: 3,
        opposition: 3,
        trine: 3,
        square: 3,
        sextile: 2,
        quincunx: 1,
        'semi-sextile': 1,
        'semi-square': 1,
        sesquiquadrate: 1,
        quintile: 1,
        biquintile: 1,
      },
      default: false,
    },
  ],
  bodies: [
    {
      id: 'sun',
      group: 'planet',
      default: true,
      names: {
        en: 'Sun',
        'zh-CN': '太阳',
        'zh-TW': '太陽',
      },
      aspects: true,
    },
    {
      id: 'moon',
      group: 'planet',
      default: true,
      names: {
        en: 'Moon',
        'zh-CN': '月亮',
        'zh-TW': '月亮',
      },
      aspects: true,
    },
    {
      id: 'mercury',
      group: 'planet',
      default: true,
      names: {
        en: 'Mercury',
        'zh-CN': '水星',
        'zh-TW': '水星',
      },
      aspects: true,
    },
    {
      id: 'venus',
      group: 'planet',
      default: true,
      names: {
        en: 'Venus',
        'zh-CN': '金星',
        'zh-TW': '金星',
      },
      aspects: true,
    },
    {
      id: 'mars',
      group: 'planet',
      default: true,
      names: {
        en: 'Mars',
        'zh-CN': '火星',
        'zh-TW': '火星',
      },
      aspects: true,
    },
    {
      id: 'jupiter',
      group: 'planet',
      default: true,
      names: {
        en: 'Jupiter',
        'zh-CN': '木星',
        'zh-TW': '木星',
      },
      aspects: true,
    },
    {
      id: 'saturn',
      group: 'planet',
      default: true,
      names: {
        en: 'Saturn',
        'zh-CN': '土星',
        'zh-TW': '土星',
      },
      aspects: true,
    },
    {
      id: 'uranus',
      group: 'planet',
      default: true,
      names: {
        en: 'Uranus',
        'zh-CN': '天王星',
        'zh-TW': '天王星',
      },
      aspects: true,
    },
    {
      id: 'neptune',
      group: 'planet',
      default: true,
      names: {
        en: 'Neptune',
        'zh-CN': '海王星',
        'zh-TW': '海王星',
      },
      aspects: true,
    },
    {
      id: 'pluto',
      group: 'planet',
      default: true,
      names: {
        en: 'Pluto',
        'zh-CN': '冥王星',
        'zh-TW': '冥王星',
      },
      aspects: true,
    },
    {
      id: 'north_node',
      group: 'point',
      default: true,
      names: {
        en: 'North Node',
        'zh-CN': '北交点',
        'zh-TW': '北交點',
      },
      aspects: true,
    },
    {
      id: 'south_node',
      group: 'point',
      default: true,
      aspects: false,
      names: {
        en: 'South Node',
        'zh-CN': '南交点',
        'zh-TW': '南交點',
      },
    },
    {
      id: 'lilith',
      group: 'point',
      default: false,
      names: {
        en: 'Black Moon Lilith',
        'zh-CN': '黑月莉莉丝',
        'zh-TW': '黑月莉莉絲',
      },
      aspects: true,
    },
    {
      id: 'chiron',
      group: 'asteroid',
      default: false,
      names: {
        en: 'Chiron',
        'zh-CN': '凯龙星',
        'zh-TW': '凱龍星',
      },
      aspects: true,
    },
    {
      id: 'ceres',
      group: 'asteroid',
      default: false,
      names: {
        en: 'Ceres',
        'zh-CN': '谷神星',
        'zh-TW': '穀神星',
      },
      aspects: true,
    },
    {
      id: 'pallas',
      group: 'asteroid',
      default: false,
      names: {
        en: 'Pallas',
        'zh-CN': '智神星',
        'zh-TW': '智神星',
      },
      aspects: true,
    },
    {
      id: 'juno',
      group: 'asteroid',
      default: false,
      names: {
        en: 'Juno',
        'zh-CN': '婚神星',
        'zh-TW': '婚神星',
      },
      aspects: true,
    },
    {
      id: 'vesta',
      group: 'asteroid',
      default: false,
      names: {
        en: 'Vesta',
        'zh-CN': '灶神星',
        'zh-TW': '灶神星',
      },
      aspects: true,
    },
    {
      id: 'asc',
      group: 'angle',
      default: true,
      names: {
        en: 'Ascendant',
        'zh-CN': '上升点',
        'zh-TW': '上升點',
      },
      aspects: true,
    },
    {
      id: 'mc',
      group: 'angle',
      default: true,
      names: {
        en: 'Midheaven',
        'zh-CN': '天顶',
        'zh-TW': '天頂',
      },
      aspects: true,
    },
    {
      id: 'dsc',
      group: 'angle',
      default: true,
      aspects: false,
      names: {
        en: 'Descendant',
        'zh-CN': '下降点',
        'zh-TW': '下降點',
      },
    },
    {
      id: 'ic',
      group: 'angle',
      default: true,
      aspects: false,
      names: {
        en: 'Imum Coeli',
        'zh-CN': '天底',
        'zh-TW': '天底',
      },
    },
    {
      id: 'vertex',
      group: 'angle',
      default: true,
      names: {
        en: 'Vertex',
        'zh-CN': '宿命点',
        'zh-TW': '宿命點',
      },
      aspects: true,
    },
  ],
} as WesternData;

// The built-in lots.yaml and patterns.yaml as the reader returns them (a test compares them: edit the YAML, then copy the change here).
export const DEFAULT_WESTERN_LOTS: LotsData = {
  source:
    'Lots: Firmicus Maternus, Mathesis (Kroll and Skutsch Latin) and Ptolemy, Tetrabiblos (Ashmand 1822) and Lilly, Christian Astrology (1647) are public domain. Valens, Anthology (M. Riley draft translation): only the formula is used, and the licence of that translation is unclear.',
  sect: {
    default: 'sun-house',
    source:
      'Day or night is decided by a rule of this pack, not by a primary text: no source read states it as a rule. Lilly (1647) defines above the earth as houses 12 to 7.',
    rules: [
      {
        id: 'sun-house',
        names: {
          en: 'Sun in houses 7 to 12',
        },
        source:
          "This pack's rule: day when the Sun is in houses 7 to 12 of the chart's own houses.",
      },
      {
        id: 'sun-horizon',
        names: {
          en: 'Sun above the horizon (Ascendant test)',
        },
        source:
          "This pack's rule: day when the Sun's longitude minus the Ascendant's, mod 360, is at least 180. It differs from sun-house only in a Whole Sign chart.",
      },
    ],
  },
  lots: [
    {
      id: 'fortune',
      names: {
        en: 'Lot of Fortune',
      },
      plus: 'asc',
      add: 'moon',
      subtract: 'sun',
      reverse_at_night: true,
      source:
        'Firmicus Maternus, Mathesis IV.17 (Kroll and Skutsch Latin, public domain): by day from the Sun to the Moon, by night from the Moon to the Sun, counted from the horoscope.',
    },
    {
      id: 'fortune-fixed',
      names: {
        en: 'Lot of Fortune (same formula by day and night)',
      },
      plus: 'asc',
      add: 'moon',
      subtract: 'sun',
      reverse_at_night: false,
      source:
        'Ptolemy, Tetrabiblos ch. XIII (Ashmand 1822, public domain): the same arcs in all cases, both by night and day. Lilly, Christian Astrology (1647) pp. 143-144 (public domain) says some have used the reversal and gives the Ptolemaic way as the consensus of his day.',
    },
    {
      id: 'spirit',
      names: {
        en: 'Lot of Spirit',
      },
      plus: 'asc',
      add: 'sun',
      subtract: 'moon',
      reverse_at_night: true,
      source:
        'Valens, Anthology II.22 (formula only; the licence of the Riley draft translation is unclear and none of its text is used): by day from the Moon to the Sun, by night from the Sun to the Moon. Firmicus IV.18 as printed gives the arcs of Fortune and is not used.',
    },
  ],
  lot_sets: [
    {
      id: 'reversed',
      names: {
        en: 'Reversed at night (Firmicus, Valens)',
      },
      default: true,
      lots: ['fortune', 'spirit'],
      source: "This pack's grouping of the lots above: the schools that reverse the arcs by night.",
    },
    {
      id: 'ptolemy-lilly',
      names: {
        en: 'Ptolemy and Lilly',
      },
      default: false,
      lots: ['fortune-fixed'],
      source:
        "This pack's grouping of the lot above: the school that does not reverse the arcs by night.",
    },
  ],
};
export const DEFAULT_WESTERN_PATTERNS: PatternsData = {
  source:
    "These are this pack's definitions, given as geometry. No textbook was read: the geometry follows common definitions found in secondary sources (web articles), and no threshold rests on two sources. The parallels orb rests on secondary sources only. The obliquity is the IAU 2006 mean obliquity (Hilton et al. 2006; coefficients as in ERFA obl06).",
  patterns: [
    {
      id: 'grand-trine',
      names: {
        en: 'grand trine',
      },
      nodes: ['a', 'b', 'c'],
      edges: [
        ['a', 'b', 'trine'],
        ['b', 'c', 'trine'],
        ['a', 'c', 'trine'],
      ],
      suppresses: [],
      source:
        'Definition of this pack: three bodies, every pair in trine. Secondary sources; no same-element rule.',
    },
    {
      id: 't-square',
      names: {
        en: 'T-square',
      },
      nodes: ['a', 'b', 'c'],
      edges: [
        ['a', 'b', 'opposition'],
        ['a', 'c', 'square'],
        ['b', 'c', 'square'],
      ],
      suppresses: [],
      source:
        'Definition of this pack: two bodies in opposition and a third in square to both. Secondary sources; no same-modality rule.',
    },
    {
      id: 'grand-cross',
      names: {
        en: 'grand cross',
      },
      nodes: ['a', 'b', 'c', 'd'],
      edges: [
        ['a', 'b', 'square'],
        ['b', 'c', 'square'],
        ['c', 'd', 'square'],
        ['d', 'a', 'square'],
        ['a', 'c', 'opposition'],
        ['b', 'd', 'opposition'],
      ],
      suppresses: ['t-square'],
      source:
        'Definition of this pack: four bodies, two oppositions and four squares. Secondary sources (a web article that cites none); no same-modality rule.',
    },
    {
      id: 'yod',
      names: {
        en: 'yod',
      },
      nodes: ['a', 'b', 'c'],
      edges: [
        ['a', 'b', 'sextile'],
        ['a', 'c', 'quincunx'],
        ['b', 'c', 'quincunx'],
      ],
      suppresses: [],
      source:
        'Definition of this pack: two bodies in sextile and a third in quincunx to both. A secondary source only; the quincunx is a minor aspect, so the yod is searched only while minor aspects are in use.',
    },
    {
      id: 'kite',
      names: {
        en: 'kite',
      },
      nodes: ['a', 'b', 'c', 'd'],
      edges: [
        ['a', 'b', 'trine'],
        ['b', 'c', 'trine'],
        ['a', 'c', 'trine'],
        ['d', 'a', 'opposition'],
        ['d', 'b', 'sextile'],
        ['d', 'c', 'sextile'],
      ],
      suppresses: ['grand-trine'],
      source:
        'Definition of this pack: a grand trine and a fourth body opposite one of its three bodies and in sextile to the other two. Web sources only; some definitions stop at the opposition.',
    },
    {
      id: 'mystic-rectangle',
      names: {
        en: 'mystic rectangle',
      },
      nodes: ['a', 'b', 'c', 'd'],
      edges: [
        ['a', 'b', 'sextile'],
        ['b', 'c', 'trine'],
        ['c', 'd', 'sextile'],
        ['d', 'a', 'trine'],
        ['a', 'c', 'opposition'],
        ['b', 'd', 'opposition'],
      ],
      suppresses: [],
      source:
        'Definition of this pack: four bodies, two oppositions, two sextiles and two trines. Web sources only.',
    },
  ],
  clusters: [
    {
      id: 'stellium',
      names: {
        en: 'stellium',
      },
      by: 'sign',
      min_bodies: 3,
      source:
        'Definition of this pack: three or more bodies in one sign. No textbook was read; some authors use a span of 8 to 10 degrees instead, which makes two groups overlap, so this pack counts by sign.',
    },
  ],
  include_angles: false,
};
export const DEFAULT_WESTERN_PARALLELS: ParallelsData = {
  source:
    'The orb of 1 degree rests on secondary sources only (two web articles); no textbook was read. A parallel is equal declination on the same side of the equator, a contraparallel equal magnitude on opposite sides. The out-of-bounds boundary is the mean obliquity of date (IAU 2006, ERFA obl06); the Sun is left out of that test.',
  orb: 1,
  bodies: [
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
  ],
  out_of_bounds: {
    boundary: 'mean-obliquity',
    exclude: ['sun'],
  },
};

// The built-in fixed-stars.yaml as the reader returns it (a test compares them: edit the YAML, then copy the change here).
export const DEFAULT_WESTERN_STARS: StarsData = {
  source:
    "Star data: the V magnitudes are from the Swiss Ephemeris star file sefstars.txt (Astrodienst AG; compiled from S. Moshier, V. Abramov, D. Koch and the SIMBAD database, CDS), which is not part of this pack; the positions come from that file. The magnitude class of each star is this pack's own assignment (V rounded to the nearest class), not Robson's. Orbs and the royal stars: Robson (1923), public domain.",
  star_orbs: [
    {
      id: 'robson-1923',
      names: {
        en: 'Robson (1923), by magnitude class',
        'zh-CN': '罗布森（1923），按星等级',
        'zh-TW': '羅布森（1923），按星等級',
      },
      default: true,
      orbs: {
        '1': 7.5,
        '2': 5.5,
        '3': 3.6667,
        '4': 1.5,
      },
      source:
        'Robson, The Fixed Stars and Constellations in Astrology (1923) p. 103 (public domain), read on the scan: the orbs of the 1st to 4th magnitude for the conjunction and the opposition. This pack uses them for the conjunction only.',
    },
  ],
  stars: [
    {
      id: 'aldebaran',
      lib: 'Aldebaran,alTau',
      v: 0.86,
      class: 1,
      names: {
        en: 'Aldebaran',
        'zh-CN': '毕宿五',
        'zh-TW': '畢宿五',
      },
    },
    {
      id: 'regulus',
      lib: 'Regulus,alLeo',
      v: 1.4,
      class: 1,
      names: {
        en: 'Regulus',
        'zh-CN': '轩辕十四',
        'zh-TW': '軒轅十四',
      },
    },
    {
      id: 'antares',
      lib: 'Antares,alSco',
      v: 0.91,
      class: 1,
      names: {
        en: 'Antares',
        'zh-CN': '心宿二',
        'zh-TW': '心宿二',
      },
    },
    {
      id: 'fomalhaut',
      lib: 'Fomalhaut,alPsA',
      v: 1.16,
      class: 1,
      names: {
        en: 'Fomalhaut',
        'zh-CN': '北落师门',
        'zh-TW': '北落師門',
      },
    },
    {
      id: 'algol',
      lib: 'Algol,bePer',
      v: 2.12,
      class: 2,
      names: {
        en: 'Algol',
        'zh-CN': '大陵五',
        'zh-TW': '大陵五',
      },
    },
    {
      id: 'alcyone',
      lib: 'Alcyone,etTau',
      v: 2.87,
      class: 3,
      names: {
        en: 'Alcyone (Pleiades)',
        'zh-CN': '昴宿六（昴星团）',
        'zh-TW': '昴宿六（昴星團）',
      },
    },
    {
      id: 'capella',
      lib: 'Capella,alAur',
      v: 0.08,
      class: 1,
      names: {
        en: 'Capella',
        'zh-CN': '五车二',
        'zh-TW': '五車二',
      },
    },
    {
      id: 'sirius',
      lib: 'Sirius,alCMa',
      v: -1.46,
      class: 1,
      names: {
        en: 'Sirius',
        'zh-CN': '天狼星',
        'zh-TW': '天狼星',
      },
    },
    {
      id: 'procyon',
      lib: 'Procyon,alCMi',
      v: 0.37,
      class: 1,
      names: {
        en: 'Procyon',
        'zh-CN': '南河三',
        'zh-TW': '南河三',
      },
    },
    {
      id: 'alkaid',
      lib: 'Alkaid,etUMa',
      v: 1.86,
      class: 2,
      names: {
        en: 'Alkaid',
        'zh-CN': '摇光',
        'zh-TW': '搖光',
      },
    },
    {
      id: 'algorab',
      lib: 'Algorab,deCrv',
      v: 2.94,
      class: 3,
      names: {
        en: 'Algorab',
        'zh-CN': '轸宿三',
        'zh-TW': '軫宿三',
      },
    },
    {
      id: 'spica',
      lib: 'Spica,alVir',
      v: 0.97,
      class: 1,
      names: {
        en: 'Spica',
        'zh-CN': '角宿一',
        'zh-TW': '角宿一',
      },
    },
    {
      id: 'arcturus',
      lib: 'Arcturus,alBoo',
      v: -0.05,
      class: 1,
      names: {
        en: 'Arcturus',
        'zh-CN': '大角星',
        'zh-TW': '大角星',
      },
    },
    {
      id: 'alphecca',
      lib: 'Alphecca,alCrB',
      v: 2.24,
      class: 2,
      names: {
        en: 'Alphecca',
        'zh-CN': '贯索四',
        'zh-TW': '貫索四',
      },
    },
    {
      id: 'vega',
      lib: 'Vega,alLyr',
      v: 0.03,
      class: 1,
      names: {
        en: 'Vega',
        'zh-CN': '织女一',
        'zh-TW': '織女一',
      },
    },
    {
      id: 'deneb-algedi',
      lib: 'Deneb Algedi,deCap',
      v: 2.83,
      class: 3,
      names: {
        en: 'Deneb Algedi',
        'zh-CN': '垒壁阵四',
        'zh-TW': '壘壁陣四',
      },
    },
  ],
  star_sets: [
    {
      id: 'royal',
      names: {
        en: 'Royal stars (Robson 1923)',
        'zh-CN': '四大王星（罗布森 1923）',
        'zh-TW': '四大王星（羅布森 1923）',
      },
      default: true,
      stars: ['aldebaran', 'regulus', 'antares', 'fomalhaut'],
      source:
        'Robson, The Fixed Stars and Constellations in Astrology (1923) p. 120, entry for Aldebaran (public domain; read from the OCR text, the scan page was not viewed): the four stars he names as the royal stars.',
    },
    {
      id: 'behenian',
      names: {
        en: 'Behenian stars (Agrippa 1651)',
        'zh-CN': '贝赫尼恒星（阿格里帕 1651）',
        'zh-TW': '貝赫尼恆星（阿格里帕 1651）',
      },
      default: false,
      stars: [
        'algol',
        'alcyone',
        'aldebaran',
        'capella',
        'sirius',
        'procyon',
        'regulus',
        'alkaid',
        'algorab',
        'spica',
        'arcturus',
        'alphecca',
        'antares',
        'vega',
        'deneb-algedi',
      ],
      source:
        'Agrippa, Three Books of Occult Philosophy (Freake 1651) II ch. XLVII (public domain): the fifteen names. The mapping of his descriptive names to these stars rests on a secondary source (Wikipedia), not on his text; Alcyone stands for the Pleiades.',
    },
  ],
};

// The built-in rulerships.yaml and year-lengths.yaml as the reader returns them (MM.4a; a test compares them: edit the YAML, then copy the change here).
// The default year length is the constant of the progression code (`TROPICAL_YEAR_DAYS`, western-kernel.ts); a test holds the two equal.
export const DEFAULT_WESTERN_TIMING: TimingData = {
  rulerships: [
    {
      id: 'traditional',
      default: true,
      names: {
        en: 'Traditional rulers (domicile)',
        'zh-CN': '传统守护星',
        'zh-TW': '傳統守護星',
      },
      source:
        "Claudius Ptolemy, Tetrabiblos, tr. J. M. Ashmand (1822; public domain), Book I chapter XX (Ashmand's numbering), 'Houses of the Planets'. The same assignments for Saturn, Jupiter and Mars in William Lilly, Christian Astrology (1647), chapters VIII to X (OCR read; symbols garbled). Facts only: no text is copied.",
      rulers: {
        aries: 'mars',
        taurus: 'venus',
        gemini: 'mercury',
        cancer: 'moon',
        leo: 'sun',
        virgo: 'mercury',
        libra: 'venus',
        scorpio: 'mars',
        sagittarius: 'jupiter',
        capricorn: 'saturn',
        aquarius: 'saturn',
        pisces: 'jupiter',
      },
    },
    {
      id: 'modern',
      default: false,
      names: {
        en: 'Modern rulers (Uranus, Neptune and Pluto added)',
        'zh-CN': '现代守护星',
        'zh-TW': '現代守護星',
      },
      source:
        "The traditional set with Uranus for Aquarius, Neptune for Pisces and Pluto for Scorpio in place of Saturn, Jupiter and Mars, as in 20th-century Western practice (English Wikipedia, 'Astrological sign', modern column, cites Hone 1978 p. 21: not read). Origin not traced; no primary source read. Facts only.",
      rulers: {
        aries: 'mars',
        taurus: 'venus',
        gemini: 'mercury',
        cancer: 'moon',
        leo: 'sun',
        virgo: 'mercury',
        libra: 'venus',
        scorpio: 'pluto',
        sagittarius: 'jupiter',
        capricorn: 'saturn',
        aquarius: 'uranus',
        pisces: 'neptune',
      },
    },
  ],
  year_lengths: [
    {
      id: 'tropical',
      default: true,
      days: 365.2422,
      names: {
        en: 'Tropical year (365.2422 days)',
        'zh-CN': '回归年（365.2422 日）',
        'zh-TW': '回歸年（365.2422 日）',
      },
      source:
        'The tropical year, the mean time from one equinox to the next: 365.2422 days, the value the Seshatlas rectification code already uses. NASA NSSDC Earth fact sheet gives 365.242 days (three decimals read). Fact only.',
    },
    {
      id: 'julian',
      default: false,
      days: 365.25,
      names: {
        en: 'Julian year (365.25 days)',
        'zh-CN': '儒略年（365.25 日）',
        'zh-TW': '儒略年（365.25 日）',
      },
      source:
        'The Julian year of 365.25 days (arithmetic: 365 days plus a quarter). No source read says that a progression uses it; it is a row the person may choose. Fact only.',
    },
  ],
};
