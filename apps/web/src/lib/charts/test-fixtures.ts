// Test data for the chart screens (tests only): real payloads from the core providers (so the tables are
// checked against what the server sends) wrapped like `GET /api/entities/:id/charts`.

import {
  baziProvider,
  type ChartState,
  type EntityCharts,
  type EphemerisBackend,
  type FengShuiPayload,
  fengShuiProvider,
  type GematriaPayload,
  gematriaProvider,
  getEphemerisBackend,
  type HdBody,
  type HdCell,
  type HumanDesignPayload,
  humanDesignProvider,
  type KpPayload,
  kpProvider,
  type NumerologyPayload,
  numerologyProvider,
  type ProviderInput,
  type StarResult,
  setEphemerisBackend,
  type VedicDashaLord,
  type VedicPayload,
  type VedicPeriod,
  vedicDashaTree,
  vedicFirstPass,
  vedicProvider,
  vedicRunningChain,
  type WesternPayload,
  westernAstrologyProvider,
  ziweiProvider,
} from '@seshatlas/core';
import { KP_TABLE_FIXTURE } from './kp-table-fixture.js';

export const ASOF = '2026-11-05';
const input: ProviderInput = {
  occurred_at: `${ASOF}T12:00:00+08:00`,
  tz: 'Asia/Kuala_Lumpur',
  birth: {
    datetime: '1990-03-15T08:30:00+08:00',
    tz: 'Asia/Shanghai',
    time_known: 'exact',
    calendar: 'solar',
  },
  gender: 'female',
};
const LOCALES = ['zh-CN', 'zh-TW', 'en'] as const;

type Language = 'zh-CN' | 'zh-TW' | 'en';
const cache = new Map<string, Promise<EntityCharts['charts']>>();

/** The three charts of a person born 1990-03-15 08:30 (Asia/Shanghai), read on `ASOF`. */
export function chartsFixture(language: Language = 'zh-CN'): Promise<EntityCharts['charts']> {
  let hit = cache.get(language);
  if (!hit) {
    const wrap = <P extends object>(
      p: {
        id: string;
        version: string;
        render(payload: P, locale: string): string;
      },
      payload: P,
    ) => ({
      ...ok(p.id as ChartState['provider_id']),
      provider_version: p.version,
      input_hash: 'hash',
      payload: JSON.parse(JSON.stringify(payload)),
      rendered_text: Object.fromEntries(LOCALES.map((l) => [l, p.render(payload, l)])),
    });
    hit = Promise.all([
      ziweiProvider.compute(input, { language }),
      baziProvider.compute(input, {}),
      westernAstrologyProvider.compute(input, {}),
    ]).then(([z, b, w]) => [
      wrap(ziweiProvider, z),
      wrap(baziProvider, b),
      wrap(westernAstrologyProvider, w),
    ]);
    cache.set(language, hit);
  }
  return hit;
}

export const ok = (id: ChartState['provider_id'], over: Partial<ChartState> = {}): ChartState => ({
  provider_id: id,
  status: 'ok',
  code: null,
  reason: null,
  message: null,
  approximate_time: false,
  ...over,
});

export const blocked = (
  id: ChartState['provider_id'],
  reason: NonNullable<ChartState['reason']>,
): ChartState => ({
  provider_id: id,
  status: 'not_computable',
  code: reason.toUpperCase(),
  reason,
  message: 'fixed English sentence',
  approximate_time: false,
});

export const allOk = (): ChartState[] => [ok('ziwei'), ok('bazi'), ok('western-astrology')];

/** Uneven cusps (Ascendant 100, Midheaven 10) so the houses are not simply 30 degrees each. */
export const CUSPS = [100, 128, 158, 190, 222, 252, 280, 308, 338, 10, 40, 70];

/**
 * The western chart of a person born in Kuala Lumpur-ish coordinates, with houses, the true node, Chiron and
 * Ceres asked for. The default astronomy-engine backend has no houses, so a stand-in supplies them (and says
 * Ceres needs data files); it is registered only while the payload is computed.
 */
export async function westernWithHouses(
  opts: Parameters<typeof westernAstrologyProvider.compute>[1] = {},
): Promise<WesternPayload> {
  const real = getEphemerisBackend();
  const standIn: EphemerisBackend = {
    ...real,
    id: 'stand-in',
    data: 'test',
    body(q) {
      if (q.body === 'true_node') return { ok: true, lon: 300, lat: 0, speed: -0.05, mode: 'test' };
      if (q.body === 'chiron') return { ok: true, lon: 25, lat: 0, speed: 0.01, mode: 'test' };
      if (q.body === 'ceres') return { ok: false, reason: 'needs_data_files' };
      return real.body({ ...q, ayanamsa: null }); // tropical numbers under a sidereal label: only the labels are tested
    },
    ayanamsa: () => 24,
    // Fixed stars (MM.4b), only asked for while the block is on: stand-in positions placed beside natal bodies, so each case of the
    // block exists (a body ahead of a star and one behind it, two magnitude classes, a star that cannot be placed, one far from all).
    star(q) {
      const beside = (body: 'sun' | 'moon' | 'mars' | 'venus', offset: number): StarResult => {
        const r = real.body({ body, jd: q.jd, ayanamsa: null });
        return r.ok
          ? { ok: true, lon: (r.lon + offset + 360) % 360, lat: -5.47, mag: 0.86, mode: 'test' }
          : r;
      };
      if (q.star.startsWith('Aldebaran')) return beside('sun', -1.25); // the Sun is 1.25 ahead of the star
      if (q.star.startsWith('Regulus')) return beside('moon', 0.4); // the Moon is 0.40 behind the star
      if (q.star.startsWith('Algol')) return beside('mars', 5); // a class 2 star: 5.00 is inside its orb (5.5)
      if (q.star.startsWith('Alcyone')) return beside('venus', -3); // a class 3 star: 3.00 is inside its orb (3.67)
      if (q.star.startsWith('Antares')) return { ok: false, reason: 'unsupported' };
      return { ok: true, lon: 200, lat: 0, mag: 1.2, mode: 'test' };
    },
    houses: () => ({
      ok: true,
      used: 'placidus',
      cusps: CUSPS,
      asc: 100,
      mc: 10,
      vertex: 50,
      mode: 'test',
    }),
  };
  setEphemerisBackend(standIn);
  try {
    const p = await westernAstrologyProvider.compute(
      {
        ...input,
        birth: {
          datetime: '1990-03-15T08:30:00+08:00',
          tz: 'Asia/Shanghai',
          time_known: 'exact',
          location: { lat: 3.139, lon: 101.6869 },
          calendar: 'solar',
        },
      },
      { extra_bodies: ['chiron', 'ceres'], ...opts },
    );
    return JSON.parse(JSON.stringify(p));
  } finally {
    setEphemerisBackend(null);
  }
}

