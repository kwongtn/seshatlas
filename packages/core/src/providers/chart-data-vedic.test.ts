// Chart-data packs for the Vedic provider (SPEC §12.8, §12.13, MM.5a): the draft pack of the status file through the user-pack
// path, every check of status 6.9, the hostile-input refusals, a school that names its tables, and the real folder held
// equal to the draft apart from the notes. A table that is wrong but valid cannot be caught by a parser, which is why the
// counts and the regenerated rows below are pinned.
import { beforeAll, describe, expect, it } from 'vitest';
import { activeMethodPack, BUILTIN_PACK_ID, defaultMethodPack } from '../methods/pack-choice.js';
import { readPackDir } from '../node.js';
import { BUILTIN_ADAPTERS } from '../packs/context.js';
import { parsePack } from '../packs/pack.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';
import {
  hasVedicData,
  parseVedicData,
  type VedicChartData,
  vedicDataIssues,
} from './chart-data-vedic.js';
import { vedicFiles } from './vedic-test-util.js';

// biome-ignore lint/suspicious/noExplicitAny: the tests edit arbitrary YAML documents
type Doc = Record<string, any>;
type Docs = Record<string, Doc>;
const clone = (): Docs => structuredClone(vedicFiles());
const file = (d: Docs, name: string) => {
  const k = Object.keys(d).find((x) => x.endsWith(`/${name}.yaml`)) ?? '';
  return { key: k, doc: d[k] as Doc };
};
/** Apply `edit` to one file of a copy of the draft pack and return the parser's problem messages. */
function problems(name: string, edit: (doc: Doc) => void): string {
  const d = clone();
  edit(file(d, name).doc);
  return parseVedicData(d)
    .problems.map((p) => p.message)
    .join(' | ');
}
const table = (d: Doc, id = 'default') => d.tables[id];
let data: VedicChartData;
beforeAll(() => {
  data = parseVedicData(vedicFiles()).data as VedicChartData;
});

