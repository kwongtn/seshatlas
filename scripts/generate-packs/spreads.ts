import { flow, toYaml } from './yamlout';

// Built-in spreads, transcribed verbatim from SPEC 7.9 (ids, names, labels, meanings, x/y, rotation,
// aspect, versions). Two kinds of additions, both recorded in docs/adr/0005-builtin-packs.md:
//   - an explicit `w` on celtic-cross-10, because its verbatim coordinates put the four staff cards
//     closer together than one card height at the default width (they would overlap);
//   - the 8x4+4 Grand Tableau variant, which SPEC 7.9 describes in prose only.
// horseshoe-7 and cross-6 are plain built-in packs: the owner confirmed their position meanings (2026-11-05, ADR-0053).

type I18n = Record<string, string>;
const en = (text: string): I18n => ({ en: text });
const both = (enText: string, zh: string): I18n => ({ en: enText, 'zh-CN': zh });

interface Pos {
  key: string;
  order: number;
  label?: I18n;
  meaning?: I18n;
  x?: number;
  y?: number;
  w?: number;
  rotation?: number;
  group?: string;
  house?: number;
}

export interface Spread {
  schema: 'seshatlas/spread/v1';
  id: string;
  version: string;
  name: I18n;
  license: { spdx: string };
  systems?: string[];
  description?: I18n;
  instructions?: I18n;
  layout: {
    type: 'free' | 'grid' | 'none';
    aspect?: number;
    cols?: number;
    rows?: number;
    naming?: string;
  };
  allow_extra_cards: boolean;
  min_cards?: number;
  max_cards?: number;
  houses?: { source: 'card_numbers' };
  positions: Pos[];
}

const CC0 = { spdx: 'CC0-1.0' };
const SCHEMA = 'seshatlas/spread/v1' as const;

const singleCard: Spread = {
  schema: SCHEMA,
  id: 'single-card',
  version: '1.0.0',
  name: both('Single card', '单张'),
  license: CC0,
  systems: ['tarot', 'oracle', 'lenormand', 'runes', 'playing-cards'],
  layout: { type: 'free', aspect: 1.0 },
  allow_extra_cards: true,
  positions: [
    {
      key: 'card',
      order: 1,
      label: both('The card', '本张'),
      meaning: en('Focus for the day or the question.'),
      x: 0.5,
      y: 0.5,
      w: 0.3,
    },
  ],
};

const threeCard: Spread = {
  schema: SCHEMA,
  id: 'three-card',
  version: '1.0.0',
  name: both('Three cards', '三张'),
  license: CC0,
  systems: ['tarot', 'oracle', 'lenormand', 'runes', 'playing-cards'],
  description: en(
    'Default labels are Past / Present / Future; alternatives: Situation / Action / Outcome, Mind / Body / Spirit.',
  ),
  layout: { type: 'free', aspect: 2.2 },
  allow_extra_cards: true,
  positions: [
    {
      key: 'p1',
      order: 1,
      label: both('Past', '过去'),
      meaning: en('What leads here.'),
      x: 0.2,
      y: 0.5,
    },
    {
      key: 'p2',
      order: 2,
      label: both('Present', '现在'),
      meaning: en('The situation now.'),
      x: 0.5,
      y: 0.5,
    },
    {
      key: 'p3',
      order: 3,
      label: both('Future', '未来'),
      meaning: en('Where this is heading if unchanged.'),
      x: 0.8,
      y: 0.5,
    },
  ],
};

const horseshoe7: Spread = {
  schema: SCHEMA,
  id: 'horseshoe-7',
  version: '1.0.0',
  name: both('Horseshoe (7)', '马蹄形（7张）'),
  license: CC0,
  systems: ['tarot', 'oracle'],
  layout: { type: 'free', aspect: 1.7 },
  allow_extra_cards: true,
  positions: [
    {
      key: 'past',
      order: 1,
      label: both('Past', '过去'),
      meaning: en('Influences from the past that shape the question.'),
      x: 0.08,
      y: 0.66,
    },
    {
      key: 'present',
      order: 2,
      label: both('Present', '现在'),
      meaning: en('The situation as it stands.'),
      x: 0.22,
      y: 0.42,
    },
    {
      key: 'hidden',
      order: 3,
      label: both('Hidden influences', '隐藏影响'),
      meaning: en('What is not yet visible or acknowledged.'),
      x: 0.36,
      y: 0.26,
    },
    {
      key: 'obstacle',
      order: 4,
      label: both('Obstacles', '阻碍'),
      meaning: en('What stands in the way.'),
      x: 0.5,
      y: 0.2,
    },
    {
      key: 'environment',
      order: 5,
      label: both('Environment', '外在环境'),
      meaning: en('Attitudes of others and external circumstances.'),
      x: 0.64,
      y: 0.26,
    },
    {
      key: 'advice',
      order: 6,
      label: both('Advice', '建议'),
      meaning: en('The course of action suggested.'),
      x: 0.78,
      y: 0.42,
    },
    {
      key: 'outcome',
      order: 7,
      label: both('Outcome', '结果'),
      meaning: en('Where things are heading on the current path.'),
      x: 0.92,
      y: 0.66,
    },
  ],
};