/** `[body, gate, line, colour, tone, base]` as a cell. */
const hdCells = (
  rows: readonly (readonly [HdBody, number, number, number, number, number])[],
): HdCell[] =>
  rows.map(([body, gate, line, colour, tone, base]) => ({ body, gate, line, colour, tone, base }));

/**
 * The Human Design payload of the Brussels 1992 vector as core's provider writes it: `computed, not a published value` (the cells
 * were computed from the longitudes of the Swiss backend of core's tests; the library is the scripted one). The Moon's base cell is
 * a different number in each table, and every activation is a different string, so a missing cell cannot hide.
 */
export const humanDesignPayloadFixture = (): HumanDesignPayload => ({
  design_instant: '1992-09-11T15:51:17.044Z',
  birth: hdCells([
    ['sun', 26, 1, 1, 6, 5],
    ['earth', 45, 1, 1, 6, 5],
    ['moon', 20, 5, 4, 5, 4],
    ['north_node', 26, 5, 5, 5, 4],
    ['south_node', 45, 5, 5, 5, 4],
    ['mercury', 14, 3, 1, 2, 1],
    ['venus', 60, 5, 2, 1, 1],
    ['mars', 56, 1, 4, 4, 2],
    ['jupiter', 48, 2, 3, 6, 1],
    ['saturn', 13, 1, 6, 6, 2],
    ['uranus', 54, 2, 2, 6, 2],
    ['neptune', 54, 3, 4, 3, 1],
    ['pluto', 43, 6, 2, 4, 4],
  ]),
  design: hdCells([
    ['sun', 47, 3, 2, 5, 4],
    ['earth', 22, 3, 2, 5, 4],
    ['moon', 63, 4, 2, 1, 5],
    ['north_node', 11, 5, 4, 5, 1],
    ['south_node', 12, 5, 4, 5, 1],
    ['mercury', 64, 5, 6, 3, 3],
    ['venus', 48, 5, 2, 3, 5],
    ['mars', 15, 2, 4, 1, 1],
    ['jupiter', 6, 2, 2, 3, 3],
    ['saturn', 19, 6, 3, 6, 3],
    ['uranus', 38, 5, 6, 3, 3],
    ['neptune', 54, 2, 2, 2, 2],
    ['pluto', 43, 2, 6, 3, 3],
  ]),
  centres: ['centre-1', 'centre-2', 'centre-3', 'centre-7'],
  channels: ['11-56', '12-22', '47-64'],
  type_id: 'type-4',
  authority_id: 'authority-1',
  profile: '1/3',
  definition_id: 'definition-1',
  cross: { angle_id: 'angle-1', gates: [26, 45, 47, 22] },
  library: { name: 'scripted', version: '1' },
  options: { node: 'true', school: 'default' },
  pack: { pack: 'human-design-default@1.0.0', hash: '3f44101808b6a936', school: 'default' },
  approximate_time: false,
});

/** The chart entry the server sends for a Human Design payload: the payload as JSON and core's own copy in each language. */
export function humanDesignEntry(payload: HumanDesignPayload = humanDesignPayloadFixture()) {
  return {
    ...ok('human-design'),
    provider_version: '1',
    input_hash: 'hash',
    payload: JSON.parse(JSON.stringify(payload)),
    rendered_text: Object.fromEntries(
      LOCALES.map((l) => [l, humanDesignProvider.render(payload, l)]),
    ),
  };
}

const VIMSHOTTARI: VedicDashaLord[] = [
  ['ketu', 7],
  ['venus', 20],
  ['sun', 6],
  ['moon', 10],
  ['mars', 7],
  ['rahu', 18],
  ['jupiter', 16],
  ['saturn', 19],
  ['mercury', 17],
].map(([id, years]) => ({ id: id as string, years: years as number }));
const RASHI = [
  ['mesha', 'Mesha'],
  ['vrishabha', 'Vrishabha'],
  ['mithuna', 'Mithuna'],
  ['karka', 'Karka'],
  ['simha', 'Simha'],
  ['kanya', 'Kanya'],
  ['tula', 'Tula'],
  ['vrischika', 'Vrischika'],
  ['dhanu', 'Dhanu'],
  ['makara', 'Makara'],
  ['kumbha', 'Kumbha'],
  ['meena', 'Meena'],
] as const;

/**
 * The Vedic payload of the probe chart of docs/handoffs/mm-5a-status.md 7.4 as core's provider writes it: `computed, not a published
 * value` (the nine rows are the numbers of that table on core's Swiss backend; Lahiri, the true node, whole-sign houses; the Ayodhya
 * day and its times are the table's, put into UTC). The dasha tree is built here by core's own kernel from the Moon's 140.90938 degrees
 * and the 365.256364-day year, to level 3, with the chain running on `ASOF` to level 5: 819 rows, as the real payload holds.
 */
