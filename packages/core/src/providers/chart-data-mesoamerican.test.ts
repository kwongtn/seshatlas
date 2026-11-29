// Chart-data packs for the Mesoamerican calendars (SPEC §12.8, §12.9): the built-in pack through the user-pack path,
// the hostile-input refusals, a school that names all six references, and the example of docs/CHART-DATA-PACKS.md.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { activeMethodPack, defaultMethodPack } from '../methods/pack-choice.js';
import { readPackDir } from '../node.js';
import { parsePack } from '../packs/pack.js';
import type { LoadedMethod } from '../packs/types.js';
import { zonedTimestamp } from '../time.js';
import {
  dreamspellRow,
  hasMesoamericanData,
  mesoamericanDataIssues,
  parseMesoamericanData,
} from './chart-data-mesoamerican.js';
import { BUILTIN, loadChartPack, REPO } from './chart-data-test-util.js';
import { mesoamericanFacts } from './mesoamerican.js';
import { dreamspellPositions, kinParts } from './mesoamerican-dreamspell.js';

// biome-ignore lint/suspicious/noExplicitAny: the tests edit arbitrary YAML documents
type Doc = Record<string, any>;
type Docs = Record<string, Record<string, unknown>>;
let base: Docs;
beforeAll(async () => {
  base = (await loadChartPack(BUILTIN('mesoamerican-default'))).data as Docs;
});
const clone = (): Docs => structuredClone(base);
const file = (d: Docs, name: string) => {
  const k = Object.keys(d).find((x) => x.endsWith(`${name}.yaml`)) ?? '';
  return { key: k, doc: d[k] as Doc };
};
/** Apply `edit` to one file of a copy of the built-in data and return the parser's problem messages. */
function problems(name: string, edit: (doc: Doc) => void): string[] {
  const d = clone();
  edit(file(d, name).doc);
  return parseMesoamericanData(d).problems.map((p) => p.message);
}
const first = (xs: string[]) => xs.join(' | ');

describe('the built-in pack mesoamerican-default', () => {
  it('loads through the user-pack path with no error and no warning, and parses', async () => {
    const r = await loadChartPack(BUILTIN('mesoamerican-default'));
    expect(r.warnings).toEqual([]);
    expect(r.ref).toBe('mesoamerican-default@1.0.0');
    const parsed = parseMesoamericanData(r.data);
    expect(parsed.problems).toEqual([]);
    expect(parsed.warnings).toEqual([]);
    expect(mesoamericanDataIssues(r.data)).toEqual({ problems: [], warnings: [] });
    const d = parsed.data;
    expect(d?.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(d?.day_signs.default?.maya).toHaveLength(20);
    expect(d?.day_signs.default?.nahuatl).toHaveLength(20);
    expect(d?.haab_months.default?.months).toHaveLength(19);
    expect(d?.haab_months.default?.months.reduce((n, m) => n + m.days, 0)).toBe(365);
    expect(d?.lords.maya?.lords.map((l) => l.key)).toEqual([
      'g1',
      'g2',
      'g3',
      'g4',
      'g5',
      'g6',
      'g7',
      'g8',
      'g9',
    ]);
    expect(Object.values(d?.correlations ?? {}).map((c) => c.jdn)).toEqual([
      584283, 584285, 584286,
    ]);
    expect(Object.keys(d?.aztec_alignments ?? {})).toEqual([
      'caso',
      'caso-1519',
      'follows-tzolkin',
    ]);
    expect(Object.values(d?.year_bearers ?? {}).map((b) => [b.offset])).toEqual([[0], [1], [2]]);
    expect(d?.schools.map((s) => s.id)).toEqual([
      'default',
      'thompson-584285',
      'martin-skidmore-584286',
      'akbal-set',
      'kan-set',
      'occult-same-tone', // ADR-0133: the two schools of R-3a4
      'traditional-names',
    ]);
    expect(d?.default_school).toBe('default');
  });

  it('every school names all six references, each one a table or row of the pack', () => {
    const d = parseMesoamericanData(base).data;
    for (const s of d?.schools ?? []) {
      expect(
        s.day_signs &&
          s.haab_months &&
          s.lords &&
          s.correlation &&
          s.aztec_alignment &&
          s.year_bearer,
      ).toBeTruthy();
      expect(d?.day_signs).toHaveProperty(s.day_signs);
      expect(d?.haab_months).toHaveProperty(s.haab_months);
      expect(d?.lords).toHaveProperty(s.lords);
      expect(d?.correlations).toHaveProperty(s.correlation);
      expect(d?.aztec_alignments).toHaveProperty(s.aztec_alignment);
      expect(d?.year_bearers).toHaveProperty(s.year_bearer);
    }
  });

  it('every table and row has a source note', () => {
    const d = parseMesoamericanData(base).data;
    for (const t of [
      ...Object.values(d?.day_signs ?? {}),
      ...Object.values(d?.haab_months ?? {}),
      ...Object.values(d?.lords ?? {}),
      ...Object.values(d?.correlations ?? {}),
      ...Object.values(d?.aztec_alignments ?? {}),
      ...Object.values(d?.year_bearers ?? {}),
    ])
      expect(t.source, t.id).toBeTruthy();
  });

  it('the hash follows the content, not the order of the keys', () => {
    const a = parseMesoamericanData(base).data?.hash;
    const reordered = Object.fromEntries(
      Object.entries(clone()).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).reverse())]),
    );
    expect(parseMesoamericanData(reordered).data?.hash).toBe(a);
    const d = clone();
    file(d, 'lords').doc.tables.maya.lords[0].name = 'H1';
    expect(parseMesoamericanData(d).data?.hash).not.toBe(a);
  });

  it('is the default method pack of the adapter, and a pack of another id coexists without taking its place', () => {
    const packs = [
      { id: 'my-meso', version: '1.0.0', adapter: 'mesoamerican', enabled: true },
      { id: 'mesoamerican-default', version: '1.0.0', adapter: 'mesoamerican', enabled: true },
    ];
    expect(defaultMethodPack(packs, 'mesoamerican')?.id).toBe('mesoamerican-default');
    expect(activeMethodPack(packs, 'mesoamerican', { mesoamerican: 'my-meso' })?.id).toBe(
      'my-meso',
    );
  });
});

