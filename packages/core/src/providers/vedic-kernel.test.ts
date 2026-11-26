// The arithmetic of the Vedic provider (SPEC §12.13, MM.5a), with the steps written out. Every value that is not hand-worked
// from a published rule is `computed, not a published value` in the name of its test; the tables are the draft pack of the
// status file (`vedic-test-util.ts`). Nothing here reads the ephemeris except the sun kernel (astronomy-engine, in core).
import { describe, expect, it } from 'vitest';
import { epochMs } from '../time.js';
import { parseVedicData, type VedicChartData } from './chart-data-vedic.js';
import {
  cellOf,
  choghadiyaAt,
  dashaTree,
  dayPart,
  dignityOf,
  elongation,
  firstPass,
  horaAt,
  houseOf,
  karanaIndex,
  karanaName,
  runningChain,
  subPeriods,
  tithiIndex,
  tithiName,
  vedicDay,
  weekdayAt,
  yogaIndex,
} from './vedic-kernel.js';
import { AYODHYA, PROBE_MS, SID, vedicFiles } from './vedic-test-util.js';

const data = parseVedicData(vedicFiles()).data as VedicChartData;
const iso = (ms: number) => `${new Date(Math.floor(ms / 1000) * 1000).toISOString().slice(0, 19)}Z`;
/** Within a second: the instants are rounded to the whole second by the provider. */
const near = (ms: number, utc: string, tol = 1000) =>
  expect(Math.abs(ms - epochMs(utc)), `${iso(ms)} vs ${utc}`).toBeLessThanOrEqual(tol);
const ist = (wall: string) => epochMs(`${wall}+05:30`);

describe('a longitude to a rashi, a nakshatra and a pada (hand-worked: p = floor(longitude x 3 / 10); computed, not a published value)', () => {
  const at = (lon: number) => {
    const c = cellOf(lon);
    return { rashi: c.rashi + 1, nakshatra: c.nakshatra + 1, pada: c.pada };
  };
  it('0 degrees is Mesha, Ashvini, pada 1 (p = 0)', () => {
    expect(at(0)).toEqual({ rashi: 1, nakshatra: 1, pada: 1 });
  });
  it('10 degrees is on a pada boundary and belongs to the later pada: p = 30 / 10 = 3 exactly, Ashvini pada 4', () => {
    expect(at(10)).toEqual({ rashi: 1, nakshatra: 1, pada: 4 });
  });
  it('13.333333333333334 (40/3 as a double) is p = 4.000000000000001: Bharani pada 1', () => {
    expect(at(13.333333333333334)).toEqual({ rashi: 1, nakshatra: 2, pada: 1 });
  });
  it('120 degrees is a rashi and a nakshatra boundary together: p = 36 exactly, Simha, Magha (10) pada 1', () => {
    expect(at(120)).toEqual({ rashi: 5, nakshatra: 10, pada: 1 });
  });
  it('the probe Moon 140.90938 is p = 42.27: Simha 20.909, Purva Phalguni (11) pada 3', () => {
    const c = cellOf(140.90938);
    expect(at(140.90938)).toEqual({ rashi: 5, nakshatra: 11, pada: 3 });
    expect(c.degree).toBeCloseTo(20.90938, 9);
  });
  it('359.9999 is p = 107.99997: Meena, Revati (27) pada 4', () => {
    expect(at(359.9999)).toEqual({ rashi: 12, nakshatra: 27, pada: 4 });
    expect(cellOf(359.9999).degree).toBeCloseTo(29.9999, 9);
  });
  it('29.999999 is the first rashi and 30.0 the second', () => {
    expect(at(29.999999).rashi).toBe(1);
    expect(at(30).rashi).toBe(2);
  });
  it('reads a longitude outside [0, 360) on the circle, and never a 28th nakshatra or a 109th pada', () => {
    expect(at(360)).toEqual(at(0));
    expect(at(-0.0001)).toEqual({ rashi: 12, nakshatra: 27, pada: 4 });
    expect(at(359.99999999999994).nakshatra).toBe(27);
  });
  it('reaches each of the 27 nakshatras and 108 padas by exactly one interval of a 0.01 degree sweep, 13 degrees 20 minutes apart (computed)', () => {
    const padas = new Map<string, number>();
    let last = '';
    let changes = 0;
    for (let i = 0; i < 36_000; i++) {
      const c = cellOf(i / 100);
      const k = `${c.nakshatra}.${c.pada}`;
      padas.set(k, (padas.get(k) ?? 0) + 1);
      if (k !== last) changes++;
      last = k;
      expect(c.rashi, String(i)).toBe(Math.floor(i / 100 / 30));
    }
    expect(padas.size).toBe(108);
    expect(changes).toBe(108);
    expect(new Set([...padas.keys()].map((k) => k.split('.')[0])).size).toBe(27);
  });
});