export const vedicPayloadFixture = (): VedicPayload => {
  const birth = Date.UTC(1990, 0, 15, 6, 30);
  const iso = (ms: number) =>
    `${new Date(Math.floor(ms / 1000) * 1000).toISOString().slice(0, 19)}Z`;
  const pass = vedicFirstPass(140.90938, VIMSHOTTARI, 0, birth, 365.256364 * 86_400_000);
  const tree = (ps: ReturnType<typeof vedicDashaTree>): VedicPeriod[] =>
    ps.map((p) => ({
      lord: p.lord,
      start: iso(p.start),
      end: iso(p.end),
      ...(p.sub && { sub: tree(p.sub) }),
    }));
  const asOf = Date.UTC(2026, 10, 5, 4, 0, 0);
  const chain = vedicRunningChain(VIMSHOTTARI, 120, pass.periods, asOf, 5) ?? [];
  const row = (
    body: VedicPayload['grahas'][number]['body'],
    longitude: number,
    rashi: string,
    degree: number,
    nakshatra: string,
    pada: number,
    nakshatra_lord: string,
    retrograde: boolean,
    house: number,
    dignity: string | null,
  ) => ({
    body,
    longitude,
    rashi,
    degree,
    nakshatra,
    pada,
    nakshatra_lord,
    retrograde,
    house,
    dignity,
  });
  return {
    grahas: [
      row('sun', 271.1235, 'makara', 1.1235, 'uttara-ashadha', 2, 'sun', false, 10, null),
      row('moon', 140.9094, 'simha', 20.9094, 'purva-phalguni', 3, 'venus', false, 5, null),
      row('mars', 236.0245, 'vrischika', 26.0245, 'jyeshtha', 3, 'mercury', false, 8, 'own'),
      row('mercury', 257.7921, 'dhanu', 17.7921, 'purva-ashadha', 2, 'venus', true, 9, null),
      row('jupiter', 69.6715, 'mithuna', 9.6715, 'ardra', 1, 'rahu', true, 3, null),
      row('venus', 277.1001, 'makara', 7.1001, 'uttara-ashadha', 4, 'sun', true, 10, null),
      row('saturn', 263.566, 'dhanu', 23.566, 'purva-ashadha', 4, 'venus', false, 9, null),
      row('rahu', 292.8512, 'makara', 22.8512, 'shravana', 4, 'moon', false, 10, null),
      row('ketu', 112.8512, 'karka', 22.8512, 'ashlesha', 2, 'mercury', false, 4, null),
    ],
    lagna: {
      status: 'ok',
      longitude: 9.0232,
      rashi: 'mesha',
      degree: 9.0232,
      nakshatra: 'ashvini',
      pada: 3,
      nakshatra_lord: 'ketu',
    },
    houses: { status: 'ok', system: 'whole-sign', cusps: RASHI.map((_, i) => i * 30) },
    dasha: {
      system: 'vimshottari',
      year_length: { id: 'sidereal', days: 365.256364 },
      birth_lord: 'venus',
      balance: { years: 8.635929, days: 3154.3 },
      levels: 5,
      periods: tree(vedicDashaTree(VIMSHOTTARI, 120, pass.periods, 3)),
      running: {
        as_of: iso(asOf),
        chain: chain.map((c) => ({
          level: c.level,
          lord: c.lord,
          start: iso(c.start),
          end: iso(c.end),
        })),
      },
    },
    panchang: {
      tithi: { index: 20, paksha: 'krishna', name: 'panchami' },
      nakshatra: { name: 'purva-phalguni', pada: 3 },
      yoga: { index: 4, name: 'saubhagya' },
      karana: { index: 39, name: 'kaulava' },
      vara: { status: 'ok', day: 'monday', basis: 'sunrise' },
      day: {
        status: 'ok',
        sunrise: '1990-01-15T01:21:31Z',
        sunset: '1990-01-15T11:59:40Z',
        next_sunrise: '1990-01-16T01:21:26Z',
        hora: {
          index: 6,
          lord: 'venus',
          start: '1990-01-15T05:47:25Z',
          end: '1990-01-15T06:40:36Z',
        },
        choghadiya: {
          period: 'day',
          slot: 4,
          name: 'rog',
          start: '1990-01-15T05:20:49Z',
          end: '1990-01-15T06:40:35Z',
        },
        parts: [
          { id: 'rahu-kaal', start: '1990-01-15T02:41:17Z', end: '1990-01-15T04:01:03Z' },
          { id: 'gulika', start: '1990-01-15T08:00:22Z', end: '1990-01-15T09:20:08Z' },
          { id: 'yamaganda', start: '1990-01-15T05:20:49Z', end: '1990-01-15T06:40:36Z' },
        ],
      },
    },
    library: { 'astronomy-engine': '2.1.19', swiss: '2.10.3' },
    options: {
      ayanamsa: 'lahiri',
      ayanamsa_degrees: 23.721454,
      node: 'true',
      house_system: 'whole-sign',
      dasha_system: 'vimshottari',
      dasha_levels: 5,
      year_length: 'sidereal',
      day_begins: 'sunrise',
    },
    pack: { pack: 'vedic-default@1.0.0', hash: '9e1c0b7a5d3f2468', school: 'default' },
    approximate_time: false,
    labels: {
      rashi: Object.fromEntries(RASHI),
      nakshatra: {
        ashvini: 'Ashvini',
        ardra: 'Ardra',
        ashlesha: 'Ashlesha',
        'purva-phalguni': 'Purva Phalguni',
        jyeshtha: 'Jyeshtha',
        'purva-ashadha': 'Purva Ashadha',
        'uttara-ashadha': 'Uttara Ashadha',
        shravana: 'Shravana',
      },
      lord: Object.fromEntries(
        VIMSHOTTARI.map((l) => [l.id, l.id.charAt(0).toUpperCase() + l.id.slice(1)]),
      ),
      tithi: { panchami: 'Panchami' },
      yoga: { saubhagya: 'Saubhagya' },
      karana: { kaulava: 'Kaulava' },
      vara: { monday: 'Soma' },
      part: { 'rahu-kaal': 'Rahu Kaal', gulika: 'Gulika', yamaganda: 'Yamaganda' },
      choghadiya: { rog: 'Rog' },
    },
  };
};

