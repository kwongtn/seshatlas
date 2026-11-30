// The Mesoamerican provider (SPEC §12.9): the payload, the options, the typed errors, the civil-date reading of a birth,
// determinism, the cache key, the render and the P2 scan. The built-in pack `mesoamerican-default` supplies the names.
// Calendar arithmetic against published values and an independent path is in `mesoamerican-calendar.test.ts`; the
// civil-date fixtures here are computed values, not published ones (except 2012-12-21 under 584283).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { EntityBirth } from '../domain/entity.js';
import { p2Findings } from '../guides/p2.js';
import { stripPhones } from '../redaction/patterns.js';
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
    expect(Object.keys(p)[12]).toBe('dreamspell'); // R-3a4: a trailing key, so the twelve above stay an exact prefix
    expect(Object.keys(p)).toHaveLength(13);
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

/** A user pack made before R-3a4: no Dreamspell file and no school naming a row (so its hash is the one the four files always had). */
const stripFile = (): typeof data => {
  const d = structuredClone(data) as Record<string, Record<string, unknown>>;
  for (const k of Object.keys(d)) if (k.endsWith('dreamspell.yaml')) delete d[k];
  const f = Object.keys(d).find((k) => k.endsWith('schools.yaml')) ?? '';
  const list = (d[f]?.schools ?? {}) as Record<string, Record<string, unknown>>;
  for (const id of ['occult-same-tone', 'traditional-names']) delete list[id];
  for (const sc of Object.values(list)) delete sc.dreamspell;
  return d as typeof data;
};

