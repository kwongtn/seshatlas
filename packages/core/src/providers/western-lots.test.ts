// The Lots block (SPEC §12.4, MM.4b). Published: William Lilly, Christian Astrology (1647), pp. 143-144 (the Lot of Fortune). Every other
// fixture is COMPUTED, not published: the inputs were read from the Swiss Ephemeris at four instants (docs/handoffs/mm-4b-status.md,
// section 5) and the arithmetic redone by hand; the tests say so and allow 0.02 degree for the 0.01 rounding of the displayed inputs.
import { afterEach, describe, expect, it } from 'vitest';
import { ChartError } from './chart.js';
import { degradedBackend, setEphemerisBackend } from './ephemeris.js';
import { astronomyEngineBackend } from './ephemeris-astronomy.js';
import type { ProviderOptions } from './types.js';
import { type WesternNatal, westernFacts } from './western.js';
import { bodiesPack, born, chartInput, type Script, scripted } from './western-blocks-test-util.js';
import type { LotSet } from './western-data.js';
import { DEFAULT_WESTERN_LOTS } from './western-defaults.js';
import { isDayChart, lotLongitudes } from './western-lots.js';

afterEach(() => setEphemerisBackend(null));

const SET = (id: string) => DEFAULT_WESTERN_LOTS.lot_sets.find((s) => s.id === id) as LotSet;
const gap = (id: string) => `gap:${id}` as never;

describe('the lot formula (pure arithmetic)', () => {
  it('Lilly 1647 pp. 143-144 (PUBLISHED): Asc 23 Leo 27, Moon 21 Virgo 18, Sun 4 Aries 18 give the Lot of Fortune at 10 Aquarius 27, by day', () => {
    const at = { asc: 143.45, moon: 171.3, sun: 4.3 };
    // The Sun is above the horizon: (4.30 - 143.45) mod 360 = 220.85, at least 180. A day chart, so both schools give the same arcs.
    expect(isDayChart('sun-horizon', { longitude: 4.3, house: 10 }, 143.45)).toBe(true);
    for (const set of ['reversed', 'ptolemy-lilly']) {
      const r = lotLongitudes(DEFAULT_WESTERN_LOTS.lots, SET(set), true, at, gap);
      const fortune = r.lots.find((l) => l.lot.startsWith('fortune'));
      expect(fortune?.longitude).toBeCloseTo(310.45, 9); // Moon - Sun = 167.00 (5 signs 17 deg), plus the Ascendant
      expect(Math.floor(310.45 / 30)).toBe(10); // Aquarius
      expect((310.45 % 30).toFixed(2)).toBe('10.45'); // 10 deg 27 min
      expect(fortune).toMatchObject({ plus: 'asc', add: 'moon', subtract: 'sun' });
    }
  });

  it('by night the arcs swap for a lot that reverses and for no other (the Ptolemaic Fortune keeps its arcs)', () => {
    const at = { asc: 187.0283, moon: 217.2933, sun: 279.8592 }; // fixture LB, COMPUTED
    const by = (set: string, day: boolean) =>
      Object.fromEntries(
        lotLongitudes(DEFAULT_WESTERN_LOTS.lots, SET(set), day, at, gap).lots.map((l) => [
          l.lot,
          l,
        ]),
      );
    const night = by('reversed', false);
    expect(night.fortune?.longitude).toBeCloseTo(249.5942, 3);
    expect(night.fortune).toMatchObject({ add: 'sun', subtract: 'moon' }); // the arcs as used, so a reader can check them
    expect(night.spirit?.longitude).toBeCloseTo(124.4624, 3);
    expect(night.spirit).toMatchObject({ add: 'moon', subtract: 'sun' });
    expect(by('ptolemy-lilly', false)['fortune-fixed']?.longitude).toBeCloseTo(124.4624, 3);
    // By day the reversed Fortune is Moon - Sun and Spirit is Sun - Moon.
    expect(by('reversed', true).fortune?.longitude).toBeCloseTo(124.4624, 3);
    expect(by('reversed', true).spirit?.longitude).toBeCloseTo(249.5942, 3);
  });

  it('counts the arcs in the order of the signs, modulo 360, also across 0', () => {
    const row = {
      id: 'x',
      names: { en: 'x' },
      plus: 'asc',
      add: 'moon',
      subtract: 'sun',
      reverse_at_night: false,
      source: '',
    };
    const set = { id: 's', names: { en: 's' }, default: true, lots: ['x'], source: '' };
    const lon = (asc: number, moon: number, sun: number) =>
      lotLongitudes([row], set, true, { asc, moon, sun }, gap).lots[0]?.longitude;
    expect(lon(10, 5, 300)).toBe(75); // 10 + 5 - 300 = -285
    expect(lon(350, 100, 10)).toBe(80); // 350 + 100 - 10 = 440
    expect(lon(0, 0, 0)).toBe(0);
  });

  it("may name a lot listed earlier as an operand; a missing operand, or a lot built on one, is listed with the operand's reason", () => {
    const rows = [
      {
        id: 'a',
        names: { en: 'a' },
        plus: 'asc',
        add: 'moon',
        subtract: 'sun',
        reverse_at_night: false,
        source: '',
      },
      {
        id: 'b',
        names: { en: 'b' },
        plus: 'a',
        add: 'jupiter',
        subtract: 'venus',
        reverse_at_night: false,
        source: '',
      },
      {
        id: 'c',
        names: { en: 'c' },
        plus: 'asc',
        add: 'saturn',
        subtract: 'sun',
        reverse_at_night: false,
        source: '',
      },
      {
        id: 'd',
        names: { en: 'd' },
        plus: 'c',
        add: 'moon',
        subtract: 'sun',
        reverse_at_night: false,
        source: '',
      },
    ];
    const set = { id: 's', names: { en: 's' }, default: true, lots: ['b', 'a', 'd'], source: '' };
    const at = { asc: 10, moon: 100, sun: 40, jupiter: 200, venus: 20 };
    const r = lotLongitudes(rows, set, true, at, (id) =>
      id === 'saturn' ? 'needs_data_files' : 'operand_not_shown',
    );
    expect(r.lots.map((l) => [l.lot, l.longitude])).toEqual([
      ['b', 70 + 200 - 20],
      ['a', 70],
    ]); // the set's order, not the file's
    expect(r.unavailable).toEqual([{ id: 'd', reason: 'needs_data_files' }]); // d is built on c, which lacks Saturn
  });

  it('decides day or night by the sect rule: the two rules differ only where cusp 1 is not the Ascendant (fixture LD, COMPUTED)', () => {
    const sun = 280.5707;
    const asc = 110.5114; // (Sun - Asc) mod 360 = 170.06: below the horizon
    expect(isDayChart('sun-horizon', { longitude: sun, house: 7 }, asc)).toBe(false);
    expect(isDayChart('sun-house', { longitude: sun, house: 6 }, asc)).toBe(false);
    expect(isDayChart('sun-house', { longitude: sun, house: 7 }, asc)).toBe(true); // Whole Sign puts the Sun in house 7
    expect(isDayChart('sun-house', { longitude: 0, house: 12 }, 0)).toBe(true);
    expect(isDayChart('sun-horizon', { longitude: 180, house: 7 }, 0)).toBe(true); // exactly 180: at least 180
    expect(isDayChart('sun-horizon', { longitude: 179.99, house: 6 }, 0)).toBe(false);
  });
});