/** The chart entry the server sends for a Vedic payload: the payload as JSON and core's own copy in each language. */
export function vedicEntry(payload: VedicPayload = vedicPayloadFixture()) {
  return {
    ...ok('vedic'),
    provider_version: '1',
    input_hash: 'hash',
    payload: JSON.parse(JSON.stringify(payload)),
    rendered_text: Object.fromEntries(LOCALES.map((l) => [l, vedicProvider.render(payload, l)])),
  };
}

/**
 * The Feng Shui payload of a person born 1990-03-15 08:30 (Asia/Shanghai), a woman, who also holds a property facing 165 degrees with the
 * period 9 typed, read for the target 2026-06-15, as core's provider writes it with the built-in pack: `computed, not a published value`
 * (the plates of the 165-degree period-9 chart are the ones of docs/handoffs/mm-7-status.md 7.7, computed by our own arithmetic).
 */
export const fengShuiPayloadFixture = (): FengShuiPayload => ({
  kua: {
    status: 'ok',
    year: 1990,
    year_boundary: 'lichun',
    raw: 5,
    number: 8,
    converted: true,
    trigram: 'gen',
    group: 'west',
    mansions: [
      {
        id: 'wu-gui',
        direction: 'N',
      },
      {
        id: 'fu-wei',
        direction: 'NE',
      },
      {
        id: 'liu-sha',
        direction: 'E',
      },
      {
        id: 'jue-ming',
        direction: 'SE',
      },
      {
        id: 'huo-hai',
        direction: 'S',
      },
      {
        id: 'sheng-qi',
        direction: 'SW',
      },
      {
        id: 'yan-nian',
        direction: 'W',
      },
      {
        id: 'tian-yi',
        direction: 'NW',
      },
    ],
  },
  flying_stars: {
    status: 'ok',
    facing: {
      degrees: 165,
      mountain: 'bing',
      palace: 's',
      reading: 'compass',
    },
    sitting: {
      mountain: 'ren',
      palace: 'n',
    },
    period: {
      number: 9,
      source: 'typed',
    },
    mountain_plate: {
      centre: 5,
      direction: 'forward',
    },
    water_plate: {
      centre: 4,
      direction: 'reverse',
    },
    palaces: [
      {
        palace: 'se',
        base: 8,
        mountain: 4,
        water: 5,
      },
      {
        palace: 's',
        base: 4,
        mountain: 9,
        water: 9,
      },
      {
        palace: 'sw',
        base: 6,
        mountain: 2,
        water: 7,
      },
      {
        palace: 'e',
        base: 7,
        mountain: 3,
        water: 6,
      },
      {
        palace: 'c',
        base: 9,
        mountain: 5,
        water: 4,
      },
      {
        palace: 'w',
        base: 2,
        mountain: 7,
        water: 2,
      },
      {
        palace: 'ne',
        base: 3,
        mountain: 8,
        water: 1,
      },
      {
        palace: 'n',
        base: 5,
        mountain: 1,
        water: 8,
      },
      {
        palace: 'nw',
        base: 1,
        mountain: 6,
        water: 3,
      },
    ],
  },
  annual: {
    status: 'ok',
    target: '2026-06-15',
    year: 2026,
    centre_star: 1,
    palaces: [
      {
        palace: 'se',
        star: 9,
      },
      {
        palace: 's',
        star: 5,
      },
      {
        palace: 'sw',
        star: 7,
      },
      {
        palace: 'e',
        star: 8,
      },
      {
        palace: 'c',
        star: 1,
      },
      {
        palace: 'w',
        star: 3,
      },
      {
        palace: 'ne',
        star: 4,
      },
      {
        palace: 'n',
        star: 6,
      },
      {
        palace: 'nw',
        star: 2,
      },
    ],
    star_5_palace: 's',
    tai_sui: {
      branch: 'wu',
      mountain: 'wu',
      palace: 's',
    },
    three_killings: [
      {
        id: 'jie-sha',
        branch: 'hai',
        mountain: 'hai',
        palace: 'nw',
      },
      {
        id: 'zai-sha',
        branch: 'zi',
        mountain: 'zi',
        palace: 'n',
      },
      {
        id: 'sui-sha',
        branch: 'chou',
        mountain: 'chou',
        palace: 'ne',
      },
    ],
    month: {
      index: 5,
      branch: 'wu',
      centre_star: 4,
      palaces: [
        {
          palace: 'se',
          star: 3,
        },
        {
          palace: 's',
          star: 8,
        },
        {
          palace: 'sw',
          star: 1,
        },
        {
          palace: 'e',
          star: 2,
        },
        {
          palace: 'c',
          star: 4,
        },
        {
          palace: 'w',
          star: 6,
        },
        {
          palace: 'ne',
          star: 7,
        },
        {
          palace: 'n',
          star: 9,
        },
        {
          palace: 'nw',
          star: 5,
        },
      ],
    },
  },
  library: {
    'lunar-typescript': '1.8.6',
  },
  options: {
    year_boundary: 'lichun',
    target: '2026-06-15',
    school: 'default',
  },
  pack: {
    pack: 'feng-shui-default@1.0.0',
    hash: '4dcab30d27b4d384',
    school: 'default',
  },
  approximate_time: false,
  labels: {
    mansion: {
      'fu-wei': {
        en: 'Fu Wei',
        'zh-CN': '伏位',
        'zh-TW': '伏位',
      },
      'huo-hai': {
        en: 'Huo Hai',
        'zh-CN': '祸害',
        'zh-TW': '禍害',
      },
      'jue-ming': {
        en: 'Jue Ming',
        'zh-CN': '绝命',
        'zh-TW': '絕命',
      },
      'liu-sha': {
        en: 'Liu Sha',
        'zh-CN': '六煞',
        'zh-TW': '六煞',
      },
      'sheng-qi': {
        en: 'Sheng Qi',
        'zh-CN': '生气',
        'zh-TW': '生氣',
      },
      'tian-yi': {
        en: 'Tian Yi',
        'zh-CN': '天医',
        'zh-TW': '天醫',
      },
      'wu-gui': {
        en: 'Wu Gui',
        'zh-CN': '五鬼',
        'zh-TW': '五鬼',
      },
      'yan-nian': {
        en: 'Yan Nian',
        'zh-CN': '延年',
        'zh-TW': '延年',
      },
    },
    trigram: {
      gen: {
        en: 'Gen',
        'zh-CN': '艮',
        'zh-TW': '艮',
      },
    },
    group: {
      west: {
        en: 'West group',
        'zh-CN': '西四命',
        'zh-TW': '西四命',
      },
    },
    mountain: {
      zi: {
        en: 'Zi',
        'zh-CN': '子',
        'zh-TW': '子',
      },
      chou: {
        en: 'Chou',
        'zh-CN': '丑',
        'zh-TW': '丑',
      },
      bing: {
        en: 'Bing',
        'zh-CN': '丙',
        'zh-TW': '丙',
      },
      wu: {
        en: 'Wu',
        'zh-CN': '午',
        'zh-TW': '午',
      },
      hai: {
        en: 'Hai',
        'zh-CN': '亥',
        'zh-TW': '亥',
      },
      ren: {
        en: 'Ren',
        'zh-CN': '壬',
        'zh-TW': '壬',
      },
    },
    branch: {
      zi: {
        en: 'Zi',
        'zh-CN': '子',
        'zh-TW': '子',
      },
      chou: {
        en: 'Chou',
        'zh-CN': '丑',
        'zh-TW': '丑',
      },
      wu: {
        en: 'Wu',
        'zh-CN': '午',
        'zh-TW': '午',
      },
      hai: {
        en: 'Hai',
        'zh-CN': '亥',
        'zh-TW': '亥',
      },
    },
    killing: {
      'jie-sha': {
        en: 'Jie Sha',
        'zh-CN': '劫煞',
        'zh-TW': '劫煞',
      },
      'zai-sha': {
        en: 'Zai Sha',
        'zh-CN': '灾煞',
        'zh-TW': '災煞',
      },
      'sui-sha': {
        en: 'Sui Sha',
        'zh-CN': '岁煞',
        'zh-TW': '歲煞',
      },
    },
    star: {
      '1': {
        en: '1 White',
        'zh-CN': '一白',
        'zh-TW': '一白',
      },
      '4': {
        en: '4 Green',
        'zh-CN': '四绿',
        'zh-TW': '四綠',
      },
      '5': {
        en: '5 Yellow',
        'zh-CN': '五黄',
        'zh-TW': '五黃',
      },
    },
    palace: {
      n: 'N',
      sw: 'SW',
      e: 'E',
      se: 'SE',
      c: 'centre',
      nw: 'NW',
      w: 'W',
      ne: 'NE',
      s: 'S',
    },
  },
});