const cross6: Spread = {
  schema: SCHEMA,
  id: 'cross-6',
  version: '0.1.0',
  name: both('Cross (6)', '十字（6张）'),
  license: CC0,
  systems: ['tarot', 'oracle'],
  layout: { type: 'free', aspect: 1.1 },
  allow_extra_cards: true,
  positions: [
    {
      key: 'centre',
      order: 1,
      label: both('Heart of the matter', '核心'),
      meaning: en('The core of the situation.'),
      x: 0.42,
      y: 0.5,
    },
    {
      key: 'crossing',
      order: 2,
      label: both('Crossing', '阻力'),
      meaning: en('What crosses or complicates it.'),
      x: 0.42,
      y: 0.5,
      rotation: 90,
    },
    {
      key: 'above',
      order: 3,
      label: both('Above', '上'),
      meaning: en('What you are conscious of; the aim.'),
      x: 0.42,
      y: 0.16,
    },
    {
      key: 'below',
      order: 4,
      label: both('Below', '下'),
      meaning: en('The root; what is beneath awareness.'),
      x: 0.42,
      y: 0.84,
    },
    {
      key: 'left',
      order: 5,
      label: both('Receding', '过去'),
      meaning: en('What is passing out of the situation.'),
      x: 0.14,
      y: 0.5,
    },
    {
      key: 'right',
      order: 6,
      label: both('Approaching', '将至'),
      meaning: en('What is coming into the situation.'),
      x: 0.7,
      y: 0.5,
    },
  ],
};

// Staff cards (self, external, hopes, outcome) are 0.24 apart vertically; at the default width a card
// is 0.12 * 1.4 * 1.734 = 0.291 of the layout high, so they would overlap and the outcome card would
// leave the layout. 0.095 keeps every card inside and gives the staff a visible gap.
const CELTIC_W = 0.095;
const celtic10: Spread = {
  schema: SCHEMA,
  id: 'celtic-cross-10',
  version: '1.0.0',
  name: both('Celtic Cross (10)', '凯尔特十字（10张）'),
  license: CC0,
  systems: ['tarot'],
  layout: { type: 'free', aspect: 1.4 },
  allow_extra_cards: true,
  positions: [
    {
      key: 'present',
      order: 1,
      label: en('Present'),
      meaning: en('The heart of the matter.'),
      x: 0.35,
      y: 0.5,
    },
    {
      key: 'challenge',
      order: 2,
      label: en('Challenge'),
      meaning: en('What crosses the querent.'),
      x: 0.35,
      y: 0.5,
      rotation: 90,
    },
    {
      key: 'below',
      order: 3,
      label: en('Foundation'),
      meaning: en('Root of the matter; the unconscious.'),
      x: 0.35,
      y: 0.82,
    },
    {
      key: 'past',
      order: 4,
      label: en('Recent past'),
      meaning: en('What is passing away.'),
      x: 0.12,
      y: 0.5,
    },
    {
      key: 'above',
      order: 5,
      label: en('Conscious / goal'),
      meaning: en('What the querent aims at or is aware of.'),
      x: 0.35,
      y: 0.18,
    },
    {
      key: 'future',
      order: 6,
      label: en('Near future'),
      meaning: en('What is approaching.'),
      x: 0.58,
      y: 0.5,
    },
    {
      key: 'self',
      order: 7,
      label: en('Self / attitude'),
      meaning: en('How the querent stands in this.'),
      x: 0.85,
      y: 0.86,
    },
    {
      key: 'external',
      order: 8,
      label: en('External influences'),
      meaning: en('People and environment.'),
      x: 0.85,
      y: 0.62,
    },
    {
      key: 'hopes',
      order: 9,
      label: en('Hopes and fears'),
      meaning: en('What the querent hopes for or fears.'),
      x: 0.85,
      y: 0.38,
    },
    {
      key: 'outcome',
      order: 10,
      label: en('Outcome'),
      meaning: en('Likely result on the current path.'),
      x: 0.85,
      y: 0.14,
    },
  ].map((p) => ({ ...p, w: CELTIC_W })),
};

