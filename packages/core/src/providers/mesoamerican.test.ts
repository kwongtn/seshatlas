// The Mesoamerican provider (SPEC §12.9): the payload, the options, the typed errors, the civil-date reading of a birth,
// determinism, the cache key, the render and the P2 scan. The built-in pack `mesoamerican-default` supplies the names.
// Calendar arithmetic against published values and an independent path is in `mesoamerican-calendar.test.ts`; the
// civil-date fixtures here are computed values, not published ones (except 2012-12-21 under 584283).
import { beforeAll, describe, expect, it } from 'vitest';
import type { EntityBirth } from '../domain/entity.js';
import { p2Findings } from '../guides/p2.js';
import { zonedTimestamp } from '../time.js';
import { CHART_NEEDS, ChartError, chartApplicability, civilDateOf } from './chart.js';
import { parseMesoamericanData } from './chart-data-mesoamerican.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';
import {
  type MesoamericanPayload,
  mesoamericanFacts,
  mesoamericanVariables,
  renderMesoamericanBody,
  resolveMesoamericanOptions,
} from './mesoamerican.js';
import { mesoamericanProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';

let data: Awaited<ReturnType<typeof loadChartPack>>['data'];
let ref: string;
let opts: ProviderOptions;
beforeAll(async () => {
  const p = await loadChartPack(BUILTIN('mesoamerican-default'));
  expect(p.warnings).toEqual([]);
  data = p.data;
  ref = p.ref;
  opts = { chart_data: data, chart_pack: ref };
});

const FOOTER = 'Computed by mesoamerican v1. This is a calculation, not an interpretation.';
const born = (
  wall: string,
  tz = 'Asia/Kuala_Lumpur',
  time_known: EntityBirth['time_known'] = 'exact',
): ProviderInput => ({
  occurred_at: '2026-11-25T12:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  birth: { datetime: zonedTimestamp(wall, tz), tz, time_known },
});
const facts = (wall: string, o: ProviderOptions = {}, tz?: string) =>
  mesoamericanFacts(born(wall, tz), { ...opts, ...o });

describe('the payload', () => {
  it("2012-12-21 is 13.0.0.0.0, 4 Ajaw 3 K'ank'in under 584283 (Smithsonian NMAI), keys in the order of SPEC 12.9", () => {
    const p = facts('2012-12-21T12:00');
    expect(Object.keys(p).slice(0, 11)).toEqual([
      'long_count',
      'tzolkin',
      'haab',
      'calendar_round',
      'thirteen_day_group',
      'lord_of_night',
      'year_bearer',
      'aztec',
      'library',
      'options',
      'pack',
    ]);
    expect(Object.keys(p)[11]).toBe('labels'); // the names a render needs (a deviation, recorded in the ADR)
    expect(p.long_count).toEqual({ baktun: 13, katun: 0, tun: 0, winal: 0, kin: 0 });
    expect(p.tzolkin).toEqual({ number: 4, sign: 'ajaw' });
    expect(p.haab).toEqual({ day: 3, month: 'kankin' });
    expect(p.calendar_round).toEqual({ tzolkin: p.tzolkin, haab: p.haab });
    expect(p.thirteen_day_group).toEqual({ index: 13, first_sign: 'kaban', day: 4 });
    expect(p.lord_of_night).toEqual({ g: 9 });
    expect(p.year_bearer).toEqual({ offset: 0, number: 1, sign: 'kaban' });
    expect(p.aztec).toEqual({
      number: 4,
      sign: 'xochitl',
      group: { index: 13, first_sign: 'ollin' },
      alignment: 'caso',
    });
    expect(p.library).toEqual({});
    expect(p.options).toEqual({ correlation: 584283, aztec_alignment: 'caso', show_kiche: false });
    expect(p.pack).toEqual({
      pack: ref,
      hash: expect.stringMatching(/^[0-9a-f]{16}$/),
      school: 'default',
    });
  });

  it('the linear count keeps counting: the day after is 13.0.0.0.1 (computed, not published)', () => {
    expect(facts('2012-12-22T12:00').long_count).toEqual({
      baktun: 13,
      katun: 0,
      tun: 0,
      winal: 0,
      kin: 1,
    });
  });

  it("the schools: 584285 and 584286 move the day count, the Ak'bal and K'an sets move the bearer", () => {
    expect(facts('2012-12-23T12:00', { school: 'thompson-584285' }).long_count.kin).toBe(0);
    expect(facts('2012-12-23T12:00', { school: 'thompson-584285' }).long_count.baktun).toBe(13);
    expect(facts('2012-12-24T12:00', { school: 'martin-skidmore-584286' }).long_count).toEqual({
      baktun: 13,
      katun: 0,
      tun: 0,
      winal: 0,
      kin: 0,
    });
    const common = facts('2012-04-02T12:00'); // 1 Kaban 0 Pop: the three sets disagree on the day after the year start
    expect(common.year_bearer).toEqual({ offset: 0, number: 1, sign: 'kaban' });
    expect(facts('2012-04-02T12:00', { school: 'akbal-set' }).year_bearer).toEqual({
      offset: 1,
      number: 1,
      sign: 'ben',
    });
    expect(facts('2012-04-02T12:00', { school: 'kan-set' }).year_bearer).toEqual({
      offset: 2,
      number: 2,
      sign: 'ix',
    });
  });

  it('a value the person set wins over the school; the school decides the rest', () => {
    const p = facts('2012-12-23T12:00', { school: 'thompson-584285', correlation: 584283 });
    expect(p.options.correlation).toBe(584283);
    expect(p.long_count.kin).not.toBe(0);
    const q = facts('2012-12-21T12:00', { school: 'thompson-584285' });
    expect(q.options.correlation).toBe(584285);
    expect(q.options.aztec_alignment).toBe('caso');
    const a = facts('2012-12-21T12:00', { aztec_alignment: 'caso-1519' });
    expect(a.aztec).toMatchObject({ number: 5, sign: 'cipactli', alignment: 'caso-1519' });
    expect(a.long_count.baktun).toBe(13); // the Aztec row never moves the Maya count
    const f = facts('2012-12-21T12:00', {
      aztec_alignment: 'follows-tzolkin',
      correlation: 584285,
    });
    expect(f.aztec).toMatchObject({ number: 2, sign: 'tecpatl', alignment: 'follows-tzolkin' });
  });

  it('the same payload for every time_known: only the civil date is read', () => {
    const base = JSON.stringify(
      mesoamericanFacts(born('2012-12-21T12:00', undefined, 'exact'), opts),
    );
    for (const k of ['approximate', 'date_only', 'unknown'] as const)
      expect(JSON.stringify(mesoamericanFacts(born('2012-12-21T12:00', undefined, k), opts))).toBe(
        base,
      );
  });

  it('is deterministic: byte-identical payload and Markdown, in every locale', async () => {
    const i = born('1990-07-01T08:30');
    const a = await mesoamericanProvider.compute(i, opts);
    const b = await mesoamericanProvider.compute(i, opts);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    for (const l of ['zh-CN', 'zh-TW', 'en'])
      expect(mesoamericanProvider.render(a, l)).toBe(mesoamericanProvider.render(b, l));
    // a stored payload (JSON) renders the same without the pack
    expect(mesoamericanProvider.render(JSON.parse(JSON.stringify(a)), 'en')).toBe(
      mesoamericanProvider.render(a, 'en'),
    );
  });
});

describe("the civil date of a birth (contract 5.4): the date typed, in the birth's own zone", () => {
  // The entity form stores a `date_only` or `unknown` birth as local noon of the date typed (zonedTimestamp, `birthBody`).
  // Reading the UTC date would be a day early east of UTC from 00:00 to 07:59 in +08:00, and a day late west of UTC from
  // 16:00 to 23:59 in -08:00, so those hours are the cases that can fail.
  const KL = 'Asia/Kuala_Lumpur';
  const LA = 'America/Los_Angeles';
  const civil = (wall: string, tz: string) =>
    civilDateOf({ datetime: zonedTimestamp(wall, tz), tz });
  it.each([
    ['2012-12-21T00:00', KL],
    ['2012-12-21T00:01', KL],
    ['2012-12-21T07:59', KL],
    ['2012-12-21T12:00', KL],
    ['2012-12-21T23:59', KL],
    ['2012-12-21T00:00', LA],
    ['2012-12-21T12:00', LA],
    ['2012-12-21T16:00', LA],
    ['2012-12-21T23:59', LA],
    ['2024-02-29T23:59', LA],
    ['2024-03-01T00:00', KL],
    ['1600-02-29T00:00', KL], // before 1900 both zones were on local mean time with seconds; the offset rounds to minutes
    ['1600-02-29T23:59', LA],
    ['1583-01-01T00:00', KL],
    ['2400-12-31T23:59', LA],
  ])('%s in %s reads back as typed', (wall, tz) => {
    const [y, m, d] = wall.slice(0, 10).split('-').map(Number);
    expect(civil(wall, tz)).toEqual({ y, m, d });
  });

  it('is not the UTC date: 2012-12-21 00:30+08:00 is 2012-12-20 in UTC and 2012-12-21 here', () => {
    const datetime = zonedTimestamp('2012-12-21T00:30', KL);
    expect(new Date(datetime).getUTCDate()).toBe(20);
    expect(civilDateOf({ datetime, tz: KL })).toEqual({ y: 2012, m: 12, d: 21 });
    const west = zonedTimestamp('2012-12-21T23:30', LA);
    expect(new Date(west).getUTCDate()).toBe(22);
    expect(civilDateOf({ datetime: west, tz: LA })).toEqual({ y: 2012, m: 12, d: 21 });
  });

  it('is read in `birth.tz`, not in the offset the timestamp happens to be written with', () => {
    // 20:00 UTC on the 20th is 04:00 on the 21st in Kuala Lumpur.
    expect(civilDateOf({ datetime: '2012-12-20T20:00:00+00:00', tz: KL })).toEqual({
      y: 2012,
      m: 12,
      d: 21,
    });
    expect(civilDateOf({ datetime: '2012-12-21T03:00:00+00:00', tz: LA })).toEqual({
      y: 2012,
      m: 12,
      d: 20,
    });
  });

  it.each([
    ['2012-12-21T00:00', KL],
    ['2012-12-21T12:00', KL],
    ['2012-12-21T23:59', KL],
    ['2012-12-21T00:00', LA],
    ['2012-12-21T12:00', LA],
    ['2012-12-21T23:59', LA],
  ])(
    'the chart of a birth typed as 2012-12-21 (%s in %s) is 13.0.0.0.0, whatever the stored hour',
    (wall, tz) => {
      for (const k of ['date_only', 'unknown', 'exact'] as const)
        expect(mesoamericanFacts(born(wall, tz, k), opts).long_count).toEqual({
          baktun: 13,
          katun: 0,
          tun: 0,
          winal: 0,
          kin: 0,
        });
    },
  );
});

describe('applicability', () => {
  const at = (time_known: EntityBirth['time_known']): EntityBirth => ({
    datetime: '1990-07-01T12:00:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    time_known,
  });
  it('needs the birth and nothing else: any time_known, no gender, no place', () => {
    expect(CHART_NEEDS.mesoamerican).toEqual({ time: 'date', gender: false, place: 'none' });
    for (const k of ['exact', 'approximate', 'date_only', 'unknown'] as const)
      expect(chartApplicability('mesoamerican', { birth: at(k), gender: null })).toEqual({
        ok: true,
      });
    expect(chartApplicability('mesoamerican', { birth: null, gender: 'male' })).toMatchObject({
      ok: false,
      code: 'BIRTH_REQUIRED',
    });
  });
  it('is an entity provider that reads only the birth', () => {
    expect(mesoamericanProvider.appliesTo).toEqual(['entity']);
    expect(mesoamericanProvider.requires).toEqual(['birth']);
    expect(mesoamericanProvider.version).toBe('1');
  });
});

describe('typed errors, one per code', () => {
  const code = (fn: () => unknown) => {
    try {
      fn();
    } catch (e) {
      if (e instanceof ChartError) return e.code;
      throw e;
    }
    return undefined;
  };
  it('BIRTH_REQUIRED', () => {
    expect(
      code(() => mesoamericanFacts({ occurred_at: '2026-11-25T12:00:00+08:00', tz: 'UTC' }, opts)),
    ).toBe('BIRTH_REQUIRED');
    expect(
      code(() =>
        mesoamericanFacts(
          { occurred_at: '2026-11-25T12:00:00+08:00', tz: 'UTC', birth: null },
          opts,
        ),
      ),
    ).toBe('BIRTH_REQUIRED');
  });
  it('DATE_OUT_OF_RANGE: before 1582-10-15 and after 2400-12-31', () => {
    expect(code(() => facts('1582-10-14T12:00'))).toBe('DATE_OUT_OF_RANGE');
    expect(code(() => facts('1500-01-01T12:00'))).toBe('DATE_OUT_OF_RANGE');
    expect(code(() => facts('2401-01-01T12:00'))).toBe('DATE_OUT_OF_RANGE');
    expect(code(() => facts('1582-10-15T12:00'))).toBeUndefined();
    expect(code(() => facts('2400-12-31T12:00'))).toBeUndefined();
    // the date is the civil one: 2400-12-31 at 23:59 in Los Angeles is already 2401-01-01 in UTC and is still in range
    expect(code(() => facts('2400-12-31T23:59', {}, 'America/Los_Angeles'))).toBeUndefined();
  });
  it('OPTION_INVALID: a correlation that is no row, an Aztec alignment that is no row, a non-boolean display option', () => {
    for (const correlation of [584284, 0, -1, 584283.5, Number.NaN, 5_000_000])
      expect(code(() => facts('2012-12-21T12:00', { correlation }))).toBe('OPTION_INVALID');
    expect(code(() => facts('2012-12-21T12:00', { aztec_alignment: 'nope' }))).toBe(
      'OPTION_INVALID',
    );
    expect(code(() => facts('2012-12-21T12:00', { aztec_alignment: '__proto__' }))).toBe(
      'OPTION_INVALID',
    );
    expect(code(() => facts('2012-12-21T12:00', { show_kiche: 'yes' as unknown as boolean }))).toBe(
      'OPTION_INVALID',
    );
    for (const correlation of [584283, 584285, 584286])
      expect(code(() => facts('2012-12-21T12:00', { correlation }))).toBeUndefined();
  });
  it('SCHOOL_UNKNOWN', () => {
    expect(code(() => facts('2012-12-21T12:00', { school: 'nope' }))).toBe('SCHOOL_UNKNOWN');
  });
  it('CHART_DATA_INVALID: no pack, an invalid pack', () => {
    const i = born('2012-12-21T12:00');
    expect(code(() => mesoamericanFacts(i, {}))).toBe('CHART_DATA_INVALID');
    expect(code(() => mesoamericanFacts(i, { chart_data: { './other.yaml': {} } }))).toBe(
      'CHART_DATA_INVALID',
    );
    const bad = structuredClone(data);
    const lords = Object.keys(bad).find((k) => k.endsWith('lords.yaml')) ?? '';
    delete bad[lords];
    expect(code(() => mesoamericanFacts(i, { chart_data: bad }))).toBe('CHART_DATA_INVALID');
  });
  it('never reads the prototype: a school named like an Object key is unknown', () => {
    const parsed = parseMesoamericanData(data).data;
    expect(parsed).not.toBeNull();
    if (!parsed) return;
    expect(() => resolveMesoamericanOptions(parsed, { school: 'constructor' })).toThrow(
      expect.objectContaining({ code: 'SCHOOL_UNKNOWN' }),
    );
  });
});

describe('the cache key', () => {
  const i = born('2012-12-21T12:00');
  const key = (o: ProviderOptions) => mesoamericanProvider.cacheKey(i, o);
  it('carries the id, version, birth, pack and every option', () => {
    const base = key(opts);
    expect(base).toContain('mesoamerican');
    expect(base).toContain(ref);
    expect(key({ ...opts })).toBe(base);
    for (const [name, change] of [
      ['correlation', { correlation: 584285 }],
      ['aztec_alignment', { aztec_alignment: 'caso-1519' }],
      ['show_kiche', { show_kiche: true }],
      ['school', { school: 'akbal-set' }],
      ['chart_pack', { chart_pack: 'mesoamerican-default@1.0.1' }],
    ] as const)
      expect(key({ ...opts, ...change }), name).not.toBe(base);
    expect(mesoamericanProvider.cacheKey(born('2012-12-22T12:00'), opts)).not.toBe(base);
    expect(key({})).not.toBe(base); // no pack
  });
  it("changes when the data of the pack changes, never throws, and ignores another adapter's data", () => {
    const edited = structuredClone(data) as Record<
      string,
      { tables?: { default?: { maya?: { name: string }[] } } }
    >;
    const f = Object.keys(edited).find((k) => k.endsWith('day-signs.yaml')) ?? '';
    const sign = edited[f]?.tables?.default?.maya?.[0];
    if (sign) sign.name = 'Imix2';
    expect(key({ chart_data: edited, chart_pack: ref })).not.toBe(key(opts));
    expect(() => key({ chart_data: { './day-signs.yaml': { tables: {} } } })).not.toThrow();
    expect(key({ chart_data: { './aspects.yaml': { aspects: [] } } })).toBe(key({}));
  });
  it('is the hash input of the stored snapshot (changes with the option, stable otherwise)', () => {
    expect(key({ ...opts, correlation: 584283 })).toBe(key({ ...opts, correlation: 584283 }));
  });
});

describe('two packs of one adapter coexist and the chosen one wins', () => {
  it('the data of the pack passed in the call decides the names and the school list', () => {
    const mine = structuredClone(data) as Record<
      string,
      { tables?: Record<string, { maya?: { name: string }[] }>; schools?: Record<string, unknown> }
    >;
    const f = Object.keys(mine).find((k) => k.endsWith('day-signs.yaml')) ?? '';
    const imix = mine[f]?.tables?.default?.maya?.[3];
    if (imix) imix.name = "Kan'";
    const a = mesoamericanFacts(born('2012-12-21T12:00'), opts);
    const b = mesoamericanFacts(born('2012-12-21T12:00'), {
      chart_data: mine,
      chart_pack: 'my-meso@1.0.0',
    });
    expect(a.tzolkin).toEqual(b.tzolkin); // the facts are the same
    expect(a.pack.pack).toBe(ref);
    expect(b.pack.pack).toBe('my-meso@1.0.0');
    expect(b.pack.hash).not.toBe(a.pack.hash);
    expect(renderMesoamericanBody(a, 'en')).toContain('4 Ajaw');
    expect(Object.values(b.labels.maya).map((l) => l.name)).toContain('Ajaw');
    const c = mesoamericanFacts(born('1600-02-29T12:00'), { chart_data: mine }); // 2 K'an
    expect(Object.values(c.labels.maya).map((l) => l.name)).toContain("Kan'"); // the sign of this date is the renamed one
  });
});

describe('the render', () => {
  let p: MesoamericanPayload;
  beforeAll(() => {
    p = facts('2012-12-21T12:00');
  });
  it('has one section per payload key from long_count to aztec, says "a calendar day" and ends with the footer', () => {
    const text = mesoamericanProvider.render(p, 'en');
    for (const h of [
      '### Long Count',
      "### Tzolk'in",
      '### Haab',
      '### Calendar Round',
      '### Thirteen-day group',
      '### Lord of the Night',
      '### Year bearer',
      '### Aztec day',
    ])
      expect(text).toContain(h);
    expect(text).toContain('13.0.0.0.0');
    expect(text).toContain("4 Ajaw 3 K'ank'in");
    expect(text).toContain('Group 13 of 20, beginning on 1 Kaban; day 4 of 13');
    expect(text).toContain('G9');
    expect(text).toContain('4 Xochitl');
    expect(text).toMatch(/a calendar day/i);
    expect(text.endsWith(FOOTER)).toBe(true);
    expect(text.split(FOOTER).length).toBe(2);
    for (const l of ['zh-CN', 'zh-TW'])
      expect(mesoamericanProvider.render(p, l).endsWith(FOOTER)).toBe(true);
    expect(mesoamericanProvider.render(p, 'zh-CN')).toContain('长计历');
    expect(mesoamericanProvider.render(p, 'zh-TW')).toContain('長計曆');
  });
  it("shows the K'iche' name beside the Maya name only when the display option is on", () => {
    const off = mesoamericanProvider.render(p, 'en');
    expect(off).not.toContain("K'iche'");
    expect(off).not.toContain("Ajpu'");
    const on = mesoamericanProvider.render(facts('2012-12-21T12:00', { show_kiche: true }), 'en');
    expect(on).toContain("4 Ajaw (K'iche': Ajpu')");
    expect(on).toContain("1 Kaban (K'iche': No'j)");
    expect(on).not.toContain("Xochitl (K'iche'"); // Nahuatl signs have no K'iche' name
  });
  it('the prompt variables are the eight sections, without a footer', () => {
    const v = mesoamericanVariables(p, 'en');
    expect(Object.keys(v)).toEqual([
      'long_count',
      'tzolkin',
      'haab',
      'calendar_round',
      'thirteen_day_group',
      'lord_of_night',
      'year_bearer',
      'aztec',
    ]);
    for (const s of Object.values(v)) expect(s).not.toContain('Computed by');
    expect(renderMesoamericanBody(p, 'en')).toBe(
      `${Object.values(v).join('\n\n')}\n\nPack: ${ref} (${p.pack.hash}); School: default`,
    );
  });
  it('writes a stored payload as one plain line: no break or pipe from a hostile name', () => {
    const q = structuredClone(p);
    const first = Object.keys(q.labels.maya)[0] ?? '';
    const l = q.labels.maya[first];
    if (l) l.name = 'A|B\nC';
    const text = mesoamericanProvider.render(q, 'en');
    expect(text).toContain('A/B C');
    expect(text).not.toContain('A|B');
  });
});

describe('P2: nothing says what a day means', () => {
  const dates = [
    '1582-10-15',
    '1900-02-28',
    '2000-01-01',
    '2012-12-21',
    '2026-11-25',
    '2400-12-31',
  ];
  it('every render string in en, zh-CN and zh-TW has no second person, prediction or value word', () => {
    for (const d of dates)
      for (const o of [
        {},
        { show_kiche: true },
        { school: 'akbal-set' },
        { aztec_alignment: 'follows-tzolkin' },
      ] as ProviderOptions[]) {
        const payload = facts(`${d}T12:00`, o);
        for (const l of ['en', 'zh-CN', 'zh-TW']) {
          const text = mesoamericanProvider.render(payload, l);
          expect(p2Findings(text, l), `${d} ${l}`).toEqual([]);
          for (const v of Object.values(mesoamericanVariables(payload, l)))
            expect(p2Findings(v, l)).toEqual([]);
        }
      }
  });

  it('every text of the built-in pack (names, sources, descriptions) passes the same word lists', () => {
    const texts: { text: string; locale: string }[] = [];
    const walk = (v: unknown, locale: string) => {
      if (typeof v === 'string') texts.push({ text: v, locale });
      else if (Array.isArray(v)) for (const x of v) walk(x, locale);
      else if (typeof v === 'object' && v !== null)
        for (const [k, x] of Object.entries(v)) walk(x, /^zh/i.test(k) ? 'zh-CN' : locale);
    };
    for (const doc of Object.values(data)) walk(doc, 'en');
    expect(texts.length).toBeGreaterThan(200);
    for (const t of texts) expect(p2Findings(t.text, t.locale), t.text).toEqual([]);
  });
});