/**
 * The payload of a property facing 165 degrees with no typed period, begun on 2005-06-15 (period 8 from the date, no time of day) and no
 * gender: the Kua block unavailable (`gender_missing`) and the annual block unavailable (`target_required`); `computed, not a published
 * value` (status 7.7).
 */
export const fengShuiPropertyPayloadFixture = (): FengShuiPayload => ({
  kua: {
    status: 'unavailable',
    reason: 'gender_missing',
  },
  flying_stars: {
    status: 'ok',
    facing: {
      degrees: 165,
      mountain: 'bing',
      palace: 's',
      reading: 'compass',
    },
    sitting: {
      mountain: 'ren',
      palace: 'n',
    },
    period: {
      number: 8,
      source: 'date',
    },
    mountain_plate: {
      centre: 4,
      direction: 'reverse',
    },
    water_plate: {
      centre: 3,
      direction: 'forward',
    },
    palaces: [
      {
        palace: 'se',
        base: 7,
        mountain: 5,
        water: 2,
      },
      {
        palace: 's',
        base: 3,
        mountain: 9,
        water: 7,
      },
      {
        palace: 'sw',
        base: 5,
        mountain: 7,
        water: 9,
      },
      {
        palace: 'e',
        base: 6,
        mountain: 6,
        water: 1,
      },
      {
        palace: 'c',
        base: 8,
        mountain: 4,
        water: 3,
      },
      {
        palace: 'w',
        base: 1,
        mountain: 2,
        water: 5,
      },
      {
        palace: 'ne',
        base: 2,
        mountain: 1,
        water: 6,
      },
      {
        palace: 'n',
        base: 4,
        mountain: 8,
        water: 8,
      },
      {
        palace: 'nw',
        base: 9,
        mountain: 3,
        water: 4,
      },
    ],
  },
  annual: {
    status: 'unavailable',
    reason: 'target_required',
  },
  library: {
    'lunar-typescript': '1.8.6',
  },
  options: {
    year_boundary: 'lichun',
    target: null,
    school: 'default',
  },
  pack: {
    pack: 'feng-shui-default@1.0.0',
    hash: '4dcab30d27b4d384',
    school: 'default',
  },
  approximate_time: false,
  labels: {
    mansion: {},
    trigram: {},
    group: {},
    mountain: {
      bing: {
        en: 'Bing',
        'zh-CN': '丙',
        'zh-TW': '丙',
      },
      ren: {
        en: 'Ren',
        'zh-CN': '壬',
        'zh-TW': '壬',
      },
    },
    branch: {},
    killing: {},
    star: {
      '3': {
        en: '3 Jade',
        'zh-CN': '三碧',
        'zh-TW': '三碧',
      },
      '4': {
        en: '4 Green',
        'zh-CN': '四绿',
        'zh-TW': '四綠',
      },
    },
    palace: {
      n: 'N',
      sw: 'SW',
      e: 'E',
      se: 'SE',
      c: 'centre',
      nw: 'NW',
      w: 'W',
      ne: 'NE',
      s: 'S',
    },
  },
});