const lenormandBox9: Spread = {
  schema: SCHEMA,
  id: 'lenormand-box-9',
  version: '1.0.0',
  name: both('Lenormand 3x3 box', '雷诺曼九宫格'),
  license: CC0,
  systems: ['lenormand'],
  instructions: en(
    'Centre card is the theme. Read rows (past→future), columns (mind→action), diagonals, and mirrored pairs around the centre.',
  ),
  layout: { type: 'grid', cols: 3, rows: 3, naming: 'r{row}c{col}' },
  allow_extra_cards: false,
  positions: [
    {
      key: 'r2c2',
      order: 5,
      label: en('Focus'),
      meaning: en('The theme of the reading.'),
      group: 'centre',
    },
  ],
};

const grandTableau9x4: Spread = {
  schema: SCHEMA,
  id: 'grand-tableau-9x4',
  version: '1.0.0',
  name: both('Grand Tableau (9x4)', '大牌阵（9×4）'),
  license: CC0,
  systems: ['lenormand'],
  instructions: en(
    'All 36 cards laid in four rows of nine. House n is position n. Locate the significator (Man or Woman); read what surrounds it, what it faces, knighting and mirroring.',
  ),
  layout: { type: 'grid', cols: 9, rows: 4, naming: 'r{row}c{col}' },
  allow_extra_cards: false,
  houses: { source: 'card_numbers' },
  positions: [],
};

// SPEC 7.9: "four rows of eight plus a bottom row of four ... an explicit positions list for the last
// row (r5c3..r5c6, houses 33-36)". The grid is 4 x 8 (32 generated positions); the four explicit
// positions lie beyond it, in a fifth row, centred under the eight columns.
const grandTableau8x4plus4: Spread = {
  schema: SCHEMA,
  id: 'grand-tableau-8x4-4',
  version: '1.0.0',
  name: both('Grand Tableau (8x4 + 4)', '大牌阵（8×4＋4）'),
  license: CC0,
  systems: ['lenormand'],
  instructions: en(
    'All 36 cards laid in four rows of eight and a bottom row of four, centred. House n is position n. Locate the significator (Man or Woman); read what surrounds it, what it faces, knighting and mirroring.',
  ),
  layout: { type: 'grid', cols: 8, rows: 4, naming: 'r{row}c{col}' },
  allow_extra_cards: false,
  houses: { source: 'card_numbers' },
  positions: [3, 4, 5, 6].map((col, i) => ({
    key: `r5c${col}`,
    order: 33 + i,
    house: 33 + i,
  })),
};

const lenormandLine: Spread = {
  schema: SCHEMA,
  id: 'lenormand-line',
  version: '1.0.0',
  name: both('Line of cards', '一列'),
  license: CC0,
  systems: ['lenormand', 'oracle', 'tarot'],
  layout: { type: 'free', aspect: 4.0 },
  min_cards: 3,
  max_cards: 9,
  allow_extra_cards: false,
  positions: [],
};

const ichingCast: Spread = {
  schema: SCHEMA,
  id: 'iching-cast',
  version: '1.0.0',
  name: both('I Ching cast', '起卦'),
  license: CC0,
  systems: ['iching'],
  layout: { type: 'none' },
  allow_extra_cards: false,
  positions: [],
};

export const SPREADS: readonly Spread[] = [
  singleCard,
  threeCard,
  horseshoe7,
  cross6,
  celtic10,
  lenormandBox9,
  grandTableau9x4,
  grandTableau8x4plus4,
  lenormandLine,
  ichingCast,
];

/** Spread manifest as YAML: the SPEC's compact flow style for names, layout and positions. */
export function spreadYaml(spread: Spread): string {
  const doc: Record<string, unknown> = {
    schema: spread.schema,
    id: spread.id,
    version: spread.version,
    name: flow(spread.name),
    license: flow(spread.license),
    systems: spread.systems ? flow(spread.systems) : undefined,
    description: spread.description ? flow(spread.description) : undefined,
    instructions: spread.instructions ? flow(spread.instructions) : undefined,
    layout: flow(spread.layout),
    allow_extra_cards: spread.allow_extra_cards,
    min_cards: spread.min_cards,
    max_cards: spread.max_cards,
    houses: spread.houses ? flow(spread.houses) : undefined,
    positions: spread.positions.map((p) => flow(compactPosition(p))),
  };
  const header = [
    `Built-in spread ${spread.id}. Generated by scripts/generate-packs; edit the generator, not this file.`,
  ];
  return toYaml(doc, header);
}

function compactPosition(p: Pos): Record<string, unknown> {
  return {
    key: p.key,
    order: p.order,
    label: p.label ? flow(p.label) : undefined,
    meaning: p.meaning ? flow(p.meaning) : undefined,
    x: p.x,
    y: p.y,
    w: p.w,
    rotation: p.rotation,
    group: p.group,
    house: p.house,
  };
}