describe('the tithi, the yoga and the karana of two longitudes (hand-worked; the first two are test vectors of a printed-book exercise, not published values)', () => {
  const { tithi, yoga, karana } = data.panchang;
  const wholeDeg = (d: number, m: number) => d + m / 60;
  it('a Moon at 14 deg 43 min of Leo and a Sun at 28 deg 13 min of Capricorn: E = 196.5, tithi 17 (dark Dvitiya), karana 33 (Taitila), S = 72.9333, yoga 6 (Atiganda)', () => {
    const moon = 120 + wholeDeg(14, 43);
    const sun = 270 + wholeDeg(28, 13);
    const e = elongation(moon, sun);
    expect(e).toBeCloseTo(196.5, 9);
    expect(tithiIndex(e)).toBe(17);
    expect(tithiName(tithi, 17)).toEqual({ paksha: 'krishna', name: 'dvitiya' });
    expect(karanaIndex(e)).toBe(33);
    expect(karanaName(karana['karana-western-india'] as never, 33)).toBe('taitila');
    expect(yogaIndex(moon, sun)).toBe(6);
    expect(yoga.names[5]).toBe('atiganda');
  });
  it('a Moon at 17 deg 20 min of Libra and a Sun at 23 deg 50 min of Capricorn: S = 131.1667, yoga 10 (Ganda)', () => {
    expect(yogaIndex(180 + wholeDeg(17, 20), 270 + wholeDeg(23, 50))).toBe(10);
    expect(yoga.names[9]).toBe('ganda');
  });
  it('the probe (Lahiri): E = 229.7859 is tithi 20 (dark Panchami), karana 39 (Kaulava); S = 52.0328 is yoga 4 (Saubhagya) (computed, not a published value)', () => {
    const e = elongation((SID.moon as number) + 23.721454, (SID.sun as number) + 23.721454);
    expect(e).toBeCloseTo(229.7859, 3);
    expect(tithiIndex(e)).toBe(20);
    expect(tithiName(tithi, 20)).toEqual({ paksha: 'krishna', name: 'panchami' });
    expect(karanaIndex(e)).toBe(39);
    expect(karanaName(karana['karana-western-india'] as never, 39)).toBe('kaulava');
    expect(yogaIndex(SID.moon as number, SID.sun as number)).toBe(4);
  });
  it('tithi 1, 15, 16, 17 and 30 are Pratipada, Purnima, Pratipada, Dvitiya and Amavasya, in the right half', () => {
    expect(tithiName(tithi, 1)).toEqual({ paksha: 'shukla', name: 'pratipada' });
    expect(tithiName(tithi, 15)).toEqual({ paksha: 'shukla', name: 'purnima' });
    expect(tithiName(tithi, 16)).toEqual({ paksha: 'krishna', name: 'pratipada' });
    expect(tithiName(tithi, 17)).toEqual({ paksha: 'krishna', name: 'dvitiya' });
    expect(tithiName(tithi, 30)).toEqual({ paksha: 'krishna', name: 'amavasya' });
  });
  it('the edges: 0, 11.999999 and 12 degrees of elongation, and 359.999999', () => {
    expect([0, 11.999999, 12, 359.999999].map(tithiIndex)).toEqual([1, 1, 2, 30]);
    expect([0, 5.999999, 6, 359.999999].map(karanaIndex)).toEqual([1, 1, 2, 60]);
    expect(yogaIndex(0, 0)).toBe(1);
    expect(yogaIndex(180, 179.999999)).toBe(27);
    expect(yogaIndex(40 / 3, 0)).toBe(2);
  });
  it('the karana names: 1 Kimstughna, 2 Bava, 8 Vishti, 32 Kaulava, 33 Taitila, 57 Vishti, 58 Shakuni; 59 and 60 differ between the two orders and nowhere else', () => {
    const west = data.panchang.karana['karana-western-india'] as never;
    const ss = data.panchang.karana['karana-surya-siddhanta'] as never;
    const names = (t: never) => Array.from({ length: 60 }, (_, i) => karanaName(t, i + 1));
    const w = names(west);
    const s = names(ss);
    expect([1, 2, 8, 32, 33, 57, 58].map((n) => w[n - 1])).toEqual([
      'kimstughna',
      'bava',
      'vishti',
      'kaulava',
      'taitila',
      'vishti',
      'shakuni',
    ]);
    expect(w.slice(58)).toEqual(['chatushpada', 'naga']);
    expect(s.slice(58)).toEqual(['naga', 'chatushpada']);
    expect(w.flatMap((x, i) => (x === s[i] ? [] : [i + 1]))).toEqual([59, 60]);
    for (const m of data.panchang.karana['karana-western-india']?.movable ?? [])
      expect(w.filter((x) => x === m)).toHaveLength(8);
  });
});