describe("the Dreamspell count (R-3a4, ADR-0133): a modern count of the civil date, not the Tzolk'in position", () => {
  const ds = (wall: string, o: ProviderOptions = {}) => facts(wall, o).dreamspell;
  it('2012-12-21 is kin 207 (as secondary sources print it): the key order, the typed fields, the four related kins and the rows used', () => {
    const p = facts('2012-12-21T12:00');
    expect(Object.keys(p.dreamspell ?? {})).toEqual([
      'count',
      'kin',
      'seal',
      'tone',
      'positions',
      'conventions',
    ]);
    expect(p.dreamspell).toEqual({
      count: 'dreamspell',
      kin: 207,
      seal: 'blue-hand',
      tone: 12,
      // computed, not published values (two independent paths in mesoamerican-dreamspell.test.ts)
      positions: {
        guide: { kin: 259, seal: 'blue-storm', tone: 12 },
        analog: { kin: 12, seal: 'yellow-human', tone: 12 },
        antipode: { kin: 77, seal: 'red-earth', tone: 12 },
        occult: { kin: 54, seal: 'white-wizard', tone: 2 },
      },
      conventions: {
        row: 'default',
        guide: 'tone-table',
        analog: 'seal-sum-19',
        antipode: 'seal-plus-10',
        occult: 'kin-sum-261',
        names: null,
        draft: true,
      },
    });
    // the names the block uses, by pack key (a seal) or by the number as text (a tone), and no position names for plain words
    expect(Object.keys(p.labels.dreamspell?.seals ?? {}).sort()).toEqual(
      ['blue-hand', 'blue-storm', 'red-earth', 'white-wizard', 'yellow-human'].sort(),
    );
    expect(Object.keys(p.labels.dreamspell?.tones ?? {}).sort()).toEqual(['12', '2']);
    expect(p.labels.dreamspell?.seals['blue-hand']).toEqual({ name: 'Blue Hand' });
    expect(p.labels.dreamspell?.tones['12']).toEqual({ name: 'Crystal' });
    expect(p.labels.dreamspell).not.toHaveProperty('positions');
    expect(Object.keys(p.labels)).toEqual([
      'maya',
      'nahuatl',
      'haab',
      'lords',
      'dreamspell',
      'day_signs',
      'haab_months',
    ]);
  });

  it('26 July 1987 is kin 34, the anchor of the count (an input of the formula, not a test of it), and 26 July 2039 is kin 34 again', () => {
    expect(ds('1987-07-26T12:00')).toMatchObject({ kin: 34, seal: 'white-wizard', tone: 8 });
    // 52 x 365 = 18,980 = 73 x 260 and no 29 February is counted
    expect(ds('2039-07-26T12:00')).toMatchObject({ kin: 34, seal: 'white-wizard', tone: 8 });
  });

  it('is the count of the civil date only: no school but the row, no correlation, no Aztec row and no time of day changes it', () => {
    const base = JSON.stringify(ds('1990-07-01T08:30'));
    for (const o of [
      { school: 'thompson-584285' },
      { school: 'martin-skidmore-584286' },
      { school: 'akbal-set' },
      { school: 'kan-set' },
      { correlation: 584286 },
      { aztec_alignment: 'follows-tzolkin' },
      { show_kiche: true },
    ] as ProviderOptions[])
      expect(JSON.stringify(ds('1990-07-01T08:30', o)), JSON.stringify(o)).toBe(base);
    // and the traditional position of the same day is not the kin (they differ by 54 minus the leap days since 1987, mod 260)
    const p = facts('2012-12-21T12:00');
    const traditional = 13 * (p.thirteen_day_group.index - 1) + p.thirteen_day_group.day;
    expect(traditional).toBe(160);
    expect(p.dreamspell?.kin).toBe(207);
  });

  it('the schools of the pack choose the open conventions: the Occult keeps the tone, or the positions get their traditional names', () => {
    const base = ds('2012-12-21T12:00');
    const same = facts('2012-12-21T12:00', { school: 'occult-same-tone' });
    expect(same.dreamspell).toMatchObject({
      kin: 207,
      positions: { occult: { kin: 194, seal: 'white-wizard', tone: 12 } },
      conventions: { row: 'occult-same-tone', occult: 'same-tone', names: null },
    });
    expect(same.dreamspell?.positions?.guide).toEqual(base?.positions?.guide);
    expect(Object.keys(same.labels.dreamspell?.tones ?? {})).toEqual(['12']);
    const trad = facts('2012-12-21T12:00', { school: 'traditional-names' });
    expect(trad.dreamspell?.positions).toEqual(base?.positions);
    expect(trad.dreamspell?.conventions).toMatchObject({
      row: 'traditional-names',
      names: 'traditional',
    });
    expect(trad.labels.dreamspell?.positions).toEqual({
      destiny: 'Destiny',
      guide: 'Guide',
      analog: 'Analog',
      antipode: 'Antipode',
      occult: 'Occult',
    });
  });

  it("a 29 February has no kin and never a neighbour's (leap_day), the rows used are still recorded, and no name is carried", () => {
    for (const day of ['2024-02-29', '2000-02-29', '1600-02-29', '2400-02-29']) {
      const p = facts(`${day}T12:00`);
      expect(p.dreamspell, day).toEqual({
        count: 'dreamspell',
        kin: null,
        seal: null,
        tone: null,
        positions: null,
        conventions: expect.objectContaining({ row: 'default', draft: true }),
        reason: 'leap_day',
      });
      expect(p.labels, day).not.toHaveProperty('dreamspell');
    }
    // the day before and the day after are ordinary and follow each other: the count skips the leap day
    const before = ds('2024-02-28T12:00')?.kin;
    const after = ds('2024-03-01T12:00')?.kin;
    expect(typeof before).toBe('number');
    expect(after).toBe(((before as number) % 260) + 1);
  });

  it('a school that names no row, or a pack without the file, says not_in_pack and computes nothing (no throw)', () => {
    const noFile = mesoamericanFacts(born('2012-12-21T12:00'), {
      chart_data: stripFile(),
      chart_pack: 'mine@1.0.0',
    });
    const noRow = structuredClone(data) as Record<string, { schools?: Record<string, object> }>;
    const f = Object.keys(noRow).find((k) => k.endsWith('schools.yaml')) ?? '';
    const school = noRow[f]?.schools?.default as { dreamspell?: string } | undefined;
    if (school) delete school.dreamspell;
    const bare = mesoamericanFacts(born('2012-12-21T12:00'), { chart_data: noRow as typeof data });
    for (const p of [noFile, bare]) {
      expect(p.dreamspell).toEqual({
        count: 'dreamspell',
        kin: null,
        seal: null,
        tone: null,
        positions: null,
        conventions: null,
        reason: 'not_in_pack',
      });
      expect(p.labels).not.toHaveProperty('dreamspell');
      expect(p.tzolkin).toEqual({ number: 4, sign: 'ajaw' }); // the other eight blocks are as before
    }
    // a pack without the file keeps the hash it always had (the file is in the hash only when it is there)
    expect(noFile.pack.hash).toBe('2f01c9f8571479f7');
  });

  it('the cache key moves with the file: an edit of the Guide table, or a pack without it, is another key', () => {
    const i = born('2012-12-21T12:00');
    const key = (o: ProviderOptions) => mesoamericanProvider.cacheKey(i, o);
    const edited = structuredClone(data) as Record<
      string,
      { guides?: Record<string, { moves: { tone: number; move: number }[] }> }
    >;
    const k = Object.keys(edited).find((x) => x.endsWith('dreamspell.yaml')) ?? '';
    const move = edited[k]?.guides?.['tone-table']?.moves[1];
    if (move) move.move = -9;
    expect(key({ chart_data: edited as typeof data, chart_pack: ref })).not.toBe(key(opts));
    expect(key({ chart_data: stripFile(), chart_pack: ref })).not.toBe(key(opts));
  });

  it('the first twelve keys of a payload are as they were: only `dreamspell`, `labels.dreamspell` and the two lists of R-3a5 are new', () => {
    const p = facts('2012-12-21T12:00');
    const { dreamspell: _d, ...rest } = p;
    const { dreamspell: _l, day_signs: _s, haab_months: _m, ...labels } = rest.labels;
    const legacy = mesoamericanFacts(born('2012-12-21T12:00'), {
      chart_data: stripFile(),
      chart_pack: ref,
    });
    const { dreamspell: _n, ...old } = legacy;
    const { day_signs: _os, haab_months: _om, ...oldLabels } = old.labels;
    expect({ ...rest, labels, pack: undefined }).toEqual({
      ...old,
      labels: oldLabels,
      pack: undefined,
    });
    expect(rest.pack.hash).not.toBe(legacy.pack.hash);
  });
});

