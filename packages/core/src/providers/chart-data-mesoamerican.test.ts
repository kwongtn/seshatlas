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
  hasMesoamericanData,
  mesoamericanDataIssues,
  parseMesoamericanData,
} from './chart-data-mesoamerican.js';
import { BUILTIN, loadChartPack, REPO } from './chart-data-test-util.js';
import { mesoamericanFacts } from './mesoamerican.js';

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