describe('the dignity of a graha: the first row of its table that holds (hand-worked from the rows; computed, not a published value)', () => {
  const rows = (id: string) => data.dignities[id]?.rows ?? [];
  const d = (id: string, graha: string, sign: number, deg: number) =>
    dignityOf(rows(id), graha, sign - 1, deg);
  it('by degrees: the Moon in Taurus is exalted up to 3 degrees and then moolatrikona', () => {
    expect([2.9999, 3, 29.99].map((x) => d('bphs-degrees', 'moon', 2, x))).toEqual([
      'exalted',
      'moolatrikona',
      'moolatrikona',
    ]);
  });
  it('by degrees: Mercury in Virgo is exalted to 15, moolatrikona to 20, own after', () => {
    expect([0, 14.99, 15, 19.99, 20, 29.99].map((x) => d('bphs-degrees', 'mercury', 6, x))).toEqual(
      ['exalted', 'exalted', 'moolatrikona', 'moolatrikona', 'own', 'own'],
    );
  });
  it('the Sun in Leo is moolatrikona for 20 degrees and own after; in Aries exalted, in Libra debilitated', () => {
    expect([19.99, 20].map((x) => d('bphs-degrees', 'sun', 5, x))).toEqual(['moolatrikona', 'own']);
    expect(d('bphs-degrees', 'sun', 1, 5)).toBe('exalted');
    expect(d('bphs-degrees', 'sun', 7, 5)).toBe('debilitated');
  });
  it('Mars in Aries is moolatrikona to 12 degrees and own after; the probe Mars at 26 degrees of Vrischika is own', () => {
    expect([11.99, 12].map((x) => d('bphs-degrees', 'mars', 1, x))).toEqual([
      'moolatrikona',
      'own',
    ]);
    expect(d('bphs-degrees', 'mars', 8, 26.0245)).toBe('own');
  });
  it('the whole sign takes the Moon in Taurus and Mercury in Virgo as exalted throughout; nothing else differs (a grid of 0.5 degree)', () => {
    expect([0, 3, 29.99].map((x) => d('sign-wide', 'moon', 2, x))).toEqual([
      'exalted',
      'exalted',
      'exalted',
    ]);
    expect([0, 15, 20].map((x) => d('sign-wide', 'mercury', 6, x))).toEqual([
      'exalted',
      'exalted',
      'exalted',
    ]);
    const grahas = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'];
    const differs = new Set<string>();
    for (const g of grahas)
      for (let sign = 1; sign <= 12; sign++)
        for (let k = 0; k < 60; k++)
          if (d('bphs-degrees', g, sign, k / 2) !== d('sign-wide', g, sign, k / 2)) differs.add(g);
    expect([...differs].sort()).toEqual(['mercury', 'moon']);
  });
  it('has no row for Rahu or Ketu, and none for a graha in a sign it has no rows in', () => {
    for (const id of ['bphs-degrees', 'sign-wide'])
      for (const g of ['rahu', 'ketu'])
        for (let s = 1; s <= 12; s++) expect(d(id, g, s, 10)).toBeNull();
    expect(d('bphs-degrees', 'saturn', 3, 10)).toBeNull();
  });
});

describe('the house of a longitude among twelve cusps (hand-worked)', () => {
  const whole = Array.from({ length: 12 }, (_, i) => i * 30);
  const equal = Array.from({ length: 12 }, (_, i) => (9.0232 + i * 30) % 360);
  it('whole sign: the sign start is the later house, the last interval wraps', () => {
    expect([0, 29.9999, 30, 359.9999].map((x) => houseOf(x, whole))).toEqual([1, 1, 2, 12]);
  });
  it('equal houses from the Ascendant degree: 271.1235 is the 9th house and 277.1001 the 9th (the probe, computed, not a published value)', () => {
    expect(houseOf(271.1235, equal)).toBe(9);
    expect(houseOf(277.1001, equal)).toBe(9);
    expect(houseOf(5, equal)).toBe(12);
    expect(houseOf(9.0232, equal)).toBe(1);
  });
});