describe('labels.day_signs and labels.haab_months name every cell of the two counts (SPEC 12.9, R-3a5)', () => {
  type Row = { key: string; name: string; kiche?: string; glyph?: string; days?: number };
  const fileOf = (f: string) =>
    (
      parse(readFileSync(join(BUILTIN('mesoamerican-default'), f), 'utf8')) as {
        tables: Record<string, { maya?: Row[]; months?: Row[] }>;
        schools?: Record<string, { day_signs: string; haab_months: string }>;
      }
    ).tables;
  const schools = () =>
    Object.keys(
      (
        parse(readFileSync(join(BUILTIN('mesoamerican-default'), 'schools.yaml'), 'utf8')) as {
          schools: Record<string, unknown>;
        }
      ).schools,
    );

  it('holds the 20 Maya signs of the table in the order of the count and the 19 periods in the order of the year, equal to the pack', () => {
    const p = facts('2012-12-21T12:00');
    const signs = fileOf('day-signs.yaml').default?.maya ?? [];
    const months = fileOf('haab-months.yaml').default?.months ?? [];
    expect(signs).toHaveLength(20);
    expect(months).toHaveLength(19);
    expect(p.labels.day_signs).toEqual(
      signs.map((x) => ({ key: x.key, name: x.name, kiche: x.kiche })),
    );
    expect(p.labels.haab_months).toEqual(months.map((x) => ({ key: x.key, name: x.name })));
    expect(p.labels.day_signs.map((x) => x.key).slice(0, 3)).toEqual(['imix', 'ik', 'akbal']);
    expect(p.labels.haab_months.map((x) => x.key).slice(0, 2)).toEqual(['pop', 'wo']);
    expect(p.labels.haab_months.at(-1)?.key).toBe('wayeb');
    // the periods carry no length (the loader enforces 18 of 20 days and a last of 5) and the signs no glyph key
    for (const x of p.labels.haab_months) expect(Object.keys(x)).toEqual(['key', 'name']);
    for (const x of p.labels.day_signs) expect(x).not.toHaveProperty('glyph');
    expect(p.labels.day_signs.every((x) => x.kiche !== undefined)).toBe(true);
  });

  it("the position of an entry, counted from 1, is the number of the sign or of the period: ajaw is 20 and k'ank'in is 14 on 2012-12-21", () => {
    const p = facts('2012-12-21T12:00');
    const keys = (l: { key: string }[]) => l.map((x) => x.key);
    expect(p.tzolkin).toEqual({ number: 4, sign: 'ajaw' });
    expect(keys(p.labels.day_signs).indexOf('ajaw') + 1).toBe(20);
    expect(p.haab.month).toBe('kankin');
    expect(keys(p.labels.haab_months).indexOf('kankin') + 1).toBe(14);
    // 60 days in a row: the sign advances one entry a day (Ajaw is followed by Imix), and a Haab day advances in its period
    const at = (n: number) => facts(new Date(Date.UTC(2012, 11, 1 + n)).toISOString().slice(0, 16));
    let prev = at(0);
    for (let n = 1; n < 60; n++) {
      const q = at(n);
      const sign = (x: typeof q) => x.labels.day_signs.findIndex((e) => e.key === x.tzolkin.sign);
      expect(sign(q)).toBe((sign(prev) + 1) % 20);
      const month = (x: typeof q) => x.labels.haab_months.findIndex((e) => e.key === x.haab.month);
      expect(month(q)).toBe(q.haab.day === 0 ? (month(prev) + 1) % 19 : month(prev));
      prev = q;
    }
  });

  it('is the same for every date and, in the built-in pack, follows the table the school names (every school, many dates)', () => {
    const base = facts('2012-12-21T12:00');
    for (const d of [
      '1582-10-15',
      '1900-01-01',
      '1987-07-26',
      '2012-12-21',
      '2026-11-30',
      '2400-12-31',
    ])
      for (const school of schools()) {
        const q = facts(`${d}T12:00`, { school });
        expect(JSON.stringify(q.labels.day_signs), `${d} ${school}`).toBe(
          JSON.stringify(base.labels.day_signs),
        );
        expect(JSON.stringify(q.labels.haab_months), `${d} ${school}`).toBe(
          JSON.stringify(base.labels.haab_months),
        );
      }
    expect(schools().length).toBeGreaterThan(3);
  });

  it('carries the names the pack gives and no more, with no kiche where the pack has none (a pack edit is read, not assumed)', () => {
    const edited = structuredClone(data) as Record<
      string,
      { tables?: { default?: { maya?: Row[]; months?: Row[] } } }
    >;
    const key = Object.keys(edited).find((k) => k.endsWith('day-signs.yaml')) ?? '';
    const maya = edited[key]?.tables?.default?.maya;
    const first = maya?.[0];
    if (first) delete first.kiche;
    const q = facts('2012-12-21T12:00', { chart_data: edited as typeof data });
    expect(q.labels.day_signs[0]).toEqual({ key: 'imix', name: 'Imix' });
    expect(q.labels.day_signs[1]?.kiche).toBe("Iq'");
  });

  it('a stored payload from before the two lists is rendered as before (the render and the variables read one name at a time)', () => {
    const p = facts('2012-12-21T12:00');
    const older = structuredClone(p) as { labels: Record<string, unknown> };
    delete older.labels.day_signs;
    delete older.labels.haab_months;
    const old = older as unknown as MesoamericanPayload;
    for (const l of ['en', 'zh-CN', 'zh-TW'])
      expect(mesoamericanProvider.render(old, l), l).toBe(mesoamericanProvider.render(p, l));
    expect(JSON.stringify(mesoamericanVariables(old, 'en'))).toBe(
      JSON.stringify(mesoamericanVariables(p, 'en')),
    );
  });
});

