// The KP provider (SPEC §12.17, MM.5c). The Swiss backend lives in apps/server, so core tests run on a scripted stand-in that gives
// the probe sky of status 7.3 (1990-01-15 06:30 UT, the Krishnamurti zodiac, `computed, not a published value`); the server phase pins
// the same chart on Swiss. Every fixture that is not hand-worked says so in the name of its test.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import type { JsonObject } from '../domain/common.js';
import { birthKey, ChartError, chartApplicability, chartKeyHead } from './chart.js';
import { parseKpData } from './chart-data-kp.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';
import { type EphemerisBackend, setEphemerisBackend } from './ephemeris.js';
import { KP, type KpPayload, kpFacts, kpKeyParts, resolveKpOptions } from './kp.js';
import { KP_CIRCLE_ARCSEC, KP_NAKSHATRA_ARCSEC, KP_SIGN_ARCSEC, kpLookup } from './kp-kernel.js';
import { renderKpBody } from './kp-render.js';
import {
  AYANAMSA_AT_PROBE,
  birthOf,
  CUSPS,
  kpFiles,
  POLAR,
  probeBackend,
  probeInput,
} from './kp-test-util.js';
import { kpProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { vedicFiles } from './vedic-test-util.js';

afterEach(() => setEphemerisBackend(null));

let files: Record<string, Record<string, unknown>>;
beforeAll(() => {
  files = kpFiles();
});
const REF = 'kp-default@1.0.0';
const opts = (extra: ProviderOptions = {}): ProviderOptions => ({
  chart_data: files,
  chart_pack: REF,
  ...extra,
});
const probe = (extra: ProviderOptions = {}, input: ProviderInput = probeInput()) => {
  setEphemerisBackend(probeBackend());
  return kpFacts(input, opts(extra));
};
const noPlace = () => probeInput(birthOf({ location: undefined }));
const code = (input: ProviderInput, o: ProviderOptions = opts()) => {
  try {
    kpFacts(input, o);
  } catch (e) {
    if (e instanceof ChartError) return e.code;
    throw e;
  }
  return 'ok';
};
/** The payload is a JSON object (what `ContextProvider<Payload extends JsonObject>` asks of it). */
const asJson = (p: KpPayload): JsonObject => p;

// longitude, rashi, degree, nakshatra, then the sign lord, star lord, sub lord and sub-sub lord (status 7.3; computed, not a published value)
type Row = [number, string, number, string, string, string, string, string];
const BODIES: Record<string, Row> = {
  sun: [271.2203, 'makara', 1.2203, 'uttara-ashadha', 'saturn', 'sun', 'rahu', 'mars'],
  moon: [141.0062, 'simha', 21.0062, 'purva-phalguni', 'sun', 'venus', 'jupiter', 'venus'],
  mars: [236.1214, 'vrischika', 26.1214, 'jyeshtha', 'mars', 'mercury', 'jupiter', 'jupiter'],
  mercury: [257.889, 'dhanu', 17.889, 'purva-ashadha', 'jupiter', 'venus', 'mars', 'venus'],
  jupiter: [69.7684, 'mithuna', 9.7684, 'ardra', 'mercury', 'rahu', 'jupiter', 'venus'],
  venus: [277.1969, 'makara', 7.1969, 'uttara-ashadha', 'saturn', 'sun', 'ketu', 'sun'],
  saturn: [263.6629, 'dhanu', 23.6629, 'purva-ashadha', 'jupiter', 'venus', 'saturn', 'rahu'],
  rahu: [292.9481, 'makara', 22.9481, 'shravana', 'saturn', 'moon', 'sun', 'jupiter'],
  ketu: [112.9481, 'karka', 22.9481, 'ashlesha', 'moon', 'mercury', 'moon', 'mercury'],
};
const MEAN: Record<string, Row> = {
  rahu: [294.0814, 'makara', 24.0814, 'dhanishta', 'saturn', 'mars', 'mars', 'moon'],
  ketu: [114.0814, 'karka', 24.0814, 'ashlesha', 'moon', 'mercury', 'mars', 'moon'],
};
const CUSP_ROWS: Row[] = [
  [9.12, 'mesha', 9.12, 'ashvini', 'mars', 'ketu', 'jupiter', 'rahu'],
  [39.9458, 'vrishabha', 9.9458, 'krittika', 'venus', 'sun', 'venus', 'ketu'],
  [64.8771, 'mithuna', 4.8771, 'mrigashira', 'mercury', 'mars', 'venus', 'ketu'],
  [88.7383, 'mithuna', 28.7383, 'punarvasu', 'mercury', 'jupiter', 'venus', 'ketu'],
  [115.4947, 'karka', 25.4947, 'ashlesha', 'moon', 'mercury', 'rahu', 'venus'],
  [148.9221, 'simha', 28.9221, 'uttara-phalguni', 'sun', 'sun', 'mars', 'mercury'],
  [189.12, 'tula', 9.12, 'swati', 'venus', 'rahu', 'jupiter', 'saturn'],
  [219.9458, 'vrischika', 9.9458, 'anuradha', 'mars', 'saturn', 'venus', 'mercury'],
  [244.8771, 'dhanu', 4.8771, 'mula', 'jupiter', 'ketu', 'mars', 'rahu'],
  [268.7383, 'dhanu', 28.7383, 'uttara-ashadha', 'jupiter', 'sun', 'mars', 'saturn'],
  [295.4947, 'makara', 25.4947, 'dhanishta', 'saturn', 'mars', 'rahu', 'venus'],
  [328.9221, 'kumbha', 28.9221, 'purva-bhadrapada', 'saturn', 'jupiter', 'sun', 'rahu'],
];

describe('the probe chart of the status file (1990-01-15 06:30 UT; computed, not a published value)', () => {
  it('has the keys of SPEC 12.17 in order, then the approximate-time flag and last the labels', () => {
    expect(Object.keys(probe())).toEqual([
      'planets',
      'cusps',
      'library',
      'options',
      'pack',
      'approximate_time',
      'table',
      'labels',
    ]);
    expect(Object.keys(probe().planets[0] ?? {})).toEqual([
      'body',
      'longitude',
      'rashi',
      'degree',
      'nakshatra',
      'sign_lord',
      'star_lord',
      'sub_lord',
      'sub_sub_lord',
    ]);
    const c = probe().cusps;
    expect(Object.keys(c)).toEqual(['status', 'system', 'used', 'fallback', 'rows']);
    if (c.status !== 'ok') throw new Error('no cusps');
    expect(Object.keys(c.rows[0] ?? {})).toEqual([
      'cusp',
      'longitude',
      'rashi',
      'degree',
      'nakshatra',
      'sign_lord',
      'star_lord',
      'sub_lord',
      'sub_sub_lord',
    ]);
  });

  it('is a JSON object with no row number, no house of a planet, no retrograde flag, no dasha and nothing of a ruling or a significance', () => {
    const p = asJson(probe());
    const text = JSON.stringify(p);
    expect(text).not.toMatch(/"(row|house|retrograde|speed|dasha|ruling\w*|signif\w*|horary\w*)"/);
    expect(JSON.parse(text)).toEqual(p);
  });

  it('gives the nine rows of the table in the order Sun to Ketu: longitude, rashi, degree, nakshatra and the four lords (true node)', () => {
    const p = probe();
    expect(p.planets.map((g) => g.body)).toEqual([
      'sun',
      'moon',
      'mars',
      'mercury',
      'jupiter',
      'venus',
      'saturn',
      'rahu',
      'ketu',
    ]);
    for (const g of p.planets) {
      const want = BODIES[g.body] as Row;
      expect(g.longitude, g.body).toBe(want[0]);
      expect(g.degree, g.body).toBeCloseTo(want[2], 6);
      expect(
        [g.rashi, g.nakshatra, g.sign_lord, g.star_lord, g.sub_lord, g.sub_sub_lord],
        g.body,
      ).toEqual([want[1], ...want.slice(3)]);
    }
  });

  it('the mean node gives Rahu in Dhanishta (sub lord Mars) and Ketu in Ashlesha; the other seven are unchanged', () => {
    const t = probe();
    const m = probe({ node: 'mean' });
    for (const g of m.planets.slice(7)) {
      const want = MEAN[g.body] as Row;
      expect(g.longitude, g.body).toBe(want[0]);
      expect([g.rashi, g.nakshatra, g.sign_lord, g.star_lord, g.sub_lord, g.sub_sub_lord]).toEqual([
        want[1],
        ...want.slice(3),
      ]);
    }
    expect(m.planets.slice(0, 7)).toEqual(t.planets.slice(0, 7));
    expect(m.options.node).toBe('mean');
  });

  it('Ketu is Rahu plus 180 degrees', () => {
    const [rahu, ketu] = probe().planets.slice(7);
    expect(((rahu?.longitude ?? 0) + 180) % 360).toBeCloseTo(ketu?.longitude ?? 0, 6);
  });

  it('gives the twelve Placidus cusps, cusp 1 first, with the four lords (the system is the one used)', () => {
    const c = probe().cusps;
    expect(c).toMatchObject({ status: 'ok', system: 'placidus', used: 'placidus', fallback: null });
    if (c.status !== 'ok') throw new Error('no cusps');
    expect(c.rows.map((r) => r.cusp)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const [i, r] of c.rows.entries()) {
      const want = CUSP_ROWS[i] as Row;
      expect(r.longitude, `cusp ${i + 1}`).toBe(want[0]);
      expect(r.degree, `cusp ${i + 1}`).toBeCloseTo(want[2], 6);
      expect(
        [r.rashi, r.nakshatra, r.sign_lord, r.star_lord, r.sub_lord, r.sub_sub_lord],
        `cusp ${i + 1}`,
      ).toEqual([want[1], ...want.slice(3)]);
    }
    expect(c.rows.map((r) => r.longitude)).toEqual(CUSPS);
  });

  it('asks the backend for the Krishnamurti zodiac for every body, the node of the option, and the Placidus houses once', () => {
    const base = probeBackend();
    const body = vi.fn(base.body);
    const houses = vi.fn(base.houses);
    setEphemerisBackend({ ...base, body, houses });
    kpFacts(probeInput(), opts());
    const asked = body.mock.calls.map(([q]) => q.body);
    expect(asked).toEqual([
      'sun',
      'moon',
      'mars',
      'mercury',
      'jupiter',
      'venus',
      'saturn',
      'true_node',
    ]);
    for (const [q] of body.mock.calls) expect(q.ayanamsa).toBe('krishnamurti');
    expect(houses).toHaveBeenCalledTimes(1);
    expect(houses.mock.calls[0]?.[0]).toMatchObject({
      system: 'placidus',
      ayanamsa: 'krishnamurti',
      lat: 26.7922,
      lon: 82.1998,
    });
    body.mockClear();
    kpFacts(probeInput(), opts({ node: 'mean' }));
    expect(body.mock.calls.map(([q]) => q.body).at(-1)).toBe('mean_node');
  });

  it('records the ayanamsa in degrees at the birth instant and the resolved options, fixed ayanamsa and house system', () => {
    expect(probe().options).toEqual({
      ayanamsa: 'krishnamurti',
      ayanamsa_degrees: AYANAMSA_AT_PROBE,
      node: 'true',
      sub_sub: true,
      house_system: 'placidus',
    });
    expect(probe({ node: 'mean', sub_sub: false }).options).toMatchObject({
      node: 'mean',
      sub_sub: false,
    });
  });

  it('records the pack as id@version, hash and school, the library, and flags an approximate time', () => {
    const p = probe();
    expect(p.pack).toEqual({ pack: REF, hash: parseKpData(files).data?.hash, school: 'default' });
    expect(p.library).toEqual({ scripted: '1' });
    expect(p.approximate_time).toBe(false);
    const a = probe({}, probeInput(birthOf({ time_known: 'approximate' })));
    expect(a.approximate_time).toBe(true);
    expect(a.planets).toEqual(p.planets);
    expect(probe({ chart_pack: undefined }).pack.pack).toBeNull();
  });

  it('leaves the sub-sub lord null while the option is off and the other lords unchanged', () => {
    const on = probe();
    const off = probe({ sub_sub: false });
    const cusps = (p: KpPayload) => (p.cusps.status === 'ok' ? p.cusps.rows : []);
    for (const r of [...off.planets, ...cusps(off)]) expect(r.sub_sub_lord).toBeNull();
    expect(off.planets.map((r) => ({ ...r, sub_sub_lord: 'x' }))).toEqual(
      on.planets.map((r) => ({ ...r, sub_sub_lord: 'x' })),
    );
    expect(off.cusps.status === 'ok' && off.cusps.rows).toHaveLength(12);
    expect(probe({ sub_sub: true })).toEqual(on);
  });

  it('names every key it uses in the labels, and all twelve signs in the order of the zodiac', () => {
    const p = probe();
    expect(Object.keys(p.labels)).toEqual(['rashi', 'nakshatra', 'lord']);
    expect(Object.keys(p.labels.rashi)).toHaveLength(12);
    expect(Object.keys(p.labels.rashi)[0]).toBe('mesha');
    expect(p.labels.rashi.makara).toBe('Makara');
    expect(p.labels.nakshatra['purva-phalguni']).toBe('Purva Phalguni');
    expect(p.labels.lord.venus).toBe('Venus');
    const cusps = p.cusps.status === 'ok' ? p.cusps.rows : [];
    for (const g of [...p.planets, ...cusps]) {
      expect(p.labels.nakshatra[g.nakshatra]).toBeDefined();
      for (const l of [g.sign_lord, g.star_lord, g.sub_lord, g.sub_sub_lord])
        expect(p.labels.lord[l as string]).toBeDefined();
    }
  });

  it('is byte-identical for the same inputs and holds no instant', () => {
    setEphemerisBackend(probeBackend());
    const a = kpFacts(probeInput(), opts());
    const b = kpFacts(probeInput(), opts());
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(a)).not.toMatch(/\d{4}-\d\d-\d\dT/);
  });
});