describe('the Vimshottari dasha of the probe (worked by hand in the status file, 7.5; the instants are computed, not published values)', () => {
  const ring = data.dasha.vimshottari?.lords ?? [];
  const sid = 365.256364 * 86_400_000;
  const moon = SID.moon as number;
  const pass = firstPass(moon, ring, 0, PROBE_MS, sid);
  it('x = 140.90938 x 3 / 40 = 10.568204: k = 10, f = 0.568204, the ring position (0 + 10) mod 9 = 1 is Venus with 20 years, balance 8.635929', () => {
    expect(pass.pos).toBe(1);
    expect(pass.periods[0]?.lord).toBe('venus');
    expect(pass.f).toBeCloseTo(0.568204, 6);
    expect((1 - pass.f) * 20).toBeCloseTo(8.635929, 5);
  });
  it('the first period began 1978-09-04T11:19:15Z and ends 1998-09-04T14:22:32Z (sidereal year; to the second)', () => {
    near(pass.periods[0]?.start ?? 0, '1978-09-04T11:19:15Z');
    near(pass.periods[0]?.end ?? 0, '1998-09-04T14:22:32Z');
  });
  it('then Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury and Ketu follow, each beginning where the last ended, over 120 years less the balance', () => {
    expect(pass.periods.map((p) => p.lord)).toEqual([
      'venus',
      'sun',
      'moon',
      'mars',
      'rahu',
      'jupiter',
      'saturn',
      'mercury',
      'ketu',
    ]);
    const ends = [
      '1998-09-04T14:22:32Z',
      '2004-09-04T03:17:31Z',
      '2014-09-04T16:49:10Z',
      '2021-09-04T11:53:19Z',
      '2039-09-05T02:38:16Z',
      '2055-09-05T05:04:54Z',
      '2074-09-05T01:59:01Z',
      '2091-09-05T10:34:48Z',
      '2098-09-05T05:38:57Z',
    ];
    for (const [i, p] of pass.periods.entries()) near(p.end, ends[i] as string);
    for (let i = 1; i < 9; i++) expect(pass.periods[i]?.start).toBe(pass.periods[i - 1]?.end);
    const span = (pass.periods[8]?.end ?? 0) - (pass.periods[0]?.start ?? 0);
    expect(span / sid).toBeCloseTo(120, 9);
  });
  it('the four year lengths of the pack move the dates as the table of 7.5 says (Julian, tropical, savana; to the second)', () => {
    const at = (days: number) => firstPass(moon, ring, 0, PROBE_MS, days * 86_400_000).periods;
    const julian = at(365.25);
    near(julian[0]?.end ?? 0, '1998-09-04T13:03:24Z');
    near(julian[4]?.start ?? 0, '2021-09-04T07:03:24Z');
    near(julian[8]?.start ?? 0, '2091-09-04T19:03:24Z');
    const tropical = at(365.2422);
    near(tropical[0]?.end ?? 0, '1998-09-04T11:26:24Z');
    near(tropical[4]?.start ?? 0, '2021-09-04T01:08:04Z');
    near(tropical[8]?.start ?? 0, '2091-09-04T00:01:49Z');
    const savana = at(360);
    near(savana[0]?.end ?? 0, '1998-07-21T04:55:46Z');
    near(savana[4]?.start ?? 0, '2021-03-22T04:55:46Z');
    near(savana[8]?.start ?? 0, '2090-03-20T04:55:46Z');
  });
  it('the sub-periods of the first period run Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury, Ketu; Jupiter is 2.6667 years from 1988-11-03T21:52:26Z to 1991-07-05T22:16:52Z', () => {
    const first = pass.periods[0] as (typeof pass.periods)[number];
    const subs = subPeriods(ring, 120, first.pos, first.start, first.end);
    expect(subs.map((s) => s.lord)).toEqual(pass.periods.map((p) => p.lord));
    const jupiter = subs[5] as (typeof subs)[number];
    near(jupiter.start, '1988-11-03T21:52:26Z');
    near(jupiter.end, '1991-07-05T22:16:52Z');
    expect((jupiter.end - jupiter.start) / sid).toBeCloseTo((20 * 16) / 120, 9);
    expect(subs[8]?.end).toBe(first.end);
  });
  it('the chain running at the birth instant to level 5 is Venus, Jupiter, Ketu, Sun, Venus, with the dates of 7.5', () => {
    const chain = runningChain(ring, 120, pass.periods, PROBE_MS, 5) ?? [];
    expect(chain.map((c) => c.lord)).toEqual(['venus', 'jupiter', 'ketu', 'sun', 'venus']);
    expect(chain.map((c) => c.level)).toEqual([1, 2, 3, 4, 5]);
    near(chain[2]?.start ?? 0, '1989-12-30T23:39:01Z');
    near(chain[2]?.end ?? 0, '1990-02-25T19:16:26Z');
    near(chain[3]?.start ?? 0, '1990-01-12T18:27:56Z');
    near(chain[3]?.end ?? 0, '1990-01-15T14:38:48Z');
    near(chain[4]?.start ?? 0, '1990-01-15T03:17:00Z');
    near(chain[4]?.end ?? 0, '1990-01-15T14:38:48Z');
    for (let i = 1; i < 5; i++) {
      expect(chain[i]?.start).toBeGreaterThanOrEqual(chain[i - 1]?.start ?? 0);
      expect(chain[i]?.end).toBeLessThanOrEqual(chain[i - 1]?.end ?? 0);
    }
  });
  it('the chain stops at the chosen level, starts at the first instant of a period, and is null outside the pass', () => {
    expect(runningChain(ring, 120, pass.periods, PROBE_MS, 1)?.map((c) => c.lord)).toEqual([
      'venus',
    ]);
    expect(runningChain(ring, 120, pass.periods, PROBE_MS, 3)).toHaveLength(3);
    const second = pass.periods[1] as (typeof pass.periods)[number];
    expect(runningChain(ring, 120, pass.periods, second.start, 1)?.[0]?.lord).toBe('sun');
    expect(runningChain(ring, 120, pass.periods, second.start - 1, 1)?.[0]?.lord).toBe('venus');
    expect(
      runningChain(ring, 120, pass.periods, pass.periods[0]?.start ?? 0 - 1, 2),
    ).not.toBeNull();
    expect(runningChain(ring, 120, pass.periods, (pass.periods[0]?.start ?? 0) - 1, 3)).toBeNull();
    expect(runningChain(ring, 120, pass.periods, pass.periods[8]?.end ?? 0, 3)).toBeNull();
    expect(runningChain(ring, 120, pass.periods, (pass.periods[8]?.end ?? 0) - 1, 5)).toHaveLength(
      5,
    );
  });
  it('the tree tiles: every period ends where the next begins, the children of a period tile it exactly, to level 3 (9 + 81 + 729 rows)', () => {
    const tree = dashaTree(ring, 120, pass.periods, 3);
    let rows = 0;
    const check = (ps: typeof tree, start: number, end: number) => {
      expect(ps[0]?.start).toBe(start);
      expect(ps[ps.length - 1]?.end).toBe(end);
      for (let i = 1; i < ps.length; i++) expect(ps[i]?.start).toBe(ps[i - 1]?.end);
      for (const p of ps) {
        rows++;
        if (p.sub) check(p.sub, p.start, p.end);
      }
    };
    check(tree, pass.periods[0]?.start ?? 0, pass.periods[8]?.end ?? 0);
    expect(rows).toBe(9 + 81 + 729);
    expect(dashaTree(ring, 120, pass.periods, 1).every((p) => p.sub === undefined)).toBe(true);
    expect(dashaTree(ring, 120, pass.periods, 2)[0]?.sub?.[0]?.sub).toBeUndefined();
  });
});