/** The chart entry the server sends for a Feng Shui payload: the payload as JSON and core's own copy in each language. */
export function fengShuiEntry(payload: FengShuiPayload = fengShuiPayloadFixture()) {
  return {
    ...ok('feng-shui'),
    provider_version: '1',
    input_hash: 'hash',
    payload: JSON.parse(JSON.stringify(payload)),
    rendered_text: Object.fromEntries(LOCALES.map((l) => [l, fengShuiProvider.render(payload, l)])),
  };
}

// Numerology and gematria (MM.3c): payloads as core's providers write them with the built-in packs. Every number is `computed, not a
// published value` unless a test says otherwise; the hand-worked steps are in packages/core/src/providers/numerology.test.ts.

/** Born 1993-01-29 with the Latin spelling "Tobias Lindqvist" (Pythagorean, the school's defaults): all parts computed, no karmic debt. */
export const numerologyPayloadFixture = (): NumerologyPayload => ({
  life_path: { number: 7, compound: 34 },
  birthday: { number: 11, compound: 29 },
  expression: { number: 3, compound: 66 },
  soul_urge: { number: 7, compound: 34 },
  personality: { number: 5, compound: 32 },
  maturity: { number: 1, compound: 10 },
  karmic_debt: [],
  karmic_lessons: [7],
  pinnacles: [
    { number: 3, compound: 12, first_age: 0, last_age: 29 },
    { number: 33, compound: 33, first_age: 30, last_age: 38 },
    { number: 9, compound: 36, first_age: 39, last_age: 47 },
    { number: 5, compound: 23, first_age: 48, last_age: null },
  ],
  challenges: [1, 2, 1, 3],
  bridges: [
    { between: ['life_path', 'expression'], number: 4 },
    { between: ['soul_urge', 'personality'], number: 2 },
  ],
  library: {},
  options: {
    school: 'pythagorean',
    master_numbers: 'three',
    master_list: [11, 22, 33],
    y_rule: 'consonant',
    life_path_method: 'reduce-parts',
    debt_scope: 'compound',
    cycle_masters: 'none',
    cycle_master_list: [],
    bridges: 'lp-ex-su-pe',
  },
  pack: { pack: 'numerology-default@1.0.0', hash: 'd33a26f281b2bdcf', school: 'pythagorean' },
  labels: { school: { en: 'Pythagorean' } },
});

/** Born 1984-10-19 with the spelling "Ana Li": two karmic debt numbers, a challenge of 0, a master number as a soul urge. */
export const numerologyDebtPayloadFixture = (): NumerologyPayload => ({
  life_path: { number: 6, compound: 24 },
  birthday: { number: 1, compound: 19 },
  expression: { number: 1, compound: 19 },
  soul_urge: { number: 11, compound: 11 },
  personality: { number: 8, compound: 8 },
  maturity: { number: 7, compound: 7 },
  karmic_debt: [
    { from: 'birthday', number: 19 },
    { from: 'expression', number: 19 },
  ],
  karmic_lessons: [2, 4, 6, 7, 8],
  pinnacles: [
    { number: 2, compound: 2, first_age: 0, last_age: 30 },
    { number: 5, compound: 23, first_age: 31, last_age: 39 },
    { number: 7, compound: 7, first_age: 40, last_age: 48 },
    { number: 5, compound: 23, first_age: 49, last_age: null },
  ],
  challenges: [0, 3, 3, 3],
  bridges: [
    { between: ['life_path', 'expression'], number: 5 },
    { between: ['soul_urge', 'personality'], number: 6 },
  ],
  library: {},
  options: {
    school: 'pythagorean',
    master_numbers: 'three',
    master_list: [11, 22, 33],
    y_rule: 'consonant',
    life_path_method: 'reduce-parts',
    debt_scope: 'compound',
    cycle_masters: 'none',
    cycle_master_list: [],
    bridges: 'lp-ex-su-pe',
  },
  pack: { pack: 'numerology-default@1.0.0', hash: 'd33a26f281b2bdcf', school: 'pythagorean' },
  labels: { school: { en: 'Pythagorean' } },
});

/** A birth and no spelling: the name numbers, the debt, the lessons and the two bridges say why they are not computed. */
export const numerologyBirthOnlyPayloadFixture = (): NumerologyPayload => ({
  life_path: { number: 7, compound: 34 },
  birthday: { number: 11, compound: 29 },
  expression: { status: 'unavailable', reason: 'spelling_required' },
  soul_urge: { status: 'unavailable', reason: 'spelling_required' },
  personality: { status: 'unavailable', reason: 'spelling_required' },
  maturity: { status: 'unavailable', reason: 'spelling_required' },
  karmic_debt: { status: 'unavailable', reason: 'spelling_required' },
  karmic_lessons: { status: 'unavailable', reason: 'spelling_required' },
  pinnacles: [
    { number: 3, compound: 12, first_age: 0, last_age: 29 },
    { number: 33, compound: 33, first_age: 30, last_age: 38 },
    { number: 9, compound: 36, first_age: 39, last_age: 47 },
    { number: 5, compound: 23, first_age: 48, last_age: null },
  ],
  challenges: [1, 2, 1, 3],
  bridges: [
    { between: ['life_path', 'expression'], status: 'unavailable', reason: 'spelling_required' },
    { between: ['soul_urge', 'personality'], status: 'unavailable', reason: 'spelling_required' },
  ],
  library: {},
  options: {
    school: 'pythagorean',
    master_numbers: 'three',
    master_list: [11, 22, 33],
    y_rule: 'consonant',
    life_path_method: 'reduce-parts',
    debt_scope: 'compound',
    cycle_masters: 'none',
    cycle_master_list: [],
    bridges: 'lp-ex-su-pe',
  },
  pack: { pack: 'numerology-default@1.0.0', hash: 'd33a26f281b2bdcf', school: 'pythagorean' },
  labels: { school: { en: 'Pythagorean' } },
});