describe('hasMesoamericanData', () => {
  it("knows its own files and not another adapter's", () => {
    expect(hasMesoamericanData(base)).toBe(true);
    expect(hasMesoamericanData({ './lords.yaml': {} })).toBe(true);
    expect(hasMesoamericanData({ './schools.yaml': {}, './hidden-stems.yaml': {} })).toBe(false);
    expect(hasMesoamericanData({ './aspects.yaml': {} })).toBe(false);
    expect(hasMesoamericanData({})).toBe(false);
  });
});

describe('hostile and invalid packs are refused with a reason', () => {
  const signs = (d: Doc) => d.tables.default;
  it('a reserved key anywhere', () => {
    for (const k of ['__proto__', 'constructor', 'prototype']) {
      const d = clone();
      const f = file(d, 'lords');
      d[f.key] = JSON.parse(`{"tables":{"maya":{"lords":[],"${k}":{"x":1}}}}`);
      expect(first(parseMesoamericanData(d).problems.map((p) => p.message)), k).toContain(
        'reserved key',
      );
    }
  });
  it('an oversized table (more than 200,000 values)', () => {
    const d = clone();
    file(d, 'lords').doc.tables.maya.extra = Array.from({ length: 200_001 }, () => 0);
    expect(first(parseMesoamericanData(d).problems.map((p) => p.message))).toContain('too large');
  });
  it('more than 60 tables or rows in a map', () => {
    expect(
      first(
        problems('day-signs', (d) => {
          for (let i = 0; i < 61; i++) d.tables[`t${i}`] = structuredClone(signs(d));
        }),
      ),
    ).toContain('more than 60');
    expect(
      first(
        problems('schools', (d) => {
          for (let i = 0; i < 61; i++) d.correlations[`c${i}`] = { jdn: 400_000 + i };
        }),
      ),
    ).toContain('more than 60');
  });
  it('an id that is not [a-z][a-z0-9-]{0,39}', () => {
    for (const id of ['Bad', '1x', 'a_b', 'a b', 'x'.repeat(41), '']) {
      const m = problems('day-signs', (d) => {
        d.tables[id] = structuredClone(signs(d));
      });
      expect(first(m), JSON.stringify(id)).toContain('not a valid id');
    }
    // a key of a sign, a month, a lord, a spelling and a glyph is an id too
    expect(
      first(
        problems('day-signs', (d) => {
          signs(d).maya[0].key = 'Imix';
        }),
      ),
    ).toContain('not valid');
    expect(
      first(
        problems('day-signs', (d) => {
          signs(d).maya[0].aka = ['A b'];
        }),
      ),
    ).toContain('not valid');
    expect(
      first(
        problems('day-signs', (d) => {
          signs(d).maya[0].glyph = 'x y';
        }),
      ),
    ).toContain('not valid');
    expect(
      first(
        problems('lords', (d) => {
          d.tables.maya.lords[0].key = 'G 1';
        }),
      ),
    ).toContain('not valid');
  });
  it('a file or a table that does not exist', () => {
    for (const name of ['day-signs', 'haab-months', 'lords', 'schools']) {
      const d = clone();
      delete d[file(d, name).key];
      expect(first(parseMesoamericanData(d).problems.map((p) => p.message)), name).toContain(
        `no \`${name}.yaml\``,
      );
    }
    expect(
      first(
        problems('day-signs', (d) => {
          d.tables = {};
        }),
      ),
    ).toContain('defines nothing');
    expect(
      first(
        problems('schools', (d) => {
          delete d.correlations;
        }),
      ),
    ).toContain('defines nothing');
  });
  it('a school naming a table or a row the pack lacks, or leaving one out', () => {
    for (const k of [
      'day_signs',
      'haab_months',
      'lords',
      'correlation',
      'aztec_alignment',
      'year_bearer',
    ]) {
      expect(
        first(
          problems('schools', (d) => {
            d.schools.default[k] = 'nope';
          }),
        ),
        k,
      ).toContain('does not define');
      expect(
        first(
          problems('schools', (d) => {
            delete d.schools.default[k];
          }),
        ),
        k,
      ).toContain(`default.${k}`);
      expect(
        first(
          problems('schools', (d) => {
            d.schools.default[k] = 5;
          }),
        ),
        k,
      ).toContain(`default.${k}`);
    }
  });
  it('no school, or a default that is none', () => {
    expect(
      first(
        problems('schools', (d) => {
          d.schools = {};
          delete d.default;
        }),
      ),
    ).toContain('no school');
    expect(
      first(
        problems('schools', (d) => {
          d.default = 'nope';
        }),
      ),
    ).toContain('`default` must name a school');
  });
  it('a correlation outside 300000 to 1000000, not a whole number, or repeated', () => {
    for (const jdn of [299_999, 1_000_001, 0, -584_283, 584_283.5, '584283', null, Number.NaN])
      expect(
        first(
          problems('schools', (d) => {
            d.correlations.c584283.jdn = jdn;
          }),
        ),
        String(jdn),
      ).toContain('whole number from 300000 to 1000000');
    for (const jdn of [300_000, 1_000_000])
      expect(
        problems('schools', (d) => {
          d.correlations.c584283.jdn = jdn;
        }),
      ).toEqual([]);
    expect(
      first(
        problems('schools', (d) => {
          d.correlations.c584285.jdn = 584_283;
        }),
      ),
    ).toContain('same `jdn`');
  });
  it('a sign list that is not 20, a repeated key or spelling, a name that is not one plain line', () => {
    expect(
      first(
        problems('day-signs', (d) => {
          signs(d).maya.pop();
        }),
      ),
    ).toContain('exactly 20');
    expect(
      first(
        problems('day-signs', (d) => {
          signs(d).nahuatl.push(signs(d).nahuatl[0]);
        }),
      ),
    ).toContain('exactly 20');
    expect(
      first(
        problems('day-signs', (d) => {
          signs(d).maya[1].key = signs(d).maya[0].key;
        }),
      ),
    ).toContain('repeats');
    expect(
      first(
        problems('day-signs', (d) => {
          signs(d).maya[1].aka = [signs(d).maya[0].key];
        }),
      ),
    ).toContain('repeats');
    for (const name of ['A|B', 'A\nB', 'A<b>', 'A`B', 'A B', '', 'x'.repeat(41), 'A‮B', 5, null])
      expect(
        first(
          problems('day-signs', (d) => {
            signs(d).maya[0].name = name;
          }),
        ),
        JSON.stringify(name),
      ).toContain('not valid');
    expect(
      first(
        problems('day-signs', (d) => {
          signs(d).maya[0].kiche = 'A|B';
        }),
      ),
    ).toContain('not valid');
    expect(
      first(
        problems('day-signs', (d) => {
          signs(d).maya[0].color = 'red';
        }),
      ),
    ).toContain('allowed keys');
  });
  it('a locale table of names is read, and each text is checked', () => {
    expect(
      problems('day-signs', (d) => {
        signs(d).maya[0].name = { en: 'Imix', 'zh-CN': '伊米斯' };
      }),
    ).toEqual([]);
    expect(
      first(
        problems('day-signs', (d) => {
          signs(d).maya[0].name = { en: 'A|B' };
        }),
      ),
    ).toContain('not valid');
  });
  it('a Haab table that is not eighteen periods of 20 days and a Wayeb of 5', () => {
    expect(
      first(
        problems('haab-months', (d) => {
          d.tables.default.months.pop();
        }),
      ),
    ).toContain('exactly 19');
    expect(
      first(
        problems('haab-months', (d) => {
          d.tables.default.months[0].days = 19;
        }),
      ),
    ).toContain('eighteen periods of 20 days');
    expect(
      first(
        problems('haab-months', (d) => {
          d.tables.default.months[18].days = 20;
        }),
      ),
    ).toContain('eighteen periods of 20 days');
    expect(
      first(
        problems('haab-months', (d) => {
          d.tables.default.months[1].key = d.tables.default.months[0].key;
        }),
      ),
    ).toContain('eighteen periods of 20 days');
  });
  it('lords: not 9, or a repeated key', () => {
    expect(
      first(
        problems('lords', (d) => {
          d.tables.maya.lords.pop();
        }),
      ),
    ).toContain('exactly 9');
    expect(
      first(
        problems('lords', (d) => {
          d.tables.maya.lords[1].key = 'g1';
        }),
      ),
    ).toContain('repeats a key');
  });
  it('an Aztec alignment needs an anchor or a follow, not both, not neither; its sign must be in every Nahuatl list', () => {
    expect(
      first(
        problems('schools', (d) => {
          d.aztec_alignments.caso.follow = 'tzolkin';
        }),
      ),
    ).toContain('either');
    expect(
      first(
        problems('schools', (d) => {
          delete d.aztec_alignments.caso.anchor;
        }),
      ),
    ).toContain('either');
    expect(
      first(
        problems('schools', (d) => {
          d.aztec_alignments.caso.anchor.number = 14;
        }),
      ),
    ).toContain('either');
    expect(
      first(
        problems('schools', (d) => {
          d.aztec_alignments.caso.anchor.number = 0;
        }),
      ),
    ).toContain('either');
    expect(
      first(
        problems('schools', (d) => {
          d.aztec_alignments.caso.anchor.jdn = 5;
        }),
      ),
    ).toContain('either');
    expect(
      first(
        problems('schools', (d) => {
          d.aztec_alignments.caso.follow = 'maya';
          delete d.aztec_alignments.caso.anchor;
        }),
      ),
    ).toContain('either');
    expect(
      first(
        problems('schools', (d) => {
          d.aztec_alignments.caso.anchor.sign = 'nope';
        }),
      ),
    ).toContain('lacks');
    // a spelling of the sign is accepted (`aka`)
    expect(
      problems('schools', (d) => {
        d.aztec_alignments.caso.anchor.sign = 'cohuatl';
      }),
    ).toEqual([]);
    // every day-signs table must hold the sign
    expect(
      first(
        problems('day-signs', (d) => {
          const t = structuredClone(signs(d));
          t.nahuatl[4] = { key: 'serpent', name: 'Serpent' };
          d.tables.other = t;
        }),
      ),
    ).toContain('lacks');
  });
  it('a year-bearer offset outside 0 to 2', () => {
    for (const offset of [-1, 3, 1.5, '0', null])
      expect(
        first(
          problems('schools', (d) => {
            d.year_bearers['ik-set'].offset = offset;
          }),
        ),
        String(offset),
      ).toContain('0, 1 or 2');
  });
  it('a file that is not a mapping, a name used by two files', () => {
    const d = clone();
    d['./lords.yaml'] = [] as never;
    expect(first(parseMesoamericanData(d).problems.map((p) => p.message))).toContain(
      'must be a mapping',
    );
    const e = clone();
    e['./sub/lords.yaml'] = structuredClone(file(e, 'lords').doc);
    expect(first(parseMesoamericanData(e).problems.map((p) => p.message))).toContain(
      'Two data files',
    );
  });
  it('a pack with none of the files', () => {
    expect(parseMesoamericanData({}).data).toBeNull();
    expect(parseMesoamericanData({}).problems.length).toBeGreaterThan(0);
  });
  it('the installer refuses it too: a bad correlation is a SCHEMA error of parsePack', async () => {
    const files = new Map<string, string | Uint8Array>(
      await readPackDir(BUILTIN('mesoamerican-default')),
    );
    const sch = [...files.keys()].find((k) => k.endsWith('schools.yaml')) ?? '';
    const text = new TextDecoder()
      .decode(files.get(sch) as Uint8Array)
      .replace('jdn: 584283', 'jdn: 5');
    files.set(sch, text);
    const r = parsePack(files);
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.errors.some((e) => e.code === 'SCHEMA' && /jdn/.test(e.message))).toBe(true);
  });
});