describe('the Dreamspell section of the render (R-3a4)', () => {
  const HEAD = {
    en: '### Dreamspell count (modern, 1990), not the traditional count',
    'zh-CN': '### Dreamspell 计数（现代，1990 年），不是传统计数',
    'zh-TW': '### Dreamspell 計數（現代，1990 年），不是傳統計數',
  } as const;
  it("is headed with the owner's label in each language, after the eight, and is the ninth prompt variable", () => {
    const p = facts('2012-12-21T12:00');
    for (const [l, h] of Object.entries(HEAD)) {
      const text = mesoamericanProvider.render(p, l);
      expect(text, l).toContain(h);
      expect(text.indexOf(h), l).toBeGreaterThan(
        text.indexOf(
          l === 'en' ? '### Aztec day' : l === 'zh-CN' ? '### 阿兹特克日' : '### 阿茲特克日',
        ),
      );
      expect(mesoamericanVariables(p, l).dreamspell.startsWith(h), l).toBe(true);
    }
  });
  it('writes one line for each position: plain words by default, the traditional names under the school that shows them, each number set apart by a word', () => {
    const p = facts('2012-12-21T12:00');
    expect(mesoamericanVariables(p, 'en').dreamspell).toBe(
      [
        HEAD.en,
        '',
        '- Centre: Blue Hand, kin 207, tone 12 (Crystal)',
        '- Top: Blue Storm, kin 259, tone 12 (Crystal)',
        '- Right: Yellow Human, kin 12, tone 12 (Crystal)',
        '- Left: Red Earth, kin 77, tone 12 (Crystal)',
        '- Bottom: White Wizard, kin 54, tone 2 (Lunar)',
        '- Convention row: default; the Guide table is a draft',
      ].join('\n'),
    );
    const trad = mesoamericanVariables(
      facts('2012-12-21T12:00', { school: 'traditional-names' }),
      'en',
    ).dreamspell;
    for (const w of ['Destiny', 'Guide', 'Analog', 'Antipode', 'Occult'])
      expect(trad).toContain(`- ${w}: `);
    expect(trad).not.toContain('Centre');
    expect(mesoamericanVariables(p, 'zh-CN').dreamspell).toContain(
      '- 中央: Blue Hand, KIN 207, 调性 12 (Crystal)',
    );
    expect(mesoamericanVariables(p, 'zh-TW').dreamspell).toContain(
      '- 下: White Wizard, KIN 54, 調性 2 (Lunar)',
    );
  });
  it('says the typed state of a 29 February and of a school with no row, and draws a payload without the block the same way', () => {
    const leap = mesoamericanVariables(facts('2024-02-29T12:00'), 'en').dreamspell;
    expect(leap).toContain('- No Dreamspell kin on 29 February (the day is not counted).');
    expect(leap).not.toContain('Centre');
    const none = mesoamericanFacts(born('2012-12-21T12:00'), {
      chart_data: stripFile(),
      chart_pack: ref,
    });
    // a payload stored before R-3a4 has no key: the same text as `not_in_pack`, no throw, in every language
    const old = structuredClone(facts('2012-12-21T12:00')) as Partial<MesoamericanPayload>;
    delete old.dreamspell;
    delete old.labels?.dreamspell;
    const STATE = {
      en: 'The school names no Dreamspell row, so nothing is computed.',
      'zh-CN': '该流派未指定 Dreamspell 行，因此不作计算。',
      'zh-TW': '該流派未指定 Dreamspell 行，因此不作計算。',
    } as const;
    for (const l of ['en', 'zh-CN', 'zh-TW'] as const) {
      const want = [HEAD[l], '', `- ${STATE[l]}`].join('\n');
      expect(mesoamericanVariables(none, l).dreamspell, l).toBe(want);
      expect(mesoamericanVariables(old as MesoamericanPayload, l).dreamspell, l).toBe(want);
      expect(renderMesoamericanBody(old as MesoamericanPayload, l), l).toContain(want);
    }
  });
  it('draws a stored block whose names are missing as the pack keys, and one with no positions as the centre alone (no throw)', () => {
    const q = structuredClone(facts('2012-12-21T12:00'));
    delete q.labels.dreamspell;
    const text = mesoamericanVariables(q, 'en').dreamspell;
    expect(text).toContain('- Centre: blue-hand, kin 207, tone 12 (12)');
    const r = structuredClone(facts('2012-12-21T12:00')) as {
      dreamspell: { positions: unknown };
    } & MesoamericanPayload;
    r.dreamspell.positions = null;
    expect(mesoamericanVariables(r, 'en').dreamspell).not.toContain('- Top:');
  });
  it('leaves the redactor nothing to take for a phone number, on any date, school or language (one number to a text node)', () => {
    for (let i = 0; i < 400; i++) {
      const day = new Date(Date.UTC(1900, 0, 1) + i * 97 * 86_400_000).toISOString().slice(0, 10);
      for (const school of ['default', 'occult-same-tone', 'traditional-names'])
        for (const l of ['en', 'zh-CN', 'zh-TW']) {
          const text = mesoamericanVariables(facts(`${day}T12:00`, { school }), l).dreamspell;
          expect(stripPhones(text), `${day} ${school} ${l}`).toBe(text);
        }
    }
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
  it('has one section per payload key from long_count to aztec and one for dreamspell, says "a calendar day" and ends with the footer', () => {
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
      '### Dreamspell count (modern, 1990), not the traditional count',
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
  it('the prompt variables are the nine sections, without a footer (nine after R-3a4)', () => {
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
      'dreamspell',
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
    '2024-02-29', // no kin: the typed state is scanned too
    '2400-12-31',
  ];
  it('every render string in en, zh-CN and zh-TW has no second person, prediction or value word', () => {
    for (const d of dates)
      for (const o of [
        {},
        { show_kiche: true },
        { school: 'akbal-set' },
        { school: 'traditional-names' },
        { school: 'occult-same-tone' },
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