/** A spelling and no birth: the birth-date numbers, the debt, the pinnacles and the challenges say why they are not computed. */
export const numerologySpellingOnlyPayloadFixture = (): NumerologyPayload => ({
  life_path: { status: 'unavailable', reason: 'birth_required' },
  birthday: { status: 'unavailable', reason: 'birth_required' },
  expression: { number: 3, compound: 66 },
  soul_urge: { number: 7, compound: 34 },
  personality: { number: 5, compound: 32 },
  maturity: { status: 'unavailable', reason: 'birth_required' },
  karmic_debt: { status: 'unavailable', reason: 'birth_required' },
  karmic_lessons: [7],
  pinnacles: { status: 'unavailable', reason: 'birth_required' },
  challenges: { status: 'unavailable', reason: 'birth_required' },
  bridges: [
    { between: ['life_path', 'expression'], status: 'unavailable', reason: 'birth_required' },
    { between: ['soul_urge', 'personality'], number: 2 },
  ],
  library: {},
  options: {
    school: 'pythagorean',
    master_numbers: 'three',
    master_list: [11, 22, 33],
    y_rule: 'consonant',
    life_path_method: 'reduce-parts',
    debt_scope: 'compound',
    cycle_masters: 'none',
    cycle_master_list: [],
    bridges: 'lp-ex-su-pe',
  },
  pack: { pack: 'numerology-default@1.0.0', hash: 'd33a26f281b2bdcf', school: 'pythagorean' },
  labels: { school: { en: 'Pythagorean' } },
});

/** The first fixture's person in the Chaldean school (no master number, so the compounds show beside every number). */
export const numerologyChaldeanPayloadFixture = (): NumerologyPayload => ({
  life_path: { number: 7, compound: 7 },
  birthday: { number: 2, compound: 29 },
  expression: { number: 1, compound: 46 },
  soul_urge: { number: 2, compound: 11 },
  personality: { number: 8, compound: 35 },
  maturity: { number: 8, compound: 8 },
  karmic_debt: [],
  karmic_lessons: [8],
  pinnacles: [
    { number: 3, compound: 3, first_age: 0, last_age: 29 },
    { number: 6, compound: 6, first_age: 30, last_age: 38 },
    { number: 9, compound: 9, first_age: 39, last_age: 47 },
    { number: 5, compound: 5, first_age: 48, last_age: null },
  ],
  challenges: [1, 2, 1, 3],
  bridges: [
    { between: ['life_path', 'expression'], number: 6 },
    { between: ['soul_urge', 'personality'], number: 6 },
  ],
  library: {},
  options: {
    school: 'chaldean',
    master_numbers: 'none',
    master_list: [],
    y_rule: 'consonant',
    life_path_method: 'reduce-parts',
    debt_scope: 'compound',
    cycle_masters: 'none',
    cycle_master_list: [],
    bridges: 'lp-ex-su-pe',
  },
  pack: { pack: 'numerology-default@1.0.0', hash: 'd33a26f281b2bdcf', school: 'chaldean' },
  labels: { school: { en: 'Chaldean' } },
});

/** The Hebrew spelling שלום in the five ciphers of the built-in school (376, 936, 52, 16 and 112; computed, not a published value). */
export const gematriaPayloadFixture = (): GematriaPayload => ({
  values: { standard: 376, 'with-finals': 936, ordinal: 52, small: 16, atbash: 112 },
  library: {},
  options: { school: 'default' },
  pack: { pack: 'gematria-default@1.0.0', hash: 'db24c1ffe09bb8cc', school: 'default' },
  labels: {
    school: { en: 'Common' },
    ciphers: {
      standard: { en: 'Standard' },
      'with-finals': { en: 'With final letters' },
      ordinal: { en: 'Ordinal' },
      small: { en: 'Small' },
      atbash: { en: 'Atbash' },
    },
  },
});

export function numerologyEntry(payload: NumerologyPayload = numerologyPayloadFixture()) {
  return {
    ...ok('numerology'),
    provider_version: '1',
    input_hash: 'hash',
    payload: JSON.parse(JSON.stringify(payload)),
    rendered_text: Object.fromEntries(
      LOCALES.map((l) => [l, numerologyProvider.render(payload, l)]),
    ),
  };
}

export function gematriaEntry(payload: GematriaPayload = gematriaPayloadFixture()) {
  return {
    ...ok('gematria'),
    provider_version: '1',
    input_hash: 'hash',
    payload: JSON.parse(JSON.stringify(payload)),
    rendered_text: Object.fromEntries(LOCALES.map((l) => [l, gematriaProvider.render(payload, l)])),
  };
}

/** The twelve signs in the order of the zodiac, as the pack names them (the payload's `labels.rashi`). */
const KP_SIGNS =
  'Mesha Vrishabha Mithuna Karka Simha Kanya Tula Vrischika Dhanu Makara Kumbha Meena'.split(' ');