describe('docs/CHART-DATA-PACKS.md: the Mesoamerican example', () => {
  const doc = readFileSync(join(REPO, 'docs/CHART-DATA-PACKS.md'), 'utf8');
  const blocks = new Map<string, string>();
  for (const m of doc.matchAll(/```yaml\n# example-pack: mesoamerican \/ (\S+)\n([\s\S]*?)```/g))
    blocks.set(m[1] ?? '', m[2] ?? '');

  it('has the example blocks', () => {
    expect([...blocks.keys()].sort()).toEqual(['method.yaml', 'schools.yaml']);
  });
  it('loads like the installer reads it, with the three table files of the built-in folder, and does what the guide says', async () => {
    const built = await readPackDir(BUILTIN('mesoamerican-default'));
    const files = new Map<string, string | Uint8Array>(blocks);
    for (const name of ['day-signs.yaml', 'haab-months.yaml', 'lords.yaml']) {
      const k = [...built.keys()].find((x) => x.endsWith(name));
      if (!k) throw new Error(`built-in ${name} is missing`);
      files.set(name, built.get(k) as string | Uint8Array);
    }
    const r = parsePack(files);
    if (!r.ok) throw new Error(r.errors.map((e) => `${e.code}: ${e.message}`).join('; '));
    expect(r.warnings).toEqual([]);
    const m = r.packs.find((p): p is LoadedMethod => p.kind === 'method');
    const input = {
      occurred_at: '2026-11-25T12:00:00+08:00',
      tz: 'UTC',
      birth: {
        datetime: zonedTimestamp('2012-12-21T12:00', 'UTC'),
        tz: 'UTC',
        time_known: 'date_only' as const,
      },
    };
    const mine = mesoamericanFacts(input, {
      chart_data: m?.data ?? {},
      chart_pack: 'my-mesoamerican@1.0.0',
    });
    expect(mine.options.correlation).toBe(584283 + 1);
    expect(mine.pack.school).toBe('mine');
    // one day more in the constant is one day less in the count: 2012-12-21 is the day before 13.0.0.0.0
    expect(mine.long_count).toEqual({ baktun: 12, katun: 19, tun: 19, winal: 17, kin: 19 });
    expect(
      mesoamericanFacts(input, { chart_data: m?.data ?? {}, correlation: 584283 }).long_count.kin,
    ).toBe(0);
  });
});

