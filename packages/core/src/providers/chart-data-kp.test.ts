// Chart-data packs for the KP provider (SPEC §12.8, §12.17, MM.5c): the draft pack of the status file (embedded) through the
// parser, every check of status 6.8 (the 249 rows re-derived from the pack's own ring, field for field, plus a list worked by
// hand so that the derivation is not code checked against itself), the hostile-input refusals through the parser, and the real pack
// folder held equal to the embedded text and installed through the user-pack path. A table that is wrong but valid cannot be
// caught by a parser, which is why the counts and the derived rows below are pinned.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { activeMethodPack, BUILTIN_PACK_ID, defaultMethodPack } from '../methods/pack-choice.js';
import { readPackDir } from '../node.js';
import { BUILTIN_ADAPTERS } from '../packs/context.js';
import { parsePack } from '../packs/pack.js';
import {
  hasKpData,
  type KpChartData,
  type KpPart,
  kpDataIssues,
  parseKpData,
} from './chart-data-kp.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';
import { deriveKpRows } from './kp-kernel.js';
import { KP_YAML, kpFiles } from './kp-test-util.js';
import { vedicFiles } from './vedic-test-util.js';

// biome-ignore lint/suspicious/noExplicitAny: the tests edit arbitrary YAML documents
type Doc = Record<string, any>;
type Docs = Record<string, Doc>;
const clone = (): Docs => structuredClone(kpFiles());
const file = (d: Docs, name: string) => {
  const k = Object.keys(d).find((x) => x.endsWith(`/${name}.yaml`)) ?? '';
  return { key: k, doc: d[k] as Doc };
};
/** Apply `edit` to one file of a copy of the draft pack and return the parser's problem messages. */
function problems(name: string, edit: (doc: Doc) => void): string {
  const d = clone();
  edit(file(d, name).doc);
  return parseKpData(d)
    .problems.map((p) => p.message)
    .join(' | ');
}
const table = (d: Doc, id = 'default') => d.tables[id];
/** Edit the rows of the table and number them again, so only the edit is wrong. */
// biome-ignore lint/suspicious/noExplicitAny: the tests put a string or a stray key where a row belongs
const editRows = (edit: (rows: any[]) => void) =>
  problems('table', (d) => {
    // biome-ignore lint/suspicious/noExplicitAny: as above
    const rows = table(d).rows as any[];
    edit(rows);
    rows.forEach((r, i) => {
      if (r && typeof r === 'object') r.row = i + 1;
    });
  });
let data: KpChartData;
beforeAll(() => {
  data = parseKpData(kpFiles()).data as KpChartData;
});
const ring = () => data.proportions.lords;
const years = (id: string) => ring().find((l) => l.id === id)?.years ?? 0;