type PackTable = {
  rows: { from: number; to: number; sub: string }[];
  lords: { id: string; years: number }[];
  first_star_lord: number;
  nakshatras: { id: string; latin: string }[];
};
describe('the table and the whole name lists of the payload (SPEC 12.17, R-5c2), on the built-in pack', () => {
  const PACK = join(BUILTIN('kp-default'));
  /** The `default` table of a file of the pack, read as the file says it (not through the loader). */
  const fileOf = (f: string) =>
    (parse(readFileSync(join(PACK, f), 'utf8')) as { tables: { default: PackTable } }).tables
      .default;
  let real: Awaited<ReturnType<typeof loadChartPack>>;
  beforeAll(async () => {
    real = await loadChartPack(PACK);
  });
  const onReal = (extra: ProviderOptions = {}, input: ProviderInput = probeInput()) => {
    setEphemerisBackend(probeBackend());
    return kpFacts(input, { chart_data: real.data, chart_pack: real.ref, ...extra });
  };

  it('holds the ring and the 249 parts of table.yaml, every row, as [to, sub] in order from 0 degrees', () => {
    const t = onReal().table;
    expect(Object.keys(t)).toEqual(['lords', 'first_star_lord', 'parts']);
    const rows = fileOf('table.yaml').rows;
    expect(rows).toHaveLength(249);
    expect(t.parts).toHaveLength(249);
    expect(t.parts).toEqual(rows.map((r) => [r.to, r.sub]));
    expect(t.parts.at(-1)?.[0]).toBe(KP_CIRCLE_ARCSEC);
    for (const [i, r] of rows.entries())
      expect(r.from, `row ${i + 1}`).toBe(i === 0 ? 0 : rows[i - 1]?.to);
    const ring = fileOf('proportions.yaml');
    expect(t.lords).toEqual(ring.lords);
    expect(t.lords).toHaveLength(9);
    expect(t.lords.reduce((n, l) => n + l.years, 0)).toBe(120);
    expect(t.first_star_lord).toBe(ring.first_star_lord);
  });

  it('is enough to rebuild every part: its start, nakshatra, sign, star lord and sub lord equal the lookup at its first position', () => {
    const t = onReal().table;
    const data = parseKpData(real.data).data;
    if (!data) throw new Error('no pack');
    const rows = data.tables.default?.rows ?? [];
    let start = 0;
    t.parts.forEach(([to, sub], i) => {
      const nak = Math.floor(start / KP_NAKSHATRA_ARCSEC) + 1;
      const sign = Math.floor(start / KP_SIGN_ARCSEC);
      // a part lies inside one nakshatra and one sign
      expect(Math.floor((to - 1) / KP_NAKSHATRA_ARCSEC) + 1, `part ${i}`).toBe(nak);
      expect(Math.floor((to - 1) / KP_SIGN_ARCSEC), `part ${i}`).toBe(sign);
      const star = t.lords[(t.first_star_lord + nak - 1) % t.lords.length]?.id;
      expect(kpLookup(start / 3600, data.proportions, rows, false), `part ${i}`).toMatchObject({
        nak,
        sign,
        star,
        sub,
      });
      start = to;
    });
    expect(start).toBe(KP_CIRCLE_ARCSEC);
  });

  it('names all 27 nakshatras in the order of the circle and all nine lords in the order of the ring', () => {
    const p = onReal();
    const names = fileOf('nakshatras.yaml').nakshatras;
    expect(Object.entries(p.labels.nakshatra)).toEqual(names.map((n) => [n.id, n.latin]));
    expect(Object.keys(p.labels.nakshatra)).toHaveLength(27);
    // the position of a key is the number: Ashvini 1, Magha 10, Revati 27
    const at = (k: string) => Object.keys(p.labels.nakshatra).indexOf(k) + 1;
    expect([at('ashvini'), at('magha'), at('revati')]).toEqual([1, 10, 27]);
    expect(Object.keys(p.labels.lord)).toEqual(p.table.lords.map((l) => l.id));
    expect(Object.keys(p.labels.lord)).toEqual([
      'ketu',
      'venus',
      'sun',
      'moon',
      'mars',
      'rahu',
      'jupiter',
      'saturn',
      'mercury',
    ]);
    expect(p.labels.lord.venus).toBe('Venus');
    // every part can be named from the payload alone
    for (const [, sub] of p.table.parts) expect(p.labels.lord[sub]).toBeDefined();
  });

  it('depends on the pack and the school and not on the chart: the same with sub_sub off, no place, a withheld place and another birth', () => {
    const base = onReal();
    const other = probeInput(birthOf({ datetime: '2001-06-01T03:00:00Z' }));
    for (const q of [
      onReal({ sub_sub: false }),
      onReal({}, noPlace()),
      onReal({ withhold_place: true }),
      onReal({ node: 'mean' }),
      onReal({}, other),
    ]) {
      expect(q.table).toEqual(base.table);
      expect(q.labels).toEqual(base.labels);
    }
    expect(JSON.stringify(onReal().table)).toBe(JSON.stringify(base.table));
  });

  it('is the table of the school that was used: a school that names another table gives that table', () => {
    const d = structuredClone(files);
    const tables = (d['./table.yaml'] as { tables: Record<string, { rows: { sub: string }[] }> })
      .tables as Record<string, { rows: { sub: string }[] }>;
    const copy = structuredClone(tables.default) as { rows: { sub: string }[] };
    // the same division with the sub lord of row 1 changed: still a valid table
    (copy.rows[0] as { sub: string }).sub = 'venus';
    tables.other = copy;
    (d['./schools.yaml'] as { schools: Record<string, unknown> }).schools.other = {
      name: { en: 'Other' },
      table: 'other',
    };
    setEphemerisBackend(probeBackend());
    const a = kpFacts(probeInput(), opts());
    const b = kpFacts(probeInput(), opts({ chart_data: d, school: 'other' }));
    expect(a.table.parts[0]).toEqual([2800, 'ketu']);
    expect(b.table.parts[0]).toEqual([2800, 'venus']);
    expect(b.table.parts.slice(1)).toEqual(a.table.parts.slice(1));
    expect(b.pack.school).toBe('other');
  });

  it('the pack is untouched: its hash is the one the payload already carried', () => {
    expect(onReal().pack.hash).toBe(parseKpData(real.data).data?.hash);
    expect(onReal().pack.hash).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('the place: without one, withheld by the gate, or inside the polar circle (never a guess, never a replacement)', () => {
  const u = (reason: string) => ({ status: 'unavailable', reason });
  it('without a place: the nine rows are unchanged and the cusps say why not', () => {
    const p = probe({}, noPlace());
    expect(p.cusps).toEqual(u('location_required'));
    expect(p.planets).toEqual(probe().planets);
  });
  it('a place that is a name only is no place; LONGITUDE_REQUIRED is never thrown', () => {
    const named = probeInput(birthOf({ location: { name: 'a town' } }));
    expect(code(named)).not.toBe('LONGITUDE_REQUIRED');
    setEphemerisBackend(probeBackend());
    expect(kpFacts(named, opts()).cusps).toEqual(u('location_required'));
  });
  it('withheld by the gate: the cusps are place_withheld and the payload is the no-place payload with that reason', () => {
    const w = probe({ withhold_place: true });
    const none = probe({}, noPlace());
    const mapped = JSON.parse(JSON.stringify(w).replaceAll('place_withheld', 'location_required'));
    expect(mapped).toEqual(JSON.parse(JSON.stringify(none)));
    expect(w.cusps).toEqual(u('place_withheld'));
  });
  it('withheld: no coordinate, no cusp label and no lord of a cusp is in the payload', () => {
    const w = probe({ withhold_place: true });
    const text = JSON.stringify(w);
    expect(text).not.toContain('26.79');
    expect(text).not.toContain('82.19');
    expect(w.labels).toEqual(probe({}, noPlace()).labels);
    // R-5c2: `labels.nakshatra` names all 27 nakshatras whatever the chart, so no name says which one a cusp is in: the withheld
    // labels equal the no-place labels (above) and the unwithheld ones, and hold the whole circle
    expect(Object.keys(w.labels.nakshatra)).toHaveLength(27);
    expect(w.labels.nakshatra).toEqual(probe().labels.nakshatra);
  });
  it('withheld: the houses of the backend are never asked', () => {
    const houses = vi.fn(probeBackend().houses);
    setEphemerisBackend(probeBackend({ houses }));
    expect(kpFacts(probeInput(), opts({ withhold_place: true })).cusps).toEqual(
      u('place_withheld'),
    );
    expect(
      kpFacts(probeInput(), opts({ withhold_place: true, node: 'mean' })).planets,
    ).toHaveLength(9);
    expect(houses).not.toHaveBeenCalled();
  });
  it('withheld with no place at all is still place_withheld (the gate speaks first), and a withhold_place of false changes nothing', () => {
    expect(probe({ withhold_place: true }, noPlace()).cusps).toEqual(u('place_withheld'));
    expect(probe({ withhold_place: false })).toEqual(probe());
  });
  it('inside the polar circle the cusps are Porphyry, labelled so: system placidus, used porphyry, fallback polar_latitude (Tromso; computed, not a published value)', () => {
    const p = probe({}, probeInput(birthOf({ location: { ...POLAR } })));
    expect(p.cusps).toMatchObject({
      status: 'ok',
      system: 'placidus',
      used: 'porphyry',
      fallback: 'polar_latitude',
    });
    if (p.cusps.status !== 'ok') throw new Error('no cusps');
    expect(p.cusps.rows).toHaveLength(12);
    expect(p.cusps.rows[0]?.longitude).toBe(216.618);
    expect(p.planets).toEqual(probe().planets);
  });
});

describe('typed states: the code of ChartError, each exact', () => {
  it('needs a birth (BIRTH_REQUIRED) and a time of day (BIRTH_TIME_UNKNOWN); an approximate time is computed', () => {
    setEphemerisBackend(probeBackend());
    expect(code(probeInput(null))).toBe('BIRTH_REQUIRED');
    expect(code(probeInput(birthOf({ time_known: 'date_only' })))).toBe('BIRTH_TIME_UNKNOWN');
    expect(code(probeInput(birthOf({ time_known: 'unknown' })))).toBe('BIRTH_TIME_UNKNOWN');
    expect(code(probeInput(birthOf({ time_known: 'approximate' })))).toBe('ok');
  });
  it('is DATE_OUT_OF_RANGE for a birth before the year 1000 or after the year 3000, and computed at both ends', () => {
    setEphemerisBackend(probeBackend());
    const at = (datetime: string) => probeInput(birthOf({ datetime, tz: 'UTC' }));
    expect(code(at('0999-12-31T23:59:00Z'))).toBe('DATE_OUT_OF_RANGE');
    expect(code(at('3001-01-01T00:00:00Z'))).toBe('DATE_OUT_OF_RANGE');
    expect(code(at('1000-01-01T00:00:00Z'))).toBe('ok');
    expect(code(at('3000-12-31T23:59:00Z'))).toBe('ok');
  });
  it('refuses an option the chart does not hold with OPTION_INVALID, in a sentence that echoes nothing', () => {
    setEphemerisBackend(probeBackend());
    const bad: ProviderOptions[] = [
      { node: 'bogus' as 'true' },
      { node: 1 as unknown as 'true' },
      { sub_sub: 'yes' as unknown as boolean },
      { sub_sub: 1 as unknown as boolean },
      { sub_sub: null as unknown as boolean },
    ];
    for (const o of bad) {
      expect(code(probeInput(), opts(o)), JSON.stringify(o)).toBe('OPTION_INVALID');
      try {
        kpFacts(probeInput(), opts(o));
      } catch (e) {
        expect((e as Error).message, JSON.stringify(o)).not.toMatch(/bogus|yes|null/);
      }
    }
    expect(code(probeInput(), opts({ node: 'mean', sub_sub: false }))).toBe('ok');
  });
  it('does not read an ayanamsa or a house system: they are fixed, and a value passed for them changes nothing', () => {
    const base = probe();
    const other = probe({ ayanamsa: 'lahiri', house_system: 'koch' });
    expect(other).toEqual(base);
  });
  it('refuses a school the pack lacks with SCHOOL_UNKNOWN', () => {
    setEphemerisBackend(probeBackend());
    expect(code(probeInput(), opts({ school: 'nonexistent' }))).toBe('SCHOOL_UNKNOWN');
    expect(code(probeInput(), opts({ school: '__proto__' }))).toBe('SCHOOL_UNKNOWN');
    expect(code(probeInput(), opts({ school: 'default' }))).toBe('ok');
  });
  it('refuses a missing, another adapter’s or an invalid pack with CHART_DATA_INVALID', () => {
    setEphemerisBackend(probeBackend());
    expect(code(probeInput(), {})).toBe('CHART_DATA_INVALID');
    expect(code(probeInput(), { chart_data: { './months.yaml': {} } })).toBe('CHART_DATA_INVALID');
    expect(code(probeInput(), { chart_data: vedicFiles() })).toBe('CHART_DATA_INVALID');
    const broken = structuredClone(files);
    (
      broken['./proportions.yaml'] as { tables: { default: { total_years: number } } }
    ).tables.default.total_years = 119;
    expect(code(probeInput(), opts({ chart_data: broken }))).toBe('CHART_DATA_INVALID');
    const lost = structuredClone(files);
    (lost['./schools.yaml'] as { schools: { default: { table: string } } }).schools.default.table =
      'nowhere';
    expect(code(probeInput(), opts({ chart_data: lost }))).toBe('CHART_DATA_INVALID');
  });
  it('is EPHEMERIS_UNAVAILABLE on the astronomy-engine fallback and when a body, the node or the houses fail; never a chart without Rahu and Ketu', () => {
    setEphemerisBackend(null);
    expect(code(probeInput())).toBe('EPHEMERIS_UNAVAILABLE');
    const without = (fail: (q: { body: string }) => boolean): EphemerisBackend => {
      const b = probeBackend();
      return { ...b, body: (q) => (fail(q) ? { ok: false, reason: 'error' } : b.body(q)) };
    };
    for (const body of ['mars', 'moon', 'true_node']) {
      setEphemerisBackend(without((q) => q.body === body));
      expect(code(probeInput()), body).toBe('EPHEMERIS_UNAVAILABLE');
    }
    setEphemerisBackend(without((q) => q.body === 'mean_node'));
    expect(code(probeInput())).toBe('ok');
    expect(code(probeInput(), opts({ node: 'mean' }))).toBe('EPHEMERIS_UNAVAILABLE');
    setEphemerisBackend(probeBackend({ ayanamsa: () => null }));
    expect(code(probeInput())).toBe('EPHEMERIS_UNAVAILABLE');
    setEphemerisBackend(probeBackend({ houses: () => ({ ok: false, reason: 'error' }) }));
    expect(code(probeInput())).toBe('EPHEMERIS_UNAVAILABLE');
    expect(code(noPlace())).toBe('ok');
  });
  it('checks in the order the birth, the years, the pack, the options and the school, and the ephemeris last', () => {
    setEphemerisBackend(null);
    const far = probeInput(birthOf({ datetime: '3001-06-01T00:00:00Z', tz: 'UTC' }));
    expect(code(probeInput(null), {})).toBe('BIRTH_REQUIRED');
    expect(code(probeInput(birthOf({ time_known: 'date_only' })), {})).toBe('BIRTH_TIME_UNKNOWN');
    expect(code(far, {})).toBe('DATE_OUT_OF_RANGE');
    expect(code(probeInput(), {})).toBe('CHART_DATA_INVALID');
    expect(code(probeInput(), opts({ node: 'bogus' as 'true', school: 'nonexistent' }))).toBe(
      'OPTION_INVALID',
    );
    expect(code(probeInput(), opts({ school: 'nonexistent' }))).toBe('SCHOOL_UNKNOWN');
    expect(code(probeInput(), opts())).toBe('EPHEMERIS_UNAVAILABLE');
  });
});

describe('determinism and the cache key', () => {
  it('is a provider for an entity that needs a birth, version 1, with no clock in the payload', async () => {
    expect(KP).toEqual({ id: 'kp', version: '1' });
    expect(kpProvider).toMatchObject({
      id: 'kp',
      version: '1',
      appliesTo: ['entity'],
      requires: ['birth'],
    });
    setEphemerisBackend(probeBackend());
    const p = await kpProvider.compute(probeInput(), opts());
    expect(JSON.stringify(p)).toBe(JSON.stringify(kpFacts(probeInput(), opts())));
    for (const locale of ['en', 'zh-CN', 'zh-TW']) {
      const text = kpProvider.render(p as KpPayload, locale);
      expect(text, locale).toBe(
        `${renderKpBody(p as KpPayload, locale)}\n\nComputed by kp v1. This is a calculation, not an interpretation.`,
      );
      expect(kpProvider.render(p as KpPayload, locale)).toBe(text);
    }
  });
  it('is applicable from the birth and its time alone, as the registration says (no gender, no place)', () => {
    expect(chartApplicability('kp', probeInput())).toEqual({ ok: true });
    expect(chartApplicability('kp', noPlace())).toEqual({ ok: true });
    expect(
      chartApplicability('kp', probeInput(birthOf({ time_known: 'date_only' }))),
    ).toMatchObject({
      code: 'BIRTH_TIME_UNKNOWN',
    });
  });
  const key = (o: ProviderOptions = {}, input: ProviderInput = probeInput()) =>
    kpProvider.cacheKey(input, opts(o));
  it('is the key of the head (id, version, libraries, as-of instant, zone), the birth and the parts of the module', () => {
    setEphemerisBackend(probeBackend());
    expect(key()).toBe(
      JSON.stringify([
        ...chartKeyHead(KP, probeInput(), opts()),
        birthKey(probeInput().birth),
        ...kpKeyParts(probeInput(), opts()),
      ]),
    );
  });
  it('changes with node, sub_sub, the school, the pack, the as-of instant, the place and the backend', () => {
    setEphemerisBackend(probeBackend());
    const base = key();
    const changed: [string, string][] = [
      ['node', key({ node: 'mean' })],
      ['sub_sub', key({ sub_sub: false })],
      ['school', key({ school: 'other' })],
      ['as_of', key({ as_of: '2026-11-26T09:00:00Z' })],
      ['withhold_place', key({ withhold_place: true })],
      ['place', key({}, probeInput(birthOf({ location: { lat: 26.8, lon: 82.2 } })))],
      ['no place', key({}, noPlace())],
      [
        'pack hash',
        key({
          chart_data: (() => {
            const d = structuredClone(files);
            (
              d['./table.yaml'] as { tables: { default: { rows: { to: number }[] } } }
            ).tables.default.rows[0] = {
              ...(d['./table.yaml'] as { tables: { default: { rows: object[] } } }).tables.default
                .rows[0],
              to: 2801,
            } as never;
            return d;
          })(),
        }),
      ],
      ['chart_pack', key({ chart_pack: 'kp-default@1.0.1' })],
      ['reading instant', key({}, probeInput(birthOf(), '2027-02-03T09:00:00Z'))],
    ];
    for (const [what, k] of changed) expect(k, what).not.toBe(base);
    expect(new Set([base, ...changed.map((c) => c[1])]).size).toBe(changed.length + 1);
    setEphemerisBackend(probeBackend({ id: 'swisseph', version: '2.10.03' }));
    expect(key()).not.toBe(base);
  });
  it('is the key of the default for an option written out in full, and a withhold_place of false or unset adds nothing to it', () => {
    setEphemerisBackend(probeBackend());
    expect(key({ node: 'true', sub_sub: true, school: 'default' })).toBe(key());
    expect(key({ withhold_place: false })).toBe(key());
    expect(
      kpKeyParts(probeInput(), opts({ withhold_place: true })).some(
        (x) => JSON.stringify(x) === '{"withhold_place":true}',
      ),
    ).toBe(true);
    expect(
      kpKeyParts(probeInput(), opts()).some((x) => JSON.stringify(x)?.includes('withhold_place')),
    ).toBe(false);
  });
  it('does not change with the gender, and builds without throwing for a bad option, a missing pack and a broken pack', () => {
    setEphemerisBackend(probeBackend());
    expect(key({}, { ...probeInput(), gender: 'male' })).toBe(key());
    expect(() => key({ node: 'bogus' as 'true' })).not.toThrow();
    expect(() => key({ sub_sub: 'x' as unknown as boolean })).not.toThrow();
    expect(() => kpKeyParts(probeInput(), {})).not.toThrow();
    expect(() => kpKeyParts(probeInput(null), opts())).not.toThrow();
    const broken = structuredClone(files);
    (
      broken['./proportions.yaml'] as { tables: { default: { total_years: number } } }
    ).tables.default.total_years = 1;
    expect(() => kpKeyParts(probeInput(), opts({ chart_data: broken }))).not.toThrow();
  });
  it('resolves the options of a pack by the same rules: the defaults of SPEC 12.17', () => {
    const data = parseKpData(files).data;
    if (!data) throw new Error('no pack');
    expect(resolveKpOptions(data, {})).toMatchObject({ node: 'true', sub_sub: true });
    expect(resolveKpOptions(data, {}).school.id).toBe('default');
    expect(resolveKpOptions(data, { node: 'mean', sub_sub: false })).toMatchObject({
      node: 'mean',
      sub_sub: false,
    });
  });
});

describe('the provider code (P1, P2, P4)', () => {
  const sources = ['kp.ts', 'kp-kernel.ts', 'kp-render.ts', 'chart-data-kp.ts'].map(
    (f) => [f, readFileSync(join(import.meta.dirname, f), 'utf8')] as const,
  );
  it('imports no node: module and no network or crypto module, calls no random function and reads no clock', () => {
    for (const [f, src] of sources) {
      expect(src, f).not.toMatch(
        /from 'node:|from 'crypto'|Math\.random|Date\.now|new Date\(\)|fetch\(/,
      );
      expect(src, f).not.toMatch(/import\(/);
    }
  });
  it('holds no word of value or advice in a string, a key or a comment of the code, and none of the features that are not built (P2)', () => {
    const words =
      /\b(auspicious|inauspicious|lucky|unlucky|benefic|malefic|favourable|unfavourable|fortunate|significators?|ruling|horary)\b/i;
    for (const [f, src] of sources) expect(src, f).not.toMatch(words);
  });
});