// ---- the optional dreamspell.yaml (SPEC 12.8, round R-3a4) ----
// The fixture is built here (the same shape as the built-in file), so the parser is tested on small edits of it. `fourFiles` is the
// built-in data as it was before the file came (ADR-0133). Names are those of Wikipedia and yokai.jp (E-dreamspell.md section 4).
describe('the optional dreamspell.yaml', () => {
  const SEALS =
    'Red Dragon,White Wind,Blue Night,Yellow Seed,Red Serpent,White World-Bridger,Blue Hand,Yellow Star,Red Moon,White Dog,Blue Monkey,Yellow Human,Red Skywalker,White Wizard,Blue Eagle,Yellow Warrior,Red Earth,White Mirror,Blue Storm,Yellow Sun'.split(
      ',',
    );
  const TONES =
    'Magnetic,Lunar,Electric,Self-Existing,Overtone,Rhythmic,Resonant,Galactic,Solar,Planetary,Spectral,Crystal,Cosmic'.split(
      ',',
    );
  const keyOf = (n: string) => n.toLowerCase().replaceAll(' ', '-');
  const entry = (n: string) => ({ key: keyOf(n), name: n });
  const MOVES = [0, -8, 4, -4, 8, 0, -8, 4, -4, 8, 0, -8, 4];
  const doc = (): Doc => ({
    schema: 'seshatlas/mesoamerican-dreamspell/v1',
    seals: { name: { en: 'Seals' }, source: 'x', list: SEALS.map(entry) },
    tones: { name: { en: 'Tones' }, source: 'x', list: TONES.map(entry) },
    guides: {
      'tone-table': {
        draft: true,
        source: 'x',
        moves: MOVES.map((move, i) => ({ tone: i + 1, move })),
      },
    },
    analogs: { 'seal-sum-19': { seal_sum: 19, source: 'x' } },
    antipodes: { 'seal-plus-10': { seal_step: 10, source: 'x' } },
    occults: {
      'kin-sum-261': { seal_sum: 21, flip_tone: true, tone_sum: 14, source: 'x' },
      'same-tone': { seal_sum: 21, flip_tone: false, source: 'x' },
    },
    position_names: {
      traditional: {
        destiny: 'Destiny',
        guide: 'Guide',
        analog: 'Analog',
        antipode: 'Antipode',
        occult: 'Occult',
        source: 'x',
      },
    },
    rows: {
      default: {
        guide: 'tone-table',
        analog: 'seal-sum-19',
        antipode: 'seal-plus-10',
        occult: 'kin-sum-261',
        source: 'x',
      },
      'occult-same-tone': {
        guide: 'tone-table',
        analog: 'seal-sum-19',
        antipode: 'seal-plus-10',
        occult: 'same-tone',
        source: 'x',
      },
      'traditional-names': {
        guide: 'tone-table',
        analog: 'seal-sum-19',
        antipode: 'seal-plus-10',
        occult: 'kin-sum-261',
        names: 'traditional',
        source: 'x',
      },
    },
  });
  /** The built-in data as it was before the Dreamspell file: four files, the five older schools, no school naming a row. */
  function fourFiles(): Docs {
    const d = clone();
    for (const k of Object.keys(d)) if (k.endsWith('dreamspell.yaml')) delete d[k];
    const list = file(d, 'schools').doc.schools as Record<string, Doc>;
    for (const id of ['occult-same-tone', 'traditional-names']) delete list[id];
    for (const sc of Object.values(list)) delete sc.dreamspell;
    return d;
  }
  /** The four files plus a dreamspell file (edited by `edit`), and every school of the pack naming the row `default`. */
  function bag(edit: (d: Doc) => void = () => {}, schoolsName = true): Docs {
    const d = fourFiles();
    const ds = doc();
    edit(ds);
    d['./dreamspell.yaml'] = ds;
    if (schoolsName)
      for (const s of Object.values(file(d, 'schools').doc.schools as Record<string, Doc>))
        s.dreamspell = 'default';
    return d;
  }
  const refused = (d: Docs) =>
    parseMesoamericanData(d)
      .problems.map((p) => p.message)
      .join(' | ');

  it('absent file, absent tables: the four files give no dreamspell property and no school names a row, and the hash is the one they always had', () => {
    const r = parseMesoamericanData(fourFiles());
    expect(r.problems).toEqual([]);
    // Before the Dreamspell file the four files hashed to this (ADR-0133): a user pack without the file keeps its hash.
    expect(r.data?.hash).toBe('2f01c9f8571479f7');
    expect(r.data).not.toHaveProperty('dreamspell');
    for (const s of r.data?.schools ?? []) expect(s).not.toHaveProperty('dreamspell');
  });

  it('a valid file parses: twenty seals, thirteen tones, the rule rows and the three rows, and every school can name one', () => {
    const r = parseMesoamericanData(bag());
    expect(r.problems).toEqual([]);
    expect(r.warnings).toEqual([]);
    const ds = r.data?.dreamspell;
    expect(ds?.seals.list.map((e) => e.name)).toEqual(SEALS);
    expect(ds?.seals.list[5]).toEqual({ key: 'white-world-bridger', name: 'White World-Bridger' });
    expect(ds?.tones.list.map((e) => e.name)).toEqual(TONES);
    expect(ds?.guides['tone-table']).toMatchObject({ draft: true, moves: MOVES });
    expect(Object.keys(ds?.rows ?? {})).toEqual([
      'default',
      'occult-same-tone',
      'traditional-names',
    ]);
    expect(ds?.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(r.data?.schools.every((s) => s.dreamspell === 'default')).toBe(true);
  });

  it('the file is inside `hash` (ADR-0133): it moves the hash of the four files, an edit moves it again, the order of the keys does not; the file also has its own hash', () => {
    const four = parseMesoamericanData(fourFiles()).data;
    const five = parseMesoamericanData(bag(() => {}, false)).data;
    expect(five?.hash).not.toBe(four?.hash);
    expect(five?.dreamspell?.hash).not.toBe(five?.hash);
    const reordered = bag(() => {}, false);
    reordered['./dreamspell.yaml'] = Object.fromEntries(
      Object.entries(reordered['./dreamspell.yaml'] as Doc).reverse(),
    );
    expect(parseMesoamericanData(reordered).data?.hash).toBe(five?.hash);
    expect(parseMesoamericanData(reordered).data?.dreamspell?.hash).toBe(five?.dreamspell?.hash);
    const edited = bag((d) => {
      d.guides['tone-table'].moves[1].move = -9;
    }, false);
    expect(parseMesoamericanData(edited).data?.dreamspell?.hash).not.toBe(five?.dreamspell?.hash);
    expect(parseMesoamericanData(edited).data?.hash).not.toBe(five?.hash);
  });

  it('the built-in pack has the file, names one row in each of its seven schools, and its rows match the fixture here', () => {
    const d = parseMesoamericanData(base).data;
    expect(d?.dreamspell).toBeDefined();
    expect(d?.schools.map((x) => [x.id, x.dreamspell])).toEqual([
      ['default', 'default'],
      ['thompson-584285', 'default'],
      ['martin-skidmore-584286', 'default'],
      ['akbal-set', 'default'],
      ['kan-set', 'default'],
      ['occult-same-tone', 'occult-same-tone'],
      ['traditional-names', 'traditional-names'],
    ]);
    expect(d?.dreamspell?.seals.list.map((e) => e.name)).toEqual(SEALS);
    expect(d?.dreamspell?.tones.list.map((e) => e.name)).toEqual(TONES);
    expect(d?.dreamspell?.guides['tone-table']).toMatchObject({ draft: true, moves: MOVES });
  });

  it('is not one of the four table files: a bag with it alone is not a Mesoamerican pack', () => {
    expect(hasMesoamericanData({ './dreamspell.yaml': {} })).toBe(false);
    expect(hasMesoamericanData(bag())).toBe(true);
  });

  it('a school that names a row the file lacks, or a row when there is no file, is refused', () => {
    expect(refused(bag((d) => delete d.rows.default))).toContain(
      '`default.dreamspell` names `default`, which dreamspell.yaml does not define',
    );
    const none = fourFiles();
    file(none, 'schools').doc.schools.default.dreamspell = 'default';
    expect(refused(none)).toContain(
      '`default.dreamspell` names `default`, but the pack has no dreamspell.yaml',
    );
    const odd = bag();
    file(odd, 'schools').doc.schools.default.dreamspell = 7;
    expect(refused(odd)).toContain('`default.dreamspell` must name a row of dreamspell.yaml');
  });

  it('a school that names no row parses, and the pack keeps working (the payload then says not_in_pack)', () => {
    const d = bag(() => {}, false);
    expect(parseMesoamericanData(d).problems).toEqual([]);
    expect(parseMesoamericanData(d).data?.schools.every((s) => s.dreamspell === undefined)).toBe(
      true,
    );
  });

  it('refuses a seal list that is not twenty long, a tone list that is not thirteen long', () => {
    expect(refused(bag((d) => d.seals.list.pop()))).toContain(
      '`seals.list` must be a list of exactly 20 entries',
    );
    expect(refused(bag((d) => d.seals.list.push(entry('Extra'))))).toContain('exactly 20 entries');
    expect(refused(bag((d) => d.tones.list.pop()))).toContain(
      '`tones.list` must be a list of exactly 13 entries',
    );
    expect(refused(bag((d) => d.tones.list.push(entry('Extra'))))).toContain('exactly 13 entries');
    expect(refused(bag((d) => delete d.seals))).toContain('`seals` must be a mapping');
  });

  it('refuses a Guide table that lacks one of the thirteen tones, by length or by a repeated tone', () => {
    expect(refused(bag((d) => d.guides['tone-table'].moves.pop()))).toContain(
      '`tone-table.moves` must be a list of exactly 13 entries',
    );
    expect(
      refused(
        bag((d) => {
          d.guides['tone-table'].moves[12].tone = 12;
        }),
      ),
    ).toContain('needs one move for each tone from 1 to 13');
    expect(refused(bag((d) => (d.guides['tone-table'].moves[0].tone = 14)))).toContain(
      'has an entry that is not valid',
    );
    expect(refused(bag((d) => (d.guides['tone-table'].moves[0].move = 20)))).toContain(
      'has an entry that is not valid',
    );
    expect(refused(bag((d) => (d.guides['tone-table'].draft = 'yes')))).toContain(
      '`draft` must be true or false',
    );
  });

  it('the Guide moves are read in the order of the tones whatever the order in the file', () => {
    const d = bag((x) => x.guides['tone-table'].moves.reverse());
    expect(parseMesoamericanData(d).data?.dreamspell?.guides['tone-table']?.moves).toEqual(MOVES);
  });

  it('refuses a source note over 600 characters, on a table and on a row', () => {
    for (const edit of [
      (d: Doc) => (d.seals.source = 'x'.repeat(601)),
      (d: Doc) => (d.rows.default.source = 'x'.repeat(601)),
      (d: Doc) => (d.guides['tone-table'].source = 'x'.repeat(601)),
    ])
      expect(refused(bag(edit))).toContain('`source` must be plain text of at most 600 characters');
    expect(refused(bag((d) => (d.rows.default.source = 'x'.repeat(600))))).toBe('');
  });

  it('refuses a repeated key, a name that is not one plain line, and an id that is not valid', () => {
    expect(refused(bag((d) => (d.seals.list[1].key = 'red-dragon')))).toContain(
      '`seals.list` repeats a key',
    );
    expect(refused(bag((d) => (d.seals.list[0].name = 'Red | Dragon')))).toContain(
      'has an entry that is not valid',
    );
    expect(refused(bag((d) => (d.seals.list[0].name = 'Red  Dragon')))).toContain(
      'has an entry that is not valid',
    );
    expect(refused(bag((d) => (d.tones.list[0].key = 'Magnetic')))).toContain(
      'has an entry that is not valid',
    );
    expect(refused(bag((d) => (d.guides.Bad = d.guides['tone-table'])))).toContain(
      'not a valid id',
    );
  });

  it('refuses a rule that is out of range or inconsistent, and a row that names what the file lacks', () => {
    expect(refused(bag((d) => (d.analogs['seal-sum-19'].seal_sum = 1)))).toContain(
      'needs `seal_sum`',
    );
    expect(refused(bag((d) => (d.antipodes['seal-plus-10'].seal_step = 0)))).toContain(
      'needs `seal_step`',
    );
    expect(refused(bag((d) => delete d.occults['kin-sum-261'].tone_sum))).toContain(
      'needs `tone_sum`',
    );
    expect(refused(bag((d) => (d.occults['same-tone'].tone_sum = 14)))).toContain('keeps the tone');
    expect(refused(bag((d) => delete d.occults['same-tone'].flip_tone))).toContain('`flip_tone`');
    expect(refused(bag((d) => (d.rows.default.guide = 'nope')))).toContain(
      '`default` `guide` must name a row of `guides`',
    );
    expect(refused(bag((d) => delete d.rows.default.occult))).toContain(
      '`occult` must name a row of `occults`',
    );
    expect(refused(bag((d) => (d.rows.default.names = 'nope')))).toContain(
      '`names` must name a row of `position_names`',
    );
    expect(refused(bag((d) => delete d.position_names.traditional.occult))).toContain(
      'needs a short name for `occult`',
    );
  });

  it('a reserved key or an oversized table in the file is refused like the other files', () => {
    const d = bag();
    (d['./dreamspell.yaml'] as Doc).seals = JSON.parse('{"list":[],"__proto__":{"x":1}}');
    expect(refused(d)).toContain('reserved key');
    expect(
      refused(bag((x) => (x.rows.extra = { big: Array.from({ length: 200_001 }, () => 0) }))),
    ).toContain('too large');
  });

  it('dreamspellRow gives the kernel its rules, and the position names only when the row names them', () => {
    const ds = parseMesoamericanData(bag()).data?.dreamspell;
    if (!ds) throw new Error('no dreamspell');
    const def = dreamspellRow(ds, 'default');
    const same = dreamspellRow(ds, 'occult-same-tone');
    const trad = dreamspellRow(ds, 'traditional-names');
    expect(def?.rules).toEqual({
      guide: { moves: MOVES },
      analog: { seal_sum: 19 },
      antipode: { seal_step: 10 },
      occult: { seal_sum: 21, flip_tone: true, tone_sum: 14 },
    });
    expect(same?.rules.occult).toEqual({ seal_sum: 21, flip_tone: false });
    expect(def?.names).toBeUndefined();
    expect(trad?.names).toMatchObject({ destiny: 'Destiny', occult: 'Occult' });
    expect(dreamspellRow(ds, 'missing')).toBeUndefined();
    expect(dreamspellRow(ds, '__proto__')).toBeUndefined();
    // the rows drive the kernel: kin 207 has the Occult 54 by the kin sum and 194 keeping the tone (computed, not published)
    expect(def && dreamspellPositions(kinParts(207), def.rules).occult.kin).toBe(54);
    expect(same && dreamspellPositions(kinParts(207), same.rules).occult.kin).toBe(194);
    expect(def && dreamspellPositions(kinParts(207), def.rules).guide.kin).toBe(259);
  });
});