describe('the draft pack of the status file (embedded; computed, not a published value)', () => {
  it('parses with no problem and no warning, with the one school `default` that names the one table', () => {
    const r = parseKpData(kpFiles());
    expect(r.problems).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(kpDataIssues(kpFiles())).toEqual({ problems: [], warnings: [] });
    expect(r.data?.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(r.data?.schools.map((s) => [s.id, s.table])).toEqual([['default', 'default']]);
    expect(r.data?.default_school).toBe('default');
    expect(Object.keys(r.data?.tables ?? {})).toEqual(['default']);
  });

  it('is told from another adapter’s data by `signs`, `proportions` and `table`, not by `nakshatras` or `schools`', () => {
    expect(hasKpData(kpFiles())).toBe(true);
    expect(hasKpData({ './table.yaml': {} })).toBe(true);
    expect(hasKpData({ './schools.yaml': {}, './nakshatras.yaml': {} })).toBe(false);
    expect(hasKpData({ './months.yaml': {} })).toBe(false);
    expect(hasKpData(vedicFiles())).toBe(false);
  });

  it('method.yaml: adapter kp, input_kind chart, the id kp-default and the five data files, CC0-1.0', () => {
    const m = parse(KP_YAML.method as string) as Doc;
    expect(m).toMatchObject({
      schema: 'seshatlas/method/v1',
      id: 'kp-default',
      version: '1.0.0',
      adapter: 'kp',
      input_kind: 'chart',
      license: { spdx: 'CC0-1.0' },
    });
    expect(m.data).toEqual([
      './schools.yaml',
      './signs.yaml',
      './nakshatras.yaml',
      './proportions.yaml',
      './table.yaml',
    ]);
  });

  it('signs.yaml: 12 distinct ids in the order Mesha to Meena, equal to the ids of the Vedic rashi; the classical lords', () => {
    const ids = data.signs.signs.map((s) => s.id);
    expect(ids).toEqual([
      'mesha',
      'vrishabha',
      'mithuna',
      'karka',
      'simha',
      'kanya',
      'tula',
      'vrischika',
      'dhanu',
      'makara',
      'kumbha',
      'meena',
    ]);
    const vedic = vedicFiles()['./rashi.yaml'] as {
      tables: { default: { rashis: { id: string; latin: string }[] } };
    };
    expect(vedic.tables.default.rashis).toEqual(
      data.signs.signs.map((s) => ({ id: s.id, latin: s.latin })),
    );
    expect(data.signs.signs.map((s) => s.lord)).toEqual([
      'mars',
      'venus',
      'mercury',
      'moon',
      'sun',
      'mercury',
      'venus',
      'mars',
      'jupiter',
      'saturn',
      'saturn',
      'jupiter',
    ]);
    const count = (g: string) => data.signs.signs.filter((s) => s.lord === g).length;
    for (const g of ['mars', 'venus', 'mercury', 'jupiter', 'saturn']) expect(count(g), g).toBe(2);
    expect([count('sun'), count('moon'), count('rahu'), count('ketu')]).toEqual([1, 1, 0, 0]);
  });

  it('nakshatras.yaml: count 27, 27 distinct ids equal to the Vedic ones, Ashvini first, Purva Phalguni eleventh, Revati last', () => {
    const n = data.nakshatras.nakshatras;
    expect(n).toHaveLength(27);
    expect(new Set(n.map((x) => x.id)).size).toBe(27);
    expect(n[0]?.id).toBe('ashvini');
    expect(n[10]?.id).toBe('purva-phalguni');
    expect(n[10]?.latin).toBe('Purva Phalguni');
    expect(n[26]?.id).toBe('revati');
    const vedic = vedicFiles()['./nakshatras.yaml'] as {
      tables: { default: { nakshatras: { id: string; latin: string }[] } };
    };
    expect(vedic.tables.default.nakshatras).toEqual(n);
  });

  it('proportions.yaml: the years are 7, 20, 6, 10, 7, 18, 16, 19, 17 in the order Ketu to Mercury, total 120, the Vedic Vimshottari ring', () => {
    expect(ring().map((l) => l.id)).toEqual([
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
    expect(ring().map((l) => l.years)).toEqual([7, 20, 6, 10, 7, 18, 16, 19, 17]);
    expect(ring().reduce((s, l) => s + l.years, 0)).toBe(120);
    expect(data.proportions.total_years).toBe(120);
    expect(data.proportions.first_star_lord).toBe(0);
    const vedic = vedicFiles()['./dasha.yaml'] as {
      tables: { vimshottari: { lords: { id: string; years: number }[] } };
    };
    expect(vedic.tables.vimshottari.lords).toEqual(ring());
  });

  it('proportions.yaml: the ring gives the lord of each of the 27 nakshatras (27 of 27, listed by hand)', () => {
    const by = ['ketu', 'venus', 'sun', 'moon', 'mars', 'rahu', 'jupiter', 'saturn', 'mercury'];
    const { lords, first_star_lord: first } = data.proportions;
    for (let n = 1; n <= 27; n++)
      expect(lords[(first + n - 1) % 9]?.id, `nakshatra ${n}`).toBe(by[(n - 1) % 9]);
  });

  it('schools.yaml: `default` exists and names a table of table.yaml', () => {
    expect(data.schools[0]).toMatchObject({ id: 'default', table: 'default' });
    expect(data.tables.default).toBeDefined();
  });
});

describe('table.yaml: the 249 rows are the division of the proportions (derived, not copied)', () => {
  const rows = () => (data.tables.default as { rows: KpPart[] }).rows;
  const SIGN = 108_000;
  const NAK = 48_000;

  it('equals the derivation from the pack’s own ring, field for field: 27 nakshatras of 48,000 arcseconds, 243 sub parts of 400 x years, 6 cuts at the sign boundaries', () => {
    const derived = deriveKpRows(
      ring(),
      data.proportions.total_years,
      data.proportions.first_star_lord,
    );
    expect(derived).toHaveLength(249);
    expect(rows()).toEqual(derived);
    expect(data.tables.default?.total).toBe(1_296_000);
  });

  it('has 249 rows, contiguous from 0 to 1,296,000, none across a sign or a nakshatra (worked by hand, not by the derivation)', () => {
    const r = rows();
    expect(r).toHaveLength(249);
    expect(r[0]).toEqual({ row: 1, from: 0, to: 2800, nak: 1, sub: 'ketu', whole: null });
    expect(r[248]).toEqual({
      row: 249,
      from: 1_288_400,
      to: 1_296_000,
      nak: 27,
      sub: 'saturn',
      whole: null,
    });
    let at = 0;
    for (const [i, x] of r.entries()) {
      expect(x.row).toBe(i + 1);
      expect(x.from, `row ${x.row}`).toBe(at);
      at = x.to;
      expect(Math.floor(x.from / SIGN), `row ${x.row} sign`).toBe(Math.floor((x.to - 1) / SIGN));
      expect(Math.floor(x.from / NAK) + 1, `row ${x.row} nakshatra`).toBe(x.nak);
      expect(Math.floor((x.to - 1) / NAK) + 1, `row ${x.row} nakshatra`).toBe(x.nak);
    }
    expect(at).toBe(1_296_000);
  });

  it('is cut six times, at 30, 90, 150, 210, 270 and 330 degrees, in Krittika, Punarvasu, Uttara Phalguni, Vishakha, Uttara Ashadha and Purva Bhadrapada (rows 22/23, 62/63, 105/106, 145/146, 188/189, 228/229)', () => {
    const r = rows();
    const cut = r.filter((x) => x.whole !== null).map((x) => x.row);
    expect(cut).toEqual([22, 23, 62, 63, 105, 106, 145, 146, 188, 189, 228, 229]);
    const cuts: [number, number, number, string][] = [
      // [degrees of the cut, first row of the pair, nakshatra, sub lord]
      [30, 22, 3, 'rahu'],
      [90, 62, 7, 'moon'],
      [150, 105, 12, 'rahu'],
      [210, 145, 16, 'moon'],
      [270, 188, 21, 'rahu'],
      [330, 228, 25, 'moon'],
    ];
    for (const [deg, first, nak, sub] of cuts) {
      const a = r[first - 1] as KpPart;
      const b = r[first] as KpPart;
      expect(a.to, `${deg}`).toBe(deg * 3600);
      expect(b.from, `${deg}`).toBe(deg * 3600);
      expect([a.nak, b.nak, a.sub, b.sub], `${deg}`).toEqual([nak, nak, sub, sub]);
      expect(a.whole, `${deg}`).toEqual(b.whole);
      expect(a.whole?.[0], `${deg}`).toBe(a.from); // the two pieces together are the whole sub part
      expect(b.whole?.[1], `${deg}`).toBe(b.to);
    }
    // the first cut, row 22/23: the Rahu sub part of Krittika is 7,200 arcseconds from 105,200 and the boundary cuts it at 108,000
    expect(r[21]).toEqual({
      row: 22,
      from: 105_200,
      to: 108_000,
      nak: 3,
      sub: 'rahu',
      whole: [105_200, 112_400],
    });
    expect(r[22]).toEqual({
      row: 23,
      from: 108_000,
      to: 112_400,
      nak: 3,
      sub: 'rahu',
      whole: [105_200, 112_400],
    });
  });

  it('is cut nowhere else: 60, 180 and 300 degrees end a Saturn sub part (rows 41, 124, 207) and 0, 120 and 240 start a nakshatra', () => {
    const r = rows();
    for (const deg of [60, 180, 300]) {
      const next = r.findIndex((x) => x.from === deg * 3600);
      expect(next, `${deg}`).toBeGreaterThan(0);
      expect(r[next - 1]?.sub, `${deg}`).toBe('saturn');
      expect(r[next]?.whole, `${deg}`).toBeNull();
    }
    expect([r[40]?.to, r[123]?.to, r[206]?.to]).toEqual([216_000, 648_000, 1_080_000]);
    for (const deg of [0, 120, 240]) expect(r.some((x) => x.from === deg * 3600)).toBe(true);
  });

  it('gives every unsplit row the span 48,000 x years / 120 of its lord', () => {
    for (const x of rows().filter((y) => y.whole === null))
      expect(x.to - x.from, `row ${x.row}`).toBe((NAK * years(x.sub)) / 120);
  });

  it('gives each sub lord rows totalling 27 x 400 x its years, and the Sun and Jupiter 30 rows as star lords, the others 27', () => {
    const total: Record<string, number> = {};
    const star: Record<string, number> = {};
    for (const x of rows()) {
      total[x.sub] = (total[x.sub] ?? 0) + x.to - x.from;
      const s = ring()[(x.nak - 1) % 9]?.id ?? '';
      star[s] = (star[s] ?? 0) + 1;
    }
    expect(total).toEqual({
      ketu: 75_600,
      venus: 216_000,
      sun: 64_800,
      moon: 108_000,
      mars: 75_600,
      rahu: 194_400,
      jupiter: 172_800,
      saturn: 205_200,
      mercury: 183_600,
    });
    for (const l of ring()) expect(total[l.id], l.id).toBe(27 * 400 * l.years);
    expect(star).toEqual({
      ketu: 27,
      venus: 27,
      sun: 30,
      moon: 27,
      mars: 27,
      rahu: 27,
      jupiter: 30,
      saturn: 27,
      mercury: 27,
    });
  });

  it('has 243 sub parts and 2,187 sub-sub boundaries that are whole thirds of an arcsecond, 1,080 of them not whole arcseconds', () => {
    const wholes = new Map<string, { a: number; b: number; sub: string }>();
    for (const x of rows()) {
      const [a, b] = x.whole ?? [x.from, x.to];
      wholes.set(`${a}/${b}`, { a, b, sub: x.sub });
    }
    expect(wholes.size).toBe(243);
    let boundaries = 0;
    let notWhole = 0;
    for (const { a, b, sub } of wholes.values()) {
      const start = ring().findIndex((l) => l.id === sub);
      let cumulative = 0;
      let last = 0;
      for (let i = 0; i < 9; i++) {
        cumulative += ring()[(start + i) % 9]?.years ?? 0;
        // the end of a part, in thirds: 3a + 10 x y x (the years so far); an integer for every part
        const ticks = 3 * a + 10 * years(sub) * cumulative;
        boundaries++;
        if (ticks % 3 !== 0) notWhole++;
        last = ticks;
      }
      expect(last, `${a}/${b}`).toBe(3 * b);
    }
    expect([boundaries, notWhole]).toEqual([2187, 1080]);
  });

  it('names no word of value outside the source notes, none of significator or ruling, and no 会 in a name (P2)', () => {
    const words =
      /auspicious|inauspicious|lucky|benefic|malefic|strong|weak|\bgood\b|\bbad\b|\bharm|danger|evil|significator|ruling|吉|凶/i;
    const strip = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(strip)
        : v && typeof v === 'object'
          ? Object.fromEntries(
              Object.entries(v)
                .filter(([k]) => k !== 'source')
                .map(([k, x]) => [k, strip(x)]),
            )
          : v;
    const text = JSON.stringify(strip(kpFiles()));
    expect(text).not.toMatch(words);
    expect(text).not.toContain('会');
  });

  it('is the same hash for the same files whatever the order of the keys, and another for an edited number', () => {
    const a = parseKpData(kpFiles()).data?.hash;
    expect(parseKpData(Object.fromEntries(Object.entries(kpFiles()).reverse())).data?.hash).toBe(a);
    const d = clone();
    expect(parseKpData(d).data?.hash).toBe(a);
    table(file(d, 'table').doc).rows[0].to = 2801;
    expect(parseKpData(d).data?.hash).not.toBe(a);
  });
});

describe('every note of the draft is a note: at most 600 characters', () => {
  it('has a source note of 600 characters or fewer on every table and school', () => {
    for (const [name, text] of Object.entries(KP_YAML)) {
      for (const m of text.matchAll(/^\s+source: "(.*)"$/gm))
        expect((m[1] ?? '').length, name).toBeLessThanOrEqual(600);
    }
  });
});

describe('the real folder packages/packs/methods/kp-default equals the embedded draft (the same documents; comments and header lines aside)', () => {
  const folder = (name: string) => join(BUILTIN('kp-default'), name);
  it('is the adapter `kp`, with the id `kp-default` for its built-in, and another pack of the adapter is not the default', () => {
    expect(BUILTIN_ADAPTERS).toContain('kp');
    expect(BUILTIN_PACK_ID.kp).toBe('kp-default');
    const pack = { id: 'kp-default', adapter: 'kp', enabled: true, version: '1.0.0' };
    const mine = { id: 'my-kp', adapter: 'kp', enabled: true, version: '1.0.0' };
    expect(defaultMethodPack([mine, pack], 'kp')).toBe(pack);
    expect(activeMethodPack([mine, pack], 'kp', { kp: 'my-kp' })).toBe(mine);
  });
  it('holds the six files with the content of status section 6, and an ATTRIBUTION.md', () => {
    for (const name of Object.keys(KP_YAML))
      expect(parse(readFileSync(folder(`${name}.yaml`), 'utf8')), name).toEqual(
        parse(KP_YAML[name] as string),
      );
    expect(readFileSync(folder('ATTRIBUTION.md'), 'utf8').length).toBeGreaterThan(200);
  });
  it('loads through the user-pack path with no error and no warning, and parses to the same tables, orders and numbers', async () => {
    const r = await loadChartPack(BUILTIN('kp-default'));
    expect(r.warnings).toEqual([]);
    expect(r.ref).toBe('kp-default@1.0.0');
    expect(hasKpData(r.data)).toBe(true);
    const real = parseKpData(r.data);
    expect(real.problems).toEqual([]);
    expect(real.warnings).toEqual([]);
    expect(real.data).toEqual(data);
  });
  it('is installed with no error and no warning as it is', async () => {
    const r = parsePack(await readPackDir(BUILTIN('kp-default')));
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([]);
  });
});

describe('a bad pack is refused when it is installed (SCHEMA), through the pack loader', () => {
  const edit = async (name: string, from: string, to: string) => {
    const files = new Map(await readPackDir(BUILTIN('kp-default')));
    const key = [...files.keys()].find((k) => k.endsWith(name)) ?? '';
    const text = new TextDecoder().decode(files.get(key));
    expect(text, `${name} holds ${from}`).toContain(from);
    files.set(key, new TextEncoder().encode(text.replace(from, to)));
    return parsePack(files);
  };
  it('a ring whose years do not total, a table that is not the circle, a row that does not start where the one before ends, a school that names a missing table', async () => {
    for (const [name, from, to, message] of [
      ['proportions.yaml', 'total_years: 120', 'total_years: 119', 'must total `total_years`'],
      ['table.yaml', 'total: 1296000', 'total: 1296001', '`total` 1296000'],
      [
        'table.yaml',
        'from: 2800, to: 10800',
        'from: 2801, to: 10800',
        'row 2 does not start where',
      ],
      ['schools.yaml', 'table: default', 'table: nowhere', 'does not define'],
    ] as const) {
      const r = await edit(name, from, to);
      expect(r.ok, name).toBe(false);
      if (!r.ok) {
        expect(
          r.errors.map((e) => e.code),
          name,
        ).toContain('SCHEMA');
        expect(r.errors.map((e) => e.message).join(' | '), name).toContain(message);
      }
    }
  });
});

describe('hostile and invalid packs are refused with a reason', () => {
  it('a reserved key anywhere', () => {
    for (const k of ['__proto__', 'constructor', 'prototype']) {
      const d = clone();
      d[file(d, 'signs').key] = JSON.parse(`{"tables":{"default":{"signs":[],"${k}":{"x":1}}}}`);
      const r = parseKpData(d);
      expect(r.problems.map((p) => p.message).join(' | '), k).toContain('reserved key');
      expect(r.data, k).toBeNull();
    }
  });
  it('an oversized table (more than 200,000 values)', () => {
    const d = clone();
    table(file(d, 'signs').doc).extra = Array.from({ length: 200_001 }, () => 0);
    expect(
      parseKpData(d)
        .problems.map((p) => p.message)
        .join(' | '),
    ).toContain('too large');
  });
  it('more than 60 tables or 60 schools', () => {
    expect(
      problems('table', (d) => {
        for (let i = 0; i < 61; i++) d.tables[`t${i}`] = structuredClone(table(d));
      }),
    ).toContain('more than 60');
    expect(
      problems('schools', (d) => {
        for (let i = 0; i < 61; i++) d.schools[`s${i}`] = structuredClone(d.schools.default);
      }),
    ).toContain('more than 60');
  });
  it('an id that is not [a-z][a-z0-9-]{0,39}', () => {
    for (const id of ['Bad', '1x', 'a_b', 'a b', 'x'.repeat(41), ''])
      for (const name of ['signs', 'nakshatras', 'proportions', 'table'])
        expect(
          problems(name, (d) => {
            d.tables[id] = structuredClone(table(d));
          }),
          `${name} ${id}`,
        ).toContain('not a valid id');
    expect(problems('signs', (d) => (table(d).signs[0].id = 'Mesha'))).toContain('signs');
    expect(problems('proportions', (d) => (table(d).lords[0].id = 'Ketu'))).toContain('lords');
    expect(problems('signs', (d) => (table(d).signs[0].lord = 'Mars'))).toContain('signs');
    expect(problems('table', (d) => (table(d).rows[0].sub = 'Ketu'))).toContain('`sub`');
  });
  it('a missing file, or two files of one name', () => {
    for (const name of ['schools', 'signs', 'nakshatras', 'proportions', 'table']) {
      const d = clone();
      delete d[file(d, name).key];
      const r = parseKpData(d);
      expect(r.data, name).toBeNull();
      expect(r.problems.map((p) => p.message).join(' | '), name).toContain(`no \`${name}.yaml\``);
    }
    const d = clone();
    d['./extra/signs.yaml'] = structuredClone(file(d, 'signs').doc);
    expect(
      parseKpData(d)
        .problems.map((p) => p.message)
        .join(' | '),
    ).toContain('Two data files are named `signs`');
  });
  it('a file that holds no tables, or a table that is not a mapping, or two tables and no `default`', () => {
    expect(problems('signs', (d) => (d.tables = {}))).toContain('`tables` defines nothing');
    expect(problems('proportions', (d) => (d.tables = []))).toContain('must be a mapping of ids');
    expect(problems('table', (d) => (d.tables.default = 'x'))).toContain('must be a mapping');
    expect(
      problems('signs', (d) => {
        d.tables.other = structuredClone(table(d));
        d.tables.another = structuredClone(table(d));
        delete d.tables.default;
      }),
    ).toContain('one table');
  });

  it('signs.yaml: not twelve signs, a repeated id, an unknown key, a spelling with a digit, a lord outside the ring', () => {
    expect(problems('signs', (d) => table(d).signs.pop())).toContain('12 different signs');
    expect(problems('signs', (d) => (table(d).signs[1].id = 'mesha'))).toContain(
      '12 different signs',
    );
    expect(problems('signs', (d) => (table(d).signs[1].extra = 1))).toContain('12 different signs');
    expect(problems('signs', (d) => (table(d).signs[1].latin = 'Vrishabha2'))).toContain(
      '12 different signs',
    );
    expect(problems('signs', (d) => delete table(d).signs[1].lord)).toContain('12 different signs');
    expect(problems('signs', (d) => (table(d).signs = 'x'))).toContain('12 different signs');
    expect(problems('signs', (d) => (table(d).signs[0].lord = 'pluto'))).toContain(
      'lord of a sign',
    );
  });
  it('nakshatras.yaml: a count the code does not read, 26 names, a repeated name', () => {
    expect(problems('nakshatras', (d) => (table(d).count = 28))).toContain('`count` must be 27');
    expect(problems('nakshatras', (d) => table(d).nakshatras.pop())).toContain('27 different');
    expect(problems('nakshatras', (d) => (table(d).nakshatras[1].id = 'ashvini'))).toContain(
      '27 different',
    );
  });
  it('proportions.yaml: years that do not total, a first lord outside the ring, a repeated lord, a lord of no or fractional years', () => {
    expect(problems('proportions', (d) => (table(d).total_years = 119))).toContain('must total');
    expect(problems('proportions', (d) => (table(d).lords[0].years = 8))).toContain('must total');
    expect(problems('proportions', (d) => (table(d).first_star_lord = 9))).toContain(
      'first_star_lord',
    );
    expect(problems('proportions', (d) => (table(d).first_star_lord = -1))).toContain(
      'first_star_lord',
    );
    expect(problems('proportions', (d) => (table(d).first_star_lord = 0.5))).toContain(
      'first_star_lord',
    );
    expect(problems('proportions', (d) => (table(d).lords[1].id = 'ketu'))).toContain('lords');
    expect(problems('proportions', (d) => (table(d).lords[0].years = 0))).toContain('lords');
    expect(problems('proportions', (d) => (table(d).lords[0].years = 7.5))).toContain('lords');
    expect(problems('proportions', (d) => (table(d).lords[0].years = '7'))).toContain('lords');
    expect(problems('proportions', (d) => (table(d).lords[0].extra = 1))).toContain('lords');
    expect(problems('proportions', (d) => (table(d).lords = []))).toContain('lords');
  });
  it('table.yaml: a unit or a total the code does not read, no rows, more than 1000 rows, a row that is not a mapping or has a key the format does not know', () => {
    expect(problems('table', (d) => (table(d).total = 1_296_001))).toContain('`total`');
    expect(problems('table', (d) => (table(d).unit = 'degree'))).toContain('`unit`');
    expect(problems('table', (d) => (table(d).rows = []))).toContain('1 to 1000 rows');
    expect(problems('table', (d) => (table(d).rows = 'x'))).toContain('1 to 1000 rows');
    expect(
      editRows((r) => r.push(...Array.from({ length: 800 }, () => structuredClone(r[0])))),
    ).toContain('1 to 1000');
    expect(editRows((r) => (r[3] = 'x'))).toContain('row 4 is not a row');
    expect(editRows((r) => (r[3].extra = 1))).toContain('row 4 is not a row');
  });
  it('table.yaml: a row list that does not start at 0, leaves a gap, overlaps, runs backwards or does not end at the circle', () => {
    expect(editRows((r) => r.shift())).toContain('row 1 does not start where');
    expect(
      problems('table', (d) => {
        table(d).rows[5].from += 1;
      }),
    ).toContain('row 6 does not start where');
    expect(editRows((r) => (r[5].to -= 10))).toContain('row 7 does not start where');
    expect(editRows((r) => (r[5].from = r[5].to))).toContain('row 6');
    expect(editRows((r) => r.pop())).toContain('must end at 1296000');
    expect(editRows((r) => (r[248].to += 1))).toContain('row 249');
    expect(editRows((r) => (r[3].from = 1.5))).toContain('row 4');
    expect(editRows((r) => (r[3].from = '13200'))).toContain('row 4');
  });
  it('table.yaml: a row number that is not its place, a `nak` outside 1 to 27, a `nak` that does not match the row, a row across a nakshatra or a sign', () => {
    expect(problems('table', (d) => (table(d).rows[3].row = 9))).toContain(
      'row 4 has a `row` number',
    );
    expect(editRows((r) => (r[3].nak = 0))).toContain('row 4 has a `nak` outside 1 to 27');
    expect(editRows((r) => (r[3].nak = 28))).toContain('row 4 has a `nak` outside 1 to 27');
    expect(editRows((r) => (r[3].nak = 2))).toContain('row 4 is not inside the nakshatra');
    // rows 8 and 9 merged: one row from 33,600 to 48,000 is fine; rows 9 and 10 merged would cross a nakshatra
    expect(
      editRows((r) => {
        (r[8] as Doc).to = (r[9] as Doc).to;
        r.splice(9, 1);
      }),
    ).toContain('is not inside the nakshatra');
    // rows 22 and 23 merged cross the boundary at 30 degrees
    expect(
      editRows((r) => {
        (r[21] as Doc).to = (r[22] as Doc).to;
        r.splice(22, 1);
      }),
    ).toContain('crosses the boundary of a sign');
  });
  it('table.yaml: a `sub` that is not in the ring, a `whole` that does not hold its row, is not two numbers or leaves its nakshatra', () => {
    expect(editRows((r) => (r[3].sub = 'pluto'))).toContain('`sub` that is not a lord of the ring');
    expect(editRows((r) => (r[3].sub = 7))).toContain('`sub`');
    expect(editRows((r) => (r[21].whole = [105_200, 108_000]))).toBe(''); // a whole equal to its row is no cut, and is accepted
    expect(editRows((r) => (r[21].whole = [105_201, 112_400]))).toContain('does not hold the row');
    expect(editRows((r) => (r[21].whole = [105_200, 107_999]))).toContain('does not hold the row');
    expect(editRows((r) => (r[21].whole = [105_200]))).toContain(
      '`whole` that is not `[start, end]`',
    );
    expect(editRows((r) => (r[21].whole = 'x'))).toContain('`whole` that is not `[start, end]`');
    expect(editRows((r) => (r[21].whole = [1.5, 112_400]))).toContain(
      '`whole` that is not `[start, end]`',
    );
    expect(editRows((r) => (r[21].whole = [95_999, 112_400]))).toContain('leaves its nakshatra');
    expect(editRows((r) => (r[21].whole = [105_200, 144_001]))).toContain('leaves its nakshatra');
  });
  it('schools.yaml: a school that names a table the pack lacks, or none, `default` that is not a school, and a file with no school', () => {
    expect(problems('schools', (d) => (d.schools.default.table = 'nowhere'))).toContain(
      'does not define',
    );
    expect(problems('schools', (d) => (d.schools.default.table = '__proto__'))).toContain(
      'does not define',
    );
    expect(problems('schools', (d) => delete d.schools.default.table)).toContain(
      'must name a table',
    );
    expect(problems('schools', (d) => (d.default = 'nowhere'))).toContain('must name a school');
    expect(
      problems('schools', (d) => {
        d.schools = {};
        delete d.default;
      }),
    ).toContain('defines no school');
  });
});