/** `[body or cusp, longitude, sign, degree, nakshatra, sign lord, star lord, sub lord, sub-sub lord]`: the probe chart of docs/handoffs/mm-5c-status.md 7.3. */
type KpRow = readonly [
  string | number,
  number,
  number,
  number,
  string,
  string,
  string,
  string,
  string,
];
const KP_PLANETS: readonly KpRow[] = [
  ['sun', 271.2203, 10, 1.2203, 'uttara-ashadha', 'saturn', 'sun', 'rahu', 'mars'],
  ['moon', 141.0062, 5, 21.0062, 'purva-phalguni', 'sun', 'venus', 'jupiter', 'venus'],
  ['mars', 236.1214, 8, 26.1214, 'jyeshtha', 'mars', 'mercury', 'jupiter', 'jupiter'],
  ['mercury', 257.889, 9, 17.889, 'purva-ashadha', 'jupiter', 'venus', 'mars', 'venus'],
  ['jupiter', 69.7684, 3, 9.7684, 'ardra', 'mercury', 'rahu', 'jupiter', 'venus'],
  ['venus', 277.1969, 10, 7.1969, 'uttara-ashadha', 'saturn', 'sun', 'ketu', 'sun'],
  ['saturn', 263.6629, 9, 23.6629, 'purva-ashadha', 'jupiter', 'venus', 'saturn', 'rahu'],
  ['rahu', 292.9481, 10, 22.9481, 'shravana', 'saturn', 'moon', 'sun', 'jupiter'],
  ['ketu', 112.9481, 4, 22.9481, 'ashlesha', 'moon', 'mercury', 'moon', 'mercury'],
];
const KP_CUSPS: readonly KpRow[] = [
  [1, 9.12, 1, 9.12, 'ashvini', 'mars', 'ketu', 'jupiter', 'rahu'],
  [2, 39.9458, 2, 9.9458, 'krittika', 'venus', 'sun', 'venus', 'ketu'],
  [3, 64.8771, 3, 4.8771, 'mrigashira', 'mercury', 'mars', 'venus', 'ketu'],
  [4, 88.7383, 3, 28.7383, 'punarvasu', 'mercury', 'jupiter', 'venus', 'ketu'],
  [5, 115.4947, 4, 25.4947, 'ashlesha', 'moon', 'mercury', 'rahu', 'venus'],
  [6, 148.9221, 5, 28.9221, 'uttara-phalguni', 'sun', 'sun', 'mars', 'mercury'],
  [7, 189.12, 7, 9.12, 'swati', 'venus', 'rahu', 'jupiter', 'saturn'],
  [8, 219.9458, 8, 9.9458, 'anuradha', 'mars', 'saturn', 'venus', 'mercury'],
  [9, 244.8771, 9, 4.8771, 'mula', 'jupiter', 'ketu', 'mars', 'rahu'],
  [10, 268.7383, 9, 28.7383, 'uttara-ashadha', 'jupiter', 'sun', 'mars', 'saturn'],
  [11, 295.4947, 10, 25.4947, 'dhanishta', 'saturn', 'mars', 'rahu', 'venus'],
  [12, 328.9221, 11, 28.9221, 'purva-bhadrapada', 'saturn', 'jupiter', 'sun', 'rahu'],
];
const kpPoint = ([
  ,
  longitude,
  sign,
  degree,
  nakshatra,
  signLord,
  starLord,
  subLord,
  subSubLord,
]: KpRow) => ({
  longitude,
  rashi: (KP_SIGNS[sign - 1] as string).toLowerCase(),
  degree,
  nakshatra,
  sign_lord: signLord,
  star_lord: starLord,
  sub_lord: subLord,
  sub_sub_lord: subSubLord,
});

/**
 * The KP payload of the probe chart of docs/handoffs/mm-5c-status.md 7.3 (1990-01-15 06:30 UT at a coordinate pair, the Krishnamurti
 * zodiac, the true node, Placidus) as core's provider writes it: `computed, not a published value`. `used` is Placidus and the cusps are ok.
 */
export const kpPayloadFixture = (): KpPayload => {
  const lords = new Set([...KP_PLANETS, ...KP_CUSPS].flatMap((r) => [r[5], r[6], r[7], r[8]]));
  const naks = new Set([...KP_PLANETS, ...KP_CUSPS].map((r) => r[4]));
  const title = (id: string) =>
    id
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  return {
    planets: KP_PLANETS.map((r) => ({
      body: r[0] as KpPayload['planets'][number]['body'],
      ...kpPoint(r),
    })),
    cusps: {
      status: 'ok',
      system: 'placidus',
      used: 'placidus',
      fallback: null,
      rows: KP_CUSPS.map((r) => ({ cusp: r[0] as number, ...kpPoint(r) })),
    },
    library: { swiss: '2.10.3' },
    options: {
      ayanamsa: 'krishnamurti',
      ayanamsa_degrees: 23.624602,
      node: 'true',
      sub_sub: true,
      house_system: 'placidus',
    },
    pack: { pack: 'kp-default@1.0.0', hash: '4c2e8a1f9b3d6075', school: 'default' },
    approximate_time: false,
    table: KP_TABLE_FIXTURE,
    labels: {
      rashi: Object.fromEntries(KP_SIGNS.map((n) => [n.toLowerCase(), n])),
      nakshatra: Object.fromEntries([...naks].map((id) => [id, title(id)])),
      lord: Object.fromEntries([...lords].map((id) => [id, title(id)])),
    },
  };
};

/** The chart entry the server sends for a KP payload: the payload as JSON and core's own copy in each language. */
export function kpEntry(payload: KpPayload = kpPayloadFixture()) {
  return {
    ...ok('kp'),
    provider_version: '1',
    input_hash: 'hash',
    payload: JSON.parse(JSON.stringify(payload)),
    rendered_text: Object.fromEntries(LOCALES.map((l) => [l, kpProvider.render(payload, l)])),
  };
}