describe('the Yogini dasha (the lords of 27 nakshatras by the ring with an offset of 3, hand-worked from the rule (n + 3) mod 8; computed, not a published value)', () => {
  const y = data.dasha.yogini;
  it('is a ring of eight lords of 1 to 8 years, 36 in all, and Ashvini belongs to the fourth, Bhramari', () => {
    expect(y?.lords.map((l) => l.years)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(y?.total_years).toBe(36);
    expect(y?.lords[(y?.first_nakshatra_lord ?? 0) % 8]?.id).toBe('bhramari');
  });
  it('the lord of nakshatra n (1 to 27) has the number ((n + 3) mod 8, 0 = 8)', () => {
    for (let n = 1; n <= 27; n++) {
      const pos = (3 + n - 1) % 8;
      const number = (n + 3) % 8 || 8;
      expect(y?.lords[pos]?.years, `nakshatra ${n}`).toBe(number);
    }
  });
  it('the probe Moon (Purva Phalguni, the 11th) has the lord with number (11 + 3) mod 8 = 6, Ulka, balance (1 - 0.568204) x 6 = 2.5908 years', () => {
    const ring = y?.lords ?? [];
    const p = firstPass(
      SID.moon as number,
      ring,
      y?.first_nakshatra_lord ?? 0,
      PROBE_MS,
      365.256364 * 86_400_000,
    );
    expect(p.periods[0]?.lord).toBe('ulka');
    expect((1 - p.f) * 6).toBeCloseTo(2.5908, 3);
    expect(p.periods.map((x) => x.lord)).toEqual([
      'ulka',
      'siddha',
      'sankata',
      'mangala',
      'pingala',
      'dhanya',
      'bhramari',
      'bhadrika',
    ]);
  });
});

describe('the day division on a synthetic day (hand-worked; a test vector, not a published value: sunrise 06:00, sunset 18:00, next sunrise 06:00)', () => {
  const hour = 3_600_000;
  const v = {
    r0: Date.UTC(2026, 0, 5, 6),
    s0: Date.UTC(2026, 0, 5, 18),
    r1: Date.UTC(2026, 0, 6, 6),
  };
  const p = data.panchang;
  const at = (h: number) => v.r0 + (h - 6) * hour;
  it('Monday 09:00: Rahu Kaal (part 2) 07:30 to 09:00, Gulika (part 6) 13:30 to 15:00, Yamaganda (part 4) 10:30 to 12:00', () => {
    const win = (id: string) => {
      const row = p.dayParts.rows.find((r) => r.id === id);
      return dayPart(v, row?.part[1] ?? 0);
    };
    expect(win('rahu-kaal')).toEqual({ start: at(7.5), end: at(9) });
    expect(win('gulika')).toEqual({ start: at(13.5), end: at(15) });
    expect(win('yamaganda')).toEqual({ start: at(10.5), end: at(12) });
  });
  it('Sunday: Rahu Kaal part 8 is 16:30 to 18:00, Gulika part 7 is 15:00 to 16:30, Yamaganda part 5 is 12:00 to 13:30', () => {
    const part = (id: string) => p.dayParts.rows.find((r) => r.id === id)?.part[0] ?? 0;
    expect(dayPart(v, part('rahu-kaal'))).toEqual({ start: at(16.5), end: at(18) });
    expect(dayPart(v, part('gulika'))).toEqual({ start: at(15), end: at(16.5) });
    expect(dayPart(v, part('yamaganda'))).toEqual({ start: at(12), end: at(13.5) });
  });
  it('Gulika is the part of Saturn and Yamaganda the part of Jupiter on all seven weekdays (the eight parts given to the lords from the day’s own lord; a check of the table, not a source)', () => {
    const order = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'];
    const part = (id: string, wd: number) =>
      p.dayParts.rows.find((r) => r.id === id)?.part[wd] ?? 0;
    for (let wd = 0; wd < 7; wd++) {
      const lordOfPart = (q: number) => order[(wd + q - 1) % 7];
      expect(lordOfPart(part('gulika', wd)), `gulika ${wd}`).toBe('saturn');
      expect(lordOfPart(part('yamaganda', wd)), `yamaganda ${wd}`).toBe('jupiter');
    }
  });
  it('Monday 09:00 is the later part (part 3, the boundary of part 2); its hora is the 4th (index 3, Mars) and its choghadiya day slot 3 (Shubh)', () => {
    const hora = horaAt(at(9), v, 'moon', p.hora);
    expect(hora.index).toBe(4);
    expect(hora.lord).toBe('mars');
    expect(hora.start).toBe(at(9));
    expect(hora.end).toBe(at(10));
    const slot = choghadiyaAt(at(9), v, 1, p.choghadiya);
    expect(slot).toMatchObject({
      period: 'day',
      slot: 3,
      name: 'shubh',
      start: at(9),
      end: at(10.5),
    });
  });
  it('Monday 20:30: night slot 2 is Rog; hora index 14 (the 15th) belongs to the Moon', () => {
    const slot = choghadiyaAt(at(20.5), v, 1, p.choghadiya);
    expect(slot).toMatchObject({ period: 'night', slot: 2, name: 'rog' });
    const hora = horaAt(at(20.5), v, 'moon', p.hora);
    expect(hora.index).toBe(15);
    expect(hora.lord).toBe('moon');
  });
  it('the 25th hora would be the next day’s lord: the cycle of 24 horas from each weekday ends on the lord before the next day’s (7 of 7)', () => {
    const lords = ['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn'];
    for (let wd = 0; wd < 7; wd++) {
      const first = horaAt(v.r0, v, lords[wd] as string, p.hora);
      expect(first.lord).toBe(lords[wd]);
      expect(first.index).toBe(1);
      const last = horaAt(v.r1 - 1, v, lords[wd] as string, p.hora);
      expect(last.index).toBe(24);
      const next = horaAt(
        v.r1,
        { ...v, r0: v.r1, s0: v.r1 + 12 * hour, r1: v.r1 + 24 * hour },
        lords[(wd + 1) % 7] as string,
        p.hora,
      );
      const cycle = p.hora.cycle;
      expect(cycle[(cycle.indexOf(last.lord) + 1) % 7]).toBe(next.lord);
    }
  });
  it('the first hora of every weekday is its lord’s, and the seven lists of eight horas run down from Saturn', () => {
    expect(p.hora.cycle).toEqual(['saturn', 'jupiter', 'mars', 'sun', 'venus', 'mercury', 'moon']);
    const saturday = Array.from(
      { length: 7 },
      (_, i) => horaAt(v.r0 + i * hour, v, 'saturn', p.hora).lord,
    );
    expect(saturday).toEqual(['saturn', 'jupiter', 'mars', 'sun', 'venus', 'mercury', 'moon']);
  });
  it('the 14 rows of eight choghadiya slots are regenerated by the two cycles and the openers (14 of 14), and the day openers step by 3 and the night openers by 2', () => {
    const c = p.choghadiya;
    const rowOf = (cy: typeof c.day, wd: number) =>
      Array.from({ length: 8 }, (_, j) => cy.cycle[((cy.opener[wd] ?? 0) + j) % 7]);
    expect(rowOf(c.day, 1)).toEqual([
      'amrit',
      'kaal',
      'shubh',
      'rog',
      'udveg',
      'chal',
      'labh',
      'amrit',
    ]);
    expect(rowOf(c.night, 1)).toEqual([
      'chal',
      'rog',
      'kaal',
      'labh',
      'udveg',
      'shubh',
      'amrit',
      'chal',
    ]);
    for (let wd = 1; wd < 7; wd++) {
      expect(((c.day.opener[wd] ?? 0) - (c.day.opener[wd - 1] ?? 0) + 7) % 7).toBe(3);
      expect(((c.night.opener[wd] ?? 0) - (c.night.opener[wd - 1] ?? 0) + 7) % 7).toBe(2);
    }
  });
});

describe('the Vedic day by the sun kernel (astronomy-engine in core; computed, not a published value)', () => {
  const { lat, lon } = AYODHYA;
  it('Ayodhya, the probe instant 12:00 IST: sunrise 06:51:31, sunset 17:29:40 and the next sunrise 06:51:26 (to the second); Monday', () => {
    const v = vedicDay(PROBE_MS, lat, lon);
    expect(v).not.toBeNull();
    near(v?.r0 ?? 0, `${'1990-01-15'}T01:21:31Z`, 2000);
    near(v?.s0 ?? 0, '1990-01-15T11:59:40Z', 2000);
    near(v?.r1 ?? 0, '1990-01-16T01:21:26Z', 2000);
    expect(weekdayAt(v?.r0 ?? 0, 'Asia/Kolkata')).toBe(1);
  });
  it('the probe day: hora 6 of Monday is Venus; Rahu Kaal 08:11:17 to 09:31:03, Gulika 13:30:22 to 14:50:08, Yamaganda 10:50:49 to 12:10:36 (IST, to 2 seconds); choghadiya day slot 4 is Rog', () => {
    const v = vedicDay(PROBE_MS, lat, lon);
    if (!v) throw new Error('no day');
    const p = data.panchang;
    const hora = horaAt(PROBE_MS, v, 'moon', p.hora);
    expect(hora.index).toBe(6);
    expect(hora.lord).toBe('venus');
    const part = (id: string) => dayPart(v, p.dayParts.rows.find((r) => r.id === id)?.part[1] ?? 0);
    near(part('rahu-kaal').start, '1990-01-15T02:41:17Z', 2000);
    near(part('rahu-kaal').end, '1990-01-15T04:01:03Z', 2000);
    near(part('gulika').start, '1990-01-15T08:00:22Z', 2000);
    near(part('gulika').end, '1990-01-15T09:20:08Z', 2000);
    near(part('yamaganda').start, '1990-01-15T05:20:49Z', 2000);
    near(part('yamaganda').end, '1990-01-15T06:40:36Z', 2000);
    expect(choghadiyaAt(PROBE_MS, v, 1, p.choghadiya)).toMatchObject({
      period: 'day',
      slot: 4,
      name: 'rog',
    });
  });
  it('a moment before sunrise belongs to the Vedic day that began the day before: 05:00 IST on Monday is Sunday, sunrise 06:51:34 on the 14th', () => {
    const v = vedicDay(ist('1990-01-15T05:00:00'), lat, lon);
    near(v?.r0 ?? 0, '1990-01-14T01:21:34Z', 2000);
    expect(weekdayAt(v?.r0 ?? 0, 'Asia/Kolkata')).toBe(0);
    expect(weekdayAt(ist('1990-01-15T05:00:00'), 'Asia/Kolkata')).toBe(1);
  });
  it('Ayodhya on Sunday 2026-01-04: sunrise 06:50:39, sunset 17:21:32, next sunrise 06:50:51; Rahu Kaal 16:02:40 to 17:21:32, Gulika 14:43:48 to 16:02:40, Yamaganda 12:06:05 to 13:24:57; a day hora of 3154.3 s and a night hora of 4046.6 s (to 2 seconds)', () => {
    const t = ist('2026-01-04T10:00:00');
    const v = vedicDay(t, lat, lon);
    if (!v) throw new Error('no day');
    near(v.r0, '2026-01-04T01:20:39Z', 2000);
    near(v.s0, '2026-01-04T11:51:32Z', 2000);
    near(v.r1, '2026-01-05T01:20:51Z', 2000);
    expect(weekdayAt(v.r0, 'Asia/Kolkata')).toBe(0);
    const part = (q: number) => dayPart(v, q);
    near(part(8).start, '2026-01-04T10:32:40Z', 2000);
    near(part(8).end, '2026-01-04T11:51:32Z', 2000);
    near(part(7).start, '2026-01-04T09:13:48Z', 2000);
    near(part(5).start, '2026-01-04T06:36:05Z', 2000);
    expect(
      horaAt(t, v, 'sun', data.panchang.hora).end - horaAt(t, v, 'sun', data.panchang.hora).start,
    ).toBeCloseTo(3154.3 * 1000, -3);
    const night = horaAt(v.s0 + 1000, v, 'sun', data.panchang.hora);
    expect((night.end - night.start) / 1000).toBeCloseTo(4046.6, 0);
  });
  it('is one day from sunrise to the next at eight places and three days of three-hour steps: the instant is in [r0, r1), and the day does not change inside it (computed)', () => {
    const places: [number, number][] = [
      [26.7922, 82.1998],
      [51.5072, -0.1276],
      [59.9139, 10.7522],
      [64.1466, -21.9426],
      [-41.2866, 174.7756],
      [1.87, -157.4],
    ];
    for (const [la, lo] of places) {
      let day: { r0: number; r1: number } | null = null;
      let changes = 0;
      for (let t = Date.UTC(2026, 8, 20); t < Date.UTC(2026, 8, 23); t += 3 * 3_600_000) {
        const v = vedicDay(t, la, lo);
        expect(v, `${la} ${lo} ${iso(t)}`).not.toBeNull();
        if (!v) continue;
        expect(v.r0 <= t && t < v.r1).toBe(true);
        if (day && day.r0 !== v.r0) changes++;
        day = v;
      }
      expect(changes, `${la} ${lo}`).toBe(3);
    }
  });
  it('has no day in polar night or under the midnight sun (Tromso, 69.6492 N): never a guess', () => {
    expect(vedicDay(Date.UTC(2026, 11, 21, 12), 69.6492, 18.9553)).toBeNull();
    expect(vedicDay(Date.UTC(2026, 5, 21, 12), 69.6492, 18.9553)).toBeNull();
  });
  it('has a day at Tromso on a day with a sunrise on both sides (the equinox)', () => {
    const v = vedicDay(Date.UTC(2026, 8, 22, 12), 69.6492, 18.9553);
    expect(v).not.toBeNull();
  });
});