const PACK = bodiesPack(['sun', 'moon', 'asc']);
const natal = (p: ReturnType<typeof westernFacts>) =>
  p.natal as Extract<WesternNatal, { status: 'ok' }>;
const lotsOf = (script: Script, opts: ProviderOptions = {}, place = born(51.5)) => {
  setEphemerisBackend(scripted(script));
  const p = westernFacts(chartInput(place), { lots: true, chart_data: PACK, ...opts });
  return natal(p).lots;
};
const ok = (l: ReturnType<typeof lotsOf>) => {
  if (l?.status !== 'ok') throw new Error(`lots: ${JSON.stringify(l)}`);
  return l;
};
const at = (l: ReturnType<typeof ok>, id: string) => l.lots.find((x) => x.lot === id);

describe('the Lots block in a chart (fixtures LA, LB, LD: COMPUTED on the Swiss backend, not published)', () => {
  const LA: Script = { lon: { sun: 280.3689, moon: 223.3238 }, asc: 24.2629 };
  const LB: Script = { lon: { sun: 279.8592, moon: 217.2933 }, asc: 187.0283 };
  const LD: Script = { lon: { sun: 280.5707, moon: 225.7002 }, asc: 110.5114 };

  it('LA, a day chart: Fortune 327.22 (Aquarius 27.22) and Spirit 81.31 (Gemini 21.31), house of the lot given', () => {
    const l = ok(lotsOf(LA));
    expect(l.sect).toEqual({ rule: 'sun-house', chart: 'day' });
    expect(l.lot_set).toBe('reversed');
    expect(l.lots.map((x) => x.lot)).toEqual(['fortune', 'spirit']);
    expect(at(l, 'fortune')?.longitude).toBeCloseTo(327.2177, 1);
    expect(at(l, 'fortune')).toMatchObject({
      sign: 'aquarius',
      plus: 'asc',
      add: 'moon',
      subtract: 'sun',
    });
    expect(at(l, 'fortune')?.degree).toBeCloseTo(27.22, 1);
    expect(at(l, 'spirit')?.longitude).toBeCloseTo(81.3081, 1);
    expect(at(l, 'spirit')?.sign).toBe('gemini');
    // Equal houses from the Ascendant 24.26: 327.22 is 303 degrees on, house 11.
    expect(at(l, 'fortune')?.house).toBe(11);
    expect(l.unavailable).toEqual([]);
  });

  it('LB, a night chart: the reversed Fortune 249.59 (Sagittarius 9.59), the Ptolemy and Lilly set 124.46 (Leo 4.46), Spirit 124.46', () => {
    const l = ok(lotsOf(LB));
    expect(l.sect.chart).toBe('night');
    expect(at(l, 'fortune')?.longitude).toBeCloseTo(249.5942, 1);
    expect(at(l, 'fortune')?.sign).toBe('sagittarius');
    expect(at(l, 'spirit')?.longitude).toBeCloseTo(124.4624, 1);
    const p = ok(lotsOf(LB, { lot_set: 'ptolemy-lilly' }));
    expect(p.lot_set).toBe('ptolemy-lilly');
    expect(p.lots.map((x) => x.lot)).toEqual(['fortune-fixed']);
    expect(at(p, 'fortune-fixed')?.longitude).toBeCloseTo(124.4624, 1);
    expect(at(p, 'fortune-fixed')?.sign).toBe('leo');
  });

  it('both schools give the same Fortune by day (LA)', () => {
    const a = at(ok(lotsOf(LA)), 'fortune')?.longitude;
    const b = at(ok(lotsOf(LA, { lot_set: 'ptolemy-lilly' })), 'fortune-fixed')?.longitude;
    expect(a).toBe(b);
  });

  it('LD: the sect rule moves the lot by 109.7 degrees in a Whole Sign chart, and by none where cusp 1 is the Ascendant', () => {
    const whole = (sect_rule: string) => ok(lotsOf(LD, { house_system: 'whole-sign', sect_rule }));
    const house = whole('sun-house');
    const horizon = whole('sun-horizon');
    expect(house.sect).toEqual({ rule: 'sun-house', chart: 'day' }); // the Sun is in house 7 of the signs
    expect(horizon.sect).toEqual({ rule: 'sun-horizon', chart: 'night' });
    expect(at(house, 'fortune')?.longitude).toBeCloseTo(55.6409, 1);
    expect(at(horizon, 'fortune')?.longitude).toBeCloseTo(165.382, 1);
    expect(
      ((at(horizon, 'fortune')?.longitude ?? 0) - (at(house, 'fortune')?.longitude ?? 0)).toFixed(
        1,
      ),
    ).toBe('109.7');
    // Equal houses: cusp 1 is the Ascendant, so the two rules agree.
    const eq = (sect_rule: string) => ok(lotsOf(LD, { house_system: 'equal', sect_rule }));
    expect(eq('sun-house').sect.chart).toBe('night');
    expect(eq('sun-horizon').sect.chart).toBe('night');
    expect(at(eq('sun-house'), 'fortune')?.longitude).toBe(
      at(eq('sun-horizon'), 'fortune')?.longitude,
    );
  });

  it("the lot is in the chart's own frame: a sidereal chart gives the tropical lot minus the ayanamsa (one offset, net coefficient 1)", () => {
    const trop = at(ok(lotsOf(LA)), 'fortune')?.longitude ?? 0;
    const sid =
      at(ok(lotsOf(LA, { zodiac: 'sidereal', ayanamsa: 'lahiri' })), 'fortune')?.longitude ?? 0;
    expect((trop - sid + 360) % 360).toBeCloseTo(24, 1);
  });

  it('records the lot set and the sect rule in the options and the names in the labels, and only while the block is on', () => {
    setEphemerisBackend(scripted(LA));
    const on = westernFacts(chartInput(), { lots: true, chart_data: PACK });
    expect(on.options).toMatchObject({ lots: true, lot_set: 'reversed', sect_rule: 'sun-house' });
    expect(Object.keys(on.labels.lots ?? {})).toEqual(['fortune', 'spirit']);
    expect(on.labels.lot_set?.en).toBe('Reversed at night (Firmicus, Valens)');
    expect(on.labels.sect_rule?.en).toBe('Sun in houses 7 to 12');
    const off = westernFacts(chartInput(), { chart_data: PACK });
    for (const k of ['lots', 'lot_set', 'sect_rule', 'patterns', 'parallels']) {
      expect(off.options, k).not.toHaveProperty(k);
      expect(off.labels, k).not.toHaveProperty(k);
    }
    expect(natal(off)).not.toHaveProperty('lots');
  });
});