describe('the draft pack of the status file (embedded; computed, not a published value)', () => {
  it('parses with no problem and no warning, with the four schools of SPEC 12.13 and `default` the default', () => {
    const r = parseVedicData(vedicFiles());
    expect(r.problems).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(vedicDataIssues(vedicFiles())).toEqual({ problems: [], warnings: [] });
    expect(r.data?.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(r.data?.schools.map((s) => s.id)).toEqual([
      'default',
      'yogini',
      'sign-wide',
      'surya-siddhanta-karana',
    ]);
    expect(r.data?.default_school).toBe('default');
  });

  it('is the adapter `vedic`, with the id `vedic-default` for its built-in, and another adapter’s data is not its own', () => {
    expect(BUILTIN_ADAPTERS).toContain('vedic');
    expect(BUILTIN_PACK_ID.vedic).toBe('vedic-default');
    const pack = { id: 'vedic-default', adapter: 'vedic', enabled: true, version: '1.0.0' };
    const mine = { id: 'my-vedic', adapter: 'vedic', enabled: true, version: '1.0.0' };
    expect(defaultMethodPack([mine, pack], 'vedic')).toBe(pack);
    expect(activeMethodPack([mine, pack], 'vedic', { vedic: 'my-vedic' })).toBe(mine);
    expect(hasVedicData({ './months.yaml': {} })).toBe(false);
    // the Western pack ships `year-lengths.yaml` and every pack ships `schools.yaml`: neither is this adapter's mark
    expect(hasVedicData({ './year-lengths.yaml': {}, './schools.yaml': {} })).toBe(false);
    expect(hasVedicData({ './dasha.yaml': {} })).toBe(true);
  });

  it('rashi.yaml: 12 distinct ids in the order Mesha to Meena', () => {
    expect(data.rashi.rashis.map((r) => r.id)).toEqual([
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
  });

  it('nakshatras.yaml: 27 distinct ids, Ashvini first, Purva Phalguni eleventh, Revati last', () => {
    const n = data.nakshatras.nakshatras;
    expect(n).toHaveLength(27);
    expect(new Set(n.map((x) => x.id)).size).toBe(27);
    expect(n[0]?.id).toBe('ashvini');
    expect(n[10]?.id).toBe('purva-phalguni');
    expect(n[10]?.latin).toBe('Purva Phalguni');
    expect(n[26]?.id).toBe('revati');
  });

  it('dasha.yaml: the Vimshottari years are 7, 20, 6, 10, 7, 18, 16, 19, 17 in the order Ketu to Mercury and total 120', () => {
    const v = data.dasha.vimshottari;
    expect(v?.lords.map((l) => l.id)).toEqual([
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
    expect(v?.lords.map((l) => l.years)).toEqual([7, 20, 6, 10, 7, 18, 16, 19, 17]);
    expect(v?.lords.reduce((s, l) => s + l.years, 0)).toBe(120);
    expect(v?.total_years).toBe(120);
  });
  it('dasha.yaml: the ring gives the lord of each of the 27 nakshatras (27 of 27, listed by hand)', () => {
    const v = data.dasha.vimshottari;
    const by = ['ketu', 'venus', 'sun', 'moon', 'mars', 'rahu', 'jupiter', 'saturn', 'mercury'];
    for (let n = 1; n <= 27; n++)
      expect(v?.lords[((v?.first_nakshatra_lord ?? 0) + n - 1) % 9]?.id, `nakshatra ${n}`).toBe(
        by[(n - 1) % 9],
      );
  });
  it('dasha.yaml: Yogini years are 1 to 8, total 36, and each yogini names its graha', () => {
    const y = data.dasha.yogini;
    expect(y?.lords.map((l) => l.years)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(y?.total_years).toBe(36);
    expect(y?.lords.map((l) => l.graha)).toEqual([
      'moon',
      'sun',
      'jupiter',
      'mars',
      'mercury',
      'saturn',
      'venus',
      'rahu',
    ]);
  });

  it('dignities.yaml: each graha has one exaltation sign (Aries, Taurus, Capricorn, Virgo, Cancer, Pisces, Libra for Sun to Saturn) and falls in the seventh from it', () => {
    const exalt = {
      sun: 1,
      moon: 2,
      mars: 10,
      mercury: 6,
      jupiter: 4,
      venus: 12,
      saturn: 7,
    } as const;
    for (const id of ['bphs-degrees', 'sign-wide']) {
      const rows = data.dignities[id]?.rows ?? [];
      for (const [g, sign] of Object.entries(exalt)) {
        const ex = new Set(
          rows.filter((r) => r.graha === g && r.name === 'exalted').map((r) => r.sign),
        );
        const fall = new Set(
          rows.filter((r) => r.graha === g && r.name === 'debilitated').map((r) => r.sign),
        );
        expect([...ex], `${id} ${g}`).toEqual([sign]);
        expect([...fall], `${id} ${g}`).toEqual([((sign + 5) % 12) + 1]);
      }
    }
  });
  it('dignities.yaml: the own rows give each sign one classical lord (12 signs by degrees, 11 by the whole sign where Virgo is Mercury’s exaltation)', () => {
    const lordsOf = (id: string) => {
      const m = new Map<number, Set<string>>();
      for (const r of data.dignities[id]?.rows ?? [])
        if (r.name === 'own') m.set(r.sign, (m.get(r.sign) ?? new Set()).add(r.graha));
      return m;
    };
    for (const id of ['bphs-degrees', 'sign-wide'])
      for (const s of lordsOf(id).values()) expect(s.size).toBe(1);
    expect(lordsOf('bphs-degrees').size).toBe(12);
    expect(lordsOf('sign-wide').size).toBe(11);
    expect(lordsOf('sign-wide').has(6)).toBe(false);
    expect([...(lordsOf('bphs-degrees').get(8) ?? [])]).toEqual(['mars']);
  });
  it('dignities.yaml: by degrees no two rows of a graha overlap and every sign a graha has rows in is covered from 0 to 30 without a gap', () => {
    const rows = data.dignities['bphs-degrees']?.rows ?? [];
    const keys = new Set(rows.map((r) => `${r.graha}/${r.sign}`));
    for (const k of keys) {
      const mine = rows.filter((r) => `${r.graha}/${r.sign}` === k).sort((a, b) => a.from - b.from);
      let at = 0;
      for (const r of mine) {
        expect(r.from, k).toBe(at);
        at = r.to;
      }
      expect(at, k).toBe(30);
    }
  });
  it('dignities.yaml: no row for Rahu or Ketu, 33 rows by degrees and 30 by the whole sign', () => {
    for (const id of ['bphs-degrees', 'sign-wide'])
      expect(
        (data.dignities[id]?.rows ?? []).filter((r) => r.graha === 'rahu' || r.graha === 'ketu'),
      ).toEqual([]);
    expect(data.dignities['bphs-degrees']?.rows).toHaveLength(33);
    expect(data.dignities['sign-wide']?.rows).toHaveLength(30);
  });

  it('year-lengths.yaml: 4 rows with distinct ids and exactly one default (sidereal 365.256364), days from 300 to 400', () => {
    expect(data.year_lengths.map((y) => y.id)).toEqual([
      'sidereal',
      'julian',
      'tropical',
      'savana',
    ]);
    expect(data.year_lengths.map((y) => y.days)).toEqual([365.256364, 365.25, 365.2422, 360]);
    expect(data.year_lengths.filter((y) => y.default).map((y) => y.id)).toEqual(['sidereal']);
  });

  it('panchang.yaml: 14 tithi names and the two last, 27 distinct yoga names (6 Atiganda, 10 Ganda, 22 Sadhya, 27 Vaidhriti)', () => {
    const p = data.panchang;
    expect(p.tithi.names).toHaveLength(14);
    expect(p.tithi.last).toEqual({ shukla: 'purnima', krishna: 'amavasya' });
    expect(p.tithi.pakshas).toEqual(['shukla', 'krishna']);
    expect(new Set(p.yoga.names).size).toBe(27);
    expect([6, 10, 22, 27].map((n) => p.yoga.names[n - 1])).toEqual([
      'atiganda',
      'ganda',
      'sadhya',
      'vaidhriti',
    ]);
  });
  it('panchang.yaml: the weekdays have the seven lords in order, the hora cycle runs down from Saturn, and every vara lord is in it', () => {
    const p = data.panchang;
    expect(p.vara.days.map((d) => d.lord)).toEqual([
      'sun',
      'moon',
      'mars',
      'mercury',
      'jupiter',
      'venus',
      'saturn',
    ]);
    expect(p.vara.days.map((d) => d.latin)).toEqual([
      'Ravi',
      'Soma',
      'Mangala',
      'Budha',
      'Guru',
      'Shukra',
      'Shani',
    ]);
    expect(p.hora.cycle).toEqual(['saturn', 'jupiter', 'mars', 'sun', 'venus', 'mercury', 'moon']);
  });
  it('panchang.yaml: the day parts are Rahu Kaal 8, 2, 7, 5, 6, 4, 3; Gulika 7, 6, 5, 4, 3, 2, 1; Yamaganda 5, 4, 3, 2, 1, 7, 6', () => {
    expect(data.panchang.dayParts.rows.map((r) => [r.id, r.part])).toEqual([
      ['rahu-kaal', [8, 2, 7, 5, 6, 4, 3]],
      ['gulika', [7, 6, 5, 4, 3, 2, 1]],
      ['yamaganda', [5, 4, 3, 2, 1, 7, 6]],
    ]);
  });
  it('panchang.yaml: the two karana tables name each movable name 8 times and each fixed name once, and differ at 59 and 60 only', () => {
    expect(Object.keys(data.panchang.karana).sort()).toEqual([
      'karana-surya-siddhanta',
      'karana-western-india',
    ]);
    for (const t of Object.values(data.panchang.karana)) {
      expect(t.movable).toHaveLength(7);
      expect(t.fixed.map((f) => f.at)).toEqual([1, 58, 59, 60]);
    }
    const fixed = (id: string) =>
      Object.fromEntries((data.panchang.karana[id]?.fixed ?? []).map((f) => [f.at, f.id]));
    expect(fixed('karana-western-india')).toEqual({
      1: 'kimstughna',
      58: 'shakuni',
      59: 'chatushpada',
      60: 'naga',
    });
    expect(fixed('karana-surya-siddhanta')).toEqual({
      1: 'kimstughna',
      58: 'shakuni',
      59: 'naga',
      60: 'chatushpada',
    });
  });
  it('panchang.yaml: choghadiya has two cycles of seven names, the openers 0 to 6, and a spelling for every name', () => {
    const c = data.panchang.choghadiya;
    expect(c.day.cycle).toEqual(['udveg', 'chal', 'labh', 'amrit', 'kaal', 'shubh', 'rog']);
    expect(c.day.opener).toEqual([0, 3, 6, 2, 5, 1, 4]);
    expect(c.night.cycle).toEqual(['shubh', 'amrit', 'chal', 'rog', 'kaal', 'labh', 'udveg']);
    expect(c.night.opener).toEqual([0, 2, 4, 6, 1, 3, 5]);
    expect(Object.keys(c.latin).sort()).toEqual([...c.day.cycle].sort());
  });

  it('schools.yaml: `default` exists, each table a school names exists, the convention `dasha_system` is the id of its dasha table and `day_begins` is sunrise', () => {
    for (const s of data.schools) {
      expect(data.dignities[s.dignities], s.id).toBeDefined();
      expect(data.panchang.karana[s.karana], s.id).toBeDefined();
      expect(data.dasha[s.dasha], s.id).toBeDefined();
      expect(s.conventions.dasha_system, s.id).toBe(s.dasha);
      expect(s.conventions.day_begins, s.id).toBe('sunrise');
    }
    const by = Object.fromEntries(data.schools.map((s) => [s.id, s]));
    expect(by.yogini?.dasha).toBe('yogini');
    expect(by['sign-wide']?.dignities).toBe('sign-wide');
    expect(by['surya-siddhanta-karana']?.karana).toBe('karana-surya-siddhanta');
    expect(by.default).toMatchObject({
      dignities: 'bphs-degrees',
      karana: 'karana-western-india',
      dasha: 'vimshottari',
    });
  });

  it('holds no word of value outside the source notes (P2) and no 会 in a name', () => {
    const words =
      /auspicious|inauspicious|lucky|benefic|malefic|strong|weak|\bgood\b|\bbad\b|\bharm|danger|evil|吉|凶/i;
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
    const text = JSON.stringify(strip(vedicFiles()));
    expect(text).not.toMatch(words);
    expect(text).not.toContain('会');
  });

  it('is the same hash for the same files whatever the order of the keys, and another for an edited number', () => {
    const a = parseVedicData(vedicFiles()).data?.hash;
    const reordered = Object.fromEntries(Object.entries(vedicFiles()).reverse());
    expect(parseVedicData(reordered).data?.hash).toBe(a);
    const d = clone();
    expect(parseVedicData(d).data?.hash).toBe(a);
    file(d, 'year-lengths').doc.year_lengths[3].days = 361;
    expect(parseVedicData(d).data?.hash).not.toBe(a);
  });
});

describe('the real folder packages/packs/methods/vedic-default equals the draft apart from the notes', () => {
  const bare = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(bare)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.entries(v)
              .filter(([k]) => !['source', 'name', 'names', 'description', 'hash'].includes(k))
              .map(([k, x]) => [k, bare(x)]),
          )
        : v;
  it('loads through the user-pack path with no error and no warning, and parses to the same tables, orders and numbers', async () => {
    const r = await loadChartPack(BUILTIN('vedic-default'));
    expect(r.warnings).toEqual([]);
    expect(r.ref).toBe('vedic-default@1.0.0');
    const real = parseVedicData(r.data);
    expect(real.problems).toEqual([]);
    expect(real.warnings).toEqual([]);
    expect(hasVedicData(r.data)).toBe(true);
    expect(bare(real.data)).toEqual(bare(data));
  });
});

describe('a bad pack is refused when it is installed (SCHEMA), through the pack loader', () => {
  const edit = async (name: string, from: string, to: string) => {
    const files = new Map(await readPackDir(BUILTIN('vedic-default')));
    const key = [...files.keys()].find((k) => k.endsWith(name)) ?? '';
    const text = new TextDecoder().decode(files.get(key));
    expect(text, `${name} holds ${from}`).toContain(from);
    files.set(key, new TextEncoder().encode(text.replace(from, to)));
    return parsePack(files);
  };
  it('a dasha ring whose years do not total the table, a school that names a missing table, a year length of 4000 days', async () => {
    for (const [name, from, to, message] of [
      ['dasha.yaml', 'total_years: 120', 'total_years: 119', 'must total `total_years`'],
      ['schools.yaml', 'karana: karana-western-india', 'karana: karana-nowhere', 'does not define'],
      ['year-lengths.yaml', 'days: 360', 'days: 4000', '300 to 400'],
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
  it('is installed with no error and no warning as it is', async () => {
    const r = parsePack(await readPackDir(BUILTIN('vedic-default')));
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([]);
  });
});

describe('hostile and invalid packs are refused with a reason', () => {
  it('a reserved key anywhere', () => {
    for (const k of ['__proto__', 'constructor', 'prototype']) {
      const d = clone();
      d[file(d, 'rashi').key] = JSON.parse(`{"tables":{"default":{"rashis":[],"${k}":{"x":1}}}}`);
      const r = parseVedicData(d);
      expect(r.problems.map((p) => p.message).join(' | '), k).toContain('reserved key');
      expect(r.data, k).toBeNull();
    }
  });
  it('an oversized table (more than 200,000 values)', () => {
    const d = clone();
    table(file(d, 'rashi').doc).extra = Array.from({ length: 200_001 }, () => 0);
    expect(
      parseVedicData(d)
        .problems.map((p) => p.message)
        .join(' | '),
    ).toContain('too large');
  });
  it('more than 60 tables or 60 schools', () => {
    expect(
      problems('rashi', (d) => {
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
      for (const [name, from] of [
        ['rashi', 'default'],
        ['nakshatras', 'default'],
        ['dignities', 'bphs-degrees'],
        ['dasha', 'vimshottari'],
        ['panchang', 'karana-western-india'],
      ] as const)
        expect(
          problems(name, (d) => {
            d.tables[id] = structuredClone(table(d, from));
          }),
          `${name} ${id}`,
        ).toContain('not a valid id');
    expect(problems('rashi', (d) => (table(d).rashis[0].id = 'Mesha'))).toContain('rashis');
    expect(problems('dasha', (d) => (table(d, 'vimshottari').lords[0].id = 'Ketu'))).toContain(
      'lords',
    );
    expect(problems('panchang', (d) => (table(d, 'tithi').names[0] = 'Pratipada'))).toContain(
      'tithi',
    );
  });
  it('a missing file, or two files of one name', () => {
    for (const name of [
      'rashi',
      'nakshatras',
      'dignities',
      'dasha',
      'year-lengths',
      'panchang',
      'schools',
    ]) {
      const d = clone();
      delete d[file(d, name).key];
      const r = parseVedicData(d);
      expect(r.data, name).toBeNull();
      expect(r.problems.map((p) => p.message).join(' | '), name).toContain(`no \`${name}.yaml\``);
    }
    const d = clone();
    d['./extra/rashi.yaml'] = structuredClone(file(d, 'rashi').doc);
    expect(
      parseVedicData(d)
        .problems.map((p) => p.message)
        .join(' | '),
    ).toContain('Two data files are named `rashi`');
  });
  it('a file that holds no tables, or a table that is not a mapping', () => {
    expect(problems('rashi', (d) => (d.tables = {}))).toContain('`tables` defines nothing');
    expect(problems('dasha', (d) => (d.tables = []))).toContain('must be a mapping of ids');
    expect(problems('dignities', (d) => (d.tables['bphs-degrees'] = 'x'))).toContain(
      'must be a mapping',
    );
  });
  it('a file of rashi or nakshatras with two tables and no `default`', () => {
    expect(
      problems('rashi', (d) => {
        d.tables.other = structuredClone(table(d));
        d.tables.another = structuredClone(table(d));
        delete d.tables.default;
      }),
    ).toContain('one table');
  });

  it('rashi.yaml: not twelve signs, a repeated id, an unknown key, a spelling with a digit', () => {
    expect(problems('rashi', (d) => table(d).rashis.pop())).toContain('12 different signs');
    expect(problems('rashi', (d) => (table(d).rashis[1].id = 'mesha'))).toContain(
      '12 different signs',
    );
    expect(problems('rashi', (d) => (table(d).rashis[1].extra = 1))).toContain(
      '12 different signs',
    );
    expect(problems('rashi', (d) => (table(d).rashis[1].latin = 'Vrishabha2'))).toContain(
      '12 different signs',
    );
    expect(problems('rashi', (d) => (table(d).rashis = 'x'))).toContain('12 different signs');
  });
  it('nakshatras.yaml: a count or a pada count the code does not read, 26 names, a repeated name', () => {
    expect(problems('nakshatras', (d) => (table(d).count = 28))).toContain('`count` must be 27');
    expect(problems('nakshatras', (d) => (table(d).padas = 3))).toContain('`padas` 4');
    expect(problems('nakshatras', (d) => table(d).nakshatras.pop())).toContain(
      '27 different nakshatras',
    );
    expect(problems('nakshatras', (d) => (table(d).nakshatras[2].id = 'ashvini'))).toContain(
      '27 different',
    );
  });
  it('dignities.yaml: a sign of 0 or 13, a range over 30 or empty or negative, an unknown graha or name, no rows, a stray key', () => {
    const row = (edit: (r: Doc) => void) =>
      problems('dignities', (d) => edit(table(d, 'bphs-degrees').rows[0]));
    for (const sign of [0, 13, 1.5, '1'])
      expect(
        row((r) => (r.sign = sign)),
        String(sign),
      ).toContain('rows');
    expect(row((r) => (r.to = 31))).toContain('0 <= from < to <= 30');
    expect(row((r) => (r.from = 30))).toContain('0 <= from < to <= 30');
    expect(row((r) => (r.from = -1))).toContain('0 <= from < to <= 30');
    expect(row((r) => (r.to = 0))).toContain('0 <= from < to <= 30');
    expect(row((r) => (r.graha = 'pluto'))).toContain('a graha of the nine');
    expect(row((r) => (r.name = 'strong'))).toContain('exalted, debilitated, moolatrikona, own');
    expect(row((r) => (r.extra = 1))).toContain('rows');
    expect(problems('dignities', (d) => (table(d, 'bphs-degrees').rows = []))).toContain(
      '1 to 200 rows',
    );
    expect(problems('dignities', (d) => (table(d, 'bphs-degrees').rows = 'x'))).toContain('rows');
    expect(
      problems('dignities', (d) => {
        table(d, 'bphs-degrees').rows = Array.from({ length: 201 }, () => ({
          graha: 'sun',
          sign: 1,
          from: 0,
          to: 30,
          name: 'own',
        }));
      }),
    ).toContain('1 to 200 rows');
  });
  it('dasha.yaml: years that do not total the table’s total (the 120 and the 36), a first lord outside the ring, a start the code does not know, a repeated lord, a lord of no years', () => {
    expect(problems('dasha', (d) => (table(d, 'vimshottari').lords[1].years = 21))).toContain(
      'must total `total_years`',
    );
    expect(problems('dasha', (d) => (table(d, 'yogini').lords[7].years = 7))).toContain(
      'must total `total_years`',
    );
    expect(problems('dasha', (d) => (table(d, 'vimshottari').total_years = 108))).toContain(
      'must total `total_years`',
    );
    for (const n of [9, -1, 0.5, '0'])
      expect(
        problems('dasha', (d) => (table(d, 'vimshottari').first_nakshatra_lord = n)),
        String(n),
      ).toContain('a position in the ring (0 to 8)');
    expect(problems('dasha', (d) => (table(d, 'vimshottari').sub_start = 'child'))).toContain(
      '`parent`',
    );
    expect(problems('dasha', (d) => (table(d, 'vimshottari').lords[1].id = 'ketu'))).toContain(
      'different lords',
    );
    expect(problems('dasha', (d) => (table(d, 'vimshottari').lords[0].years = 0))).toContain(
      'different lords',
    );
    expect(problems('dasha', (d) => (table(d, 'vimshottari').lords[0].graha = 'pluto'))).toContain(
      'different lords',
    );
    expect(problems('dasha', (d) => (table(d, 'vimshottari').lords = []))).toContain(
      'different lords',
    );
  });
  it('year-lengths.yaml: a length outside 300 to 400, two defaults, none, a repeated id, no list', () => {
    const yl = (edit: (rows: [Doc, Doc, Doc, Doc]) => void) =>
      problems('year-lengths', (d) => edit(d.year_lengths));
    expect(yl((r) => (r[0].days = 299))).toContain('300 to 400');
    expect(yl((r) => (r[0].days = 401))).toContain('300 to 400');
    expect(yl((r) => (r[0].days = '365'))).toContain('300 to 400');
    expect(yl((r) => (r[1].default = true))).toContain('Exactly one');
    expect(yl((r) => delete r[0].default)).toContain('Exactly one');
    expect(yl((r) => (r[1].id = 'sidereal'))).toContain('share an id');
    expect(yl((r) => (r[1].names = ''))).toContain('A year length row needs');
    expect(yl((r) => delete r[1].source)).toContain('A year length row needs');
    expect(problems('year-lengths', (d) => (d.year_lengths = []))).toContain('1 to 60 rows');
  });
  it('panchang.yaml: a table missing, a tithi with 13 names, a yoga with 26, a repeated name', () => {
    expect(problems('panchang', (d) => delete d.tables.tithi)).toContain('needs a table `tithi`');
    expect(problems('panchang', (d) => delete d.tables['day-parts'])).toContain(
      'needs a table `day-parts`',
    );
    expect(problems('panchang', (d) => table(d, 'tithi').names.pop())).toContain(
      '`tithi` is not valid',
    );
    expect(problems('panchang', (d) => (table(d, 'tithi').last.shukla = 'Bad'))).toContain(
      '`tithi` is not valid',
    );
    expect(problems('panchang', (d) => (table(d, 'tithi').pakshas = ['a', 'a']))).toContain(
      '`tithi` is not valid',
    );
    expect(problems('panchang', (d) => table(d, 'yoga').names.pop())).toContain(
      '`yoga` is not valid',
    );
    expect(
      problems('panchang', (d) => (table(d, 'yoga').names[1] = table(d, 'yoga').names[0])),
    ).toContain('`yoga` is not valid');
  });
  it('panchang.yaml: a karana table with a fixed karana outside 1 to 60 or listed twice, a name used twice, no movable names', () => {
    const k = (edit: (t: Doc) => void) =>
      problems('panchang', (d) => edit(table(d, 'karana-western-india')));
    expect(k((t) => (t.fixed[3].at = 61))).toContain('a karana table has');
    expect(k((t) => (t.fixed[3].at = 0))).toContain('a karana table has');
    expect(k((t) => (t.fixed[3].at = 59))).toContain('a karana table has');
    expect(k((t) => (t.fixed[3].id = 'bava'))).toContain('a karana table has');
    expect(k((t) => (t.movable[1] = t.movable[0]))).toContain('a karana table has');
    expect(k((t) => (t.movable = []))).toContain('a karana table has');
    expect(k((t) => (t.parts = 59))).toContain('a karana table has');
    expect(k((t) => (t.fixed = 'x'))).toContain('a karana table has');
    expect(
      problems('panchang', (d) => {
        for (const id of ['karana-western-india', 'karana-surya-siddhanta']) delete d.tables[id];
      }),
    ).toContain('at least one karana table');
  });
  it('panchang.yaml: a list of weekdays that is not seven long, a repeated lord, a lord that is not a graha', () => {
    const v = (edit: (t: Doc) => void) => problems('panchang', (d) => edit(table(d, 'vara')));
    expect(v((t) => t.days.pop())).toContain('`vara` is not valid');
    expect(v((t) => t.days.push(structuredClone(t.days[0])))).toContain('`vara` is not valid');
    expect(v((t) => (t.days[1].lord = 'sun'))).toContain('`vara` is not valid');
    expect(v((t) => (t.days[1].lord = 'pluto'))).toContain('`vara` is not valid');
    expect(v((t) => (t.days[1].latin = 'Soma2'))).toContain('`vara` is not valid');
  });
  it('panchang.yaml: a hora cycle that is not seven different grahas or lacks the lord of a weekday, and per_day or per_night that is not 12', () => {
    const h = (edit: (t: Doc) => void) => problems('panchang', (d) => edit(table(d, 'hora')));
    expect(h((t) => t.cycle.pop())).toContain('`hora` is not valid');
    expect(h((t) => (t.cycle[1] = t.cycle[0]))).toContain('`hora` is not valid');
    expect(h((t) => (t.per_day = 13))).toContain('`hora` is not valid');
    expect(h((t) => (t.per_night = 11))).toContain('`hora` is not valid');
    expect(h((t) => (t.cycle[0] = 'rahu'))).toContain('must hold the lord of every weekday');
  });
  it('panchang.yaml: a part of the day outside 1 to 8, a list that is not seven long, `parts` that is not 8', () => {
    const p = (edit: (t: Doc) => void) => problems('panchang', (d) => edit(table(d, 'day-parts')));
    expect(p((t) => (t.rows[0].part[0] = 9))).toContain('`day-parts` is not valid');
    expect(p((t) => (t.rows[0].part[0] = 0))).toContain('`day-parts` is not valid');
    expect(p((t) => t.rows[0].part.pop())).toContain('`day-parts` is not valid');
    expect(p((t) => (t.rows[1].id = 'rahu-kaal'))).toContain('`day-parts` is not valid');
    expect(p((t) => (t.parts = 7))).toContain('`day-parts` is not valid');
  });
  it('panchang.yaml: a choghadiya opener outside 0 to 6, a cycle that is not seven different names, a name with no spelling', () => {
    const c = (edit: (t: Doc) => void) => problems('panchang', (d) => edit(table(d, 'choghadiya')));
    expect(c((t) => (t.day.opener[0] = 7))).toContain('`choghadiya` is not valid');
    expect(c((t) => (t.night.opener[2] = -1))).toContain('`choghadiya` is not valid');
    expect(c((t) => t.day.opener.pop())).toContain('`choghadiya` is not valid');
    expect(c((t) => t.night.cycle.pop())).toContain('`choghadiya` is not valid');
    expect(c((t) => (t.day.cycle[1] = t.day.cycle[0]))).toContain('`choghadiya` is not valid');
    expect(c((t) => delete t.latin.rog)).toContain('`choghadiya` is not valid');
    expect(c((t) => (t.slots = 7))).toContain('`choghadiya` is not valid');
  });
  it('schools.yaml: a school that names a table the pack lacks (each kind), one of the wrong kind, a mismatched convention', () => {
    const s = (edit: (school: Doc) => void) => problems('schools', (d) => edit(d.schools.yogini));
    expect(s((x) => (x.dignities = 'missing'))).toContain(
      'names `missing`, which the pack does not define',
    );
    expect(s((x) => (x.karana = 'missing'))).toContain('names `missing`');
    expect(s((x) => (x.dasha = 'missing'))).toContain('names `missing`');
    expect(s((x) => delete x.dasha)).toContain('`yogini.dasha` must name a table');
    expect(s((x) => (x.karana = 'tithi'))).toContain('names `tithi`');
    expect(s((x) => (x.dignities = 'vimshottari'))).toContain('names `vimshottari`');
    expect(s((x) => (x.conventions.dasha_system = 'vimshottari'))).toContain(
      'the id of the school’s own dasha table'.replace('’', "'"),
    );
    expect(s((x) => (x.conventions.day_begins = 'sunset'))).toContain(
      'must be one of sunrise, midnight',
    );
    expect(s((x) => (x.conventions.other = 1))).toContain('a key the format does not know');
    expect(s((x) => (x.conventions = 'x'))).toContain('must be a mapping');
  });
  it('schools.yaml: `default` must name a school of the file, and a file with no school is refused', () => {
    expect(problems('schools', (d) => (d.default = 'missing'))).toContain('must name a school');
    expect(
      problems('schools', (d) => {
        d.schools = {};
        delete d.default;
      }),
    ).toContain('defines no school');
  });
});