describe('a lot that cannot be given says why and never guesses (payload reasons, never a thrown code)', () => {
  const S: Script = { lon: { sun: 280, moon: 223 }, asc: 24 };
  it('no birth place: location_required', () => {
    expect(lotsOf(S, {}, born())).toEqual({ status: 'unavailable', reason: 'location_required' });
  });
  it('the place withheld (the egress gate): place_withheld', () => {
    expect(lotsOf(S, { withhold_place: true })).toEqual({
      status: 'unavailable',
      reason: 'place_withheld',
    });
  });
  it('a backend without houses: unsupported; the Swiss backend that failed to load: ephemeris_not_loaded', () => {
    expect(lotsOf({ ...S, noHouses: true })).toEqual({
      status: 'unavailable',
      reason: 'unsupported',
    });
    setEphemerisBackend(null);
    const engine = westernFacts(chartInput(), { lots: true });
    expect(natal(engine).lots).toEqual({ status: 'unavailable', reason: 'unsupported' });
    expect(astronomyEngineBackend.id).toBe('astronomy-engine');
    setEphemerisBackend(degradedBackend('swisseph_load_failed', 'No native build'));
    expect(natal(westernFacts(chartInput(), { lots: true })).lots).toEqual({
      status: 'unavailable',
      reason: 'ephemeris_not_loaded',
    });
  });
  it('houses that fell back to Porphyry (polar latitude) still give the lots, from the houses that were used', () => {
    const l = ok(lotsOf({ ...S, polar: true }, { house_system: 'koch' }, born(70)));
    expect(l.lots).toHaveLength(2);
  });
  it('a body the pack lists but the chart does not show: operand_not_shown for the block (the Sun) or for the lot', () => {
    setEphemerisBackend(scripted(S));
    const noSun = westernFacts(chartInput(), {
      lots: true,
      chart_data: bodiesPack(['moon', 'asc']),
    });
    expect(natal(noSun).lots).toEqual({ status: 'unavailable', reason: 'operand_not_shown' });
    const noMoon = natal(
      westernFacts(chartInput(), { lots: true, chart_data: bodiesPack(['sun', 'asc']) }),
    ).lots;
    expect(noMoon).toMatchObject({
      status: 'ok',
      lots: [],
      unavailable: [
        { id: 'fortune', reason: 'operand_not_shown' },
        { id: 'spirit', reason: 'operand_not_shown' },
      ],
    });
  });
  it("an operand the backend could not place (no data files) is listed with the backend's reason", () => {
    const l = ok(lotsOf({ ...S, missing: { moon: 'needs_data_files' } }));
    expect(l.lots).toEqual([]);
    expect(l.unavailable).toEqual([
      { id: 'fortune', reason: 'needs_data_files' },
      { id: 'spirit', reason: 'needs_data_files' },
    ]);
  });
  it('no natal chart, no block: a chart without a birth time has no lots key either', () => {
    setEphemerisBackend(scripted(S));
    const p = westernFacts(chartInput({ ...born(51.5), time_known: 'date_only' }), {
      lots: true,
      chart_data: PACK,
    });
    expect(p.natal).toEqual({ status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' });
  });
});

describe('the options', () => {
  const S: Script = { lon: { sun: 280, moon: 223 }, asc: 24 };
  const code = (f: () => unknown) => {
    try {
      f();
    } catch (e) {
      return e instanceof ChartError ? e.code : String(e);
    }
    return 'no error';
  };
  it('a lot set or a sect rule the pack does not hold, or an option of the wrong type, is OPTION_INVALID', () => {
    setEphemerisBackend(scripted(S));
    const go = (o: ProviderOptions) =>
      code(() => westernFacts(chartInput(), { chart_data: PACK, ...o }));
    expect(go({ lots: true, lot_set: 'nope' })).toBe('OPTION_INVALID');
    expect(go({ lots: true, sect_rule: 'nope' })).toBe('OPTION_INVALID');
    expect(go({ lots: 'yes' as never })).toBe('OPTION_INVALID');
    expect(go({ patterns: 1 as never })).toBe('OPTION_INVALID');
    expect(go({ parallels: 'on' as never })).toBe('OPTION_INVALID');
    expect(go({ lots: true, lot_set: 3 as never })).toBe('OPTION_INVALID');
    expect(go({ lot_set: 3 as never })).toBe('OPTION_INVALID'); // the type is checked while the block is off too
    expect(go({ lots: true, lot_set: 'ptolemy-lilly', sect_rule: 'sun-horizon' })).toBe('no error');
  });
  it('lot_set and sect_rule count only while lots is on: an id the pack lacks is not read while the block is off', () => {
    setEphemerisBackend(scripted(S));
    const off = westernFacts(chartInput(), {
      chart_data: PACK,
      lot_set: 'nope',
      sect_rule: 'nope',
    });
    expect(off.options).not.toHaveProperty('lot_set');
    expect(JSON.stringify(off)).toBe(
      JSON.stringify(westernFacts(chartInput(), { chart_data: PACK })),
    );
  });
});
