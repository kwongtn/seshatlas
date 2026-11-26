// Chart-data packs for Human Design (SPEC §12.8, §12.12): the built-in pack through the user-pack path with every
// check of status 6.9, the hostile-input refusals, a school that names its tables, and the rule walker's closed list of
// conditions. A table that is wrong but valid cannot be caught by a parser, which is why the counts below are pinned.
import { beforeAll, describe, expect, it } from 'vitest';
import { activeMethodPack, defaultMethodPack } from '../methods/pack-choice.js';
import { BUILTIN_ADAPTERS } from '../packs/context.js';
import {
  hasHumanDesignData,
  humanDesignDataIssues,
  parseHumanDesignData,
} from './chart-data-human-design.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';

// biome-ignore lint/suspicious/noExplicitAny: the tests edit arbitrary YAML documents
type Doc = Record<string, any>;
type Docs = Record<string, Record<string, unknown>>;
let base: Docs;
beforeAll(async () => {
  base = (await loadChartPack(BUILTIN('human-design-default'))).data as Docs;
});
const clone = (): Docs => structuredClone(base);
const file = (d: Docs, name: string) => {
  const k = Object.keys(d).find((x) => x.endsWith(`${name}.yaml`)) ?? '';
  return { key: k, doc: d[k] as Doc };
};
/** Apply `edit` to one file of a copy of the built-in data and return the parser's problem messages. */
function problems(name: string, edit: (doc: Doc) => void): string {
  const d = clone();
  edit(file(d, name).doc);
  return parseHumanDesignData(d)
    .problems.map((p) => p.message)
    .join(' | ');
}
const table = (d: Doc, id = 'default') => d.tables[id];

describe('the built-in pack human-design-default', () => {
  it('loads through the user-pack path with no error and no warning, and parses', async () => {
    const r = await loadChartPack(BUILTIN('human-design-default'));
    expect(r.warnings).toEqual([]);
    expect(r.ref).toBe('human-design-default@1.0.0');
    const parsed = parseHumanDesignData(r.data);
    expect(parsed.problems).toEqual([]);
    expect(parsed.warnings).toEqual([]);
    expect(humanDesignDataIssues(r.data)).toEqual({ problems: [], warnings: [] });
    expect(hasHumanDesignData(r.data)).toBe(true);
    expect(parsed.data?.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(parsed.data?.schools.map((s) => s.id)).toEqual([
      'default',
      'type-narrow',
      'authority-by-channel',
    ]);
    expect(parsed.data?.default_school).toBe('default');
  });

  it('is the adapter of the built-in pack, the id of its default, and not another adapter’s data', async () => {
    expect(BUILTIN_ADAPTERS).toContain('human-design');
    const pack = {
      id: 'human-design-default',
      adapter: 'human-design',
      enabled: true,
      version: '1.0.0',
    };
    const mine = { id: 'my-hd', adapter: 'human-design', enabled: true, version: '1.0.0' };
    expect(defaultMethodPack([mine, pack], 'human-design')).toBe(pack);
    expect(activeMethodPack([mine, pack], 'human-design', { 'human-design': 'my-hd' })).toBe(mine);
    expect(hasHumanDesignData({ 'months.yaml': {} })).toBe(false);
    expect(hasHumanDesignData({ './wheel.yaml': {} })).toBe(true);
  });

  it('wheel.yaml: 64 gates once each, start 302, the divisions 6, 6, 6 and 5 (status 6.9)', () => {
    const w = parseHumanDesignData(base).data?.wheel.default;
    expect(w?.start).toBe(302);
    expect([...(w?.order ?? [])].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 64 }, (_, i) => i + 1),
    );
    expect(w?.order[0]).toBe(41);
    expect(w?.order[63]).toBe(60);
  });

  it('centres.yaml: 9 centres holding 3, 6, 11, 8, 4, 9, 7, 7 and 9 gates, every gate once', () => {
    const c = parseHumanDesignData(base).data?.centres.default?.centres ?? [];
    expect(c.map((x) => x.id)).toEqual(Array.from({ length: 9 }, (_, i) => `centre-${i + 1}`));
    expect(c.map((x) => x.gates.length)).toEqual([3, 6, 11, 8, 4, 9, 7, 7, 9]);
    expect(c.flatMap((x) => x.gates).sort((a, b) => a - b)).toEqual(
      Array.from({ length: 64 }, (_, i) => i + 1),
    );
  });

  it('channels.yaml: 36 pairs across 17 pairs of centres; gates 10, 20, 34 and 57 in three, the other 60 in one; none joins centre-9 and centre-3', () => {
    const d = parseHumanDesignData(base).data;
    const ch = d?.channels.default?.channels ?? [];
    const centreOf = new Map(
      (d?.centres.default?.centres ?? []).flatMap((c) => c.gates.map((g) => [g, c.id] as const)),
    );
    expect(ch).toHaveLength(36);
    const pairs = new Set(ch.map((c) => [centreOf.get(c.a), centreOf.get(c.b)].sort().join(' ')));
    expect(pairs.size).toBe(17);
    expect(pairs.has('centre-3 centre-9')).toBe(false);
    const count = new Map<number, number>();
    for (const c of ch) for (const g of [c.a, c.b]) count.set(g, (count.get(g) ?? 0) + 1);
    expect(count.size).toBe(64);
    for (let g = 1; g <= 64; g++)
      expect(count.get(g), `gate ${g}`).toBe([10, 20, 34, 57].includes(g) ? 3 : 1);
  });

  it('rules.yaml: every school gives exactly type-1 to type-5 and authority-1 to authority-8; the last rule of each table is always', () => {
    const d = parseHumanDesignData(base).data;
    const ids = (t: string) => [...new Set((d?.rules[t]?.rules ?? []).map((r) => r.id))].sort();
    for (const s of d?.schools ?? []) {
      expect(ids(s.type), s.id).toEqual(['type-1', 'type-2', 'type-3', 'type-4', 'type-5']);
      expect(ids(s.authority), s.id).toEqual(
        Array.from({ length: 8 }, (_, i) => `authority-${i + 1}`),
      );
    }
    for (const t of Object.values(d?.rules ?? {}))
      expect(t.rules[t.rules.length - 1]?.when).toEqual({});
  });

  it('crosses.yaml: the 12 profiles, three angles', () => {
    const c = parseHumanDesignData(base).data?.crosses.default?.profiles ?? [];
    expect(c.map((p) => p.id).sort()).toEqual(
      ['1/3', '1/4', '2/4', '2/5', '3/5', '3/6', '4/1', '4/6', '5/1', '5/2', '6/2', '6/3'].sort(),
    );
    expect([...new Set(c.map((p) => p.angle))].sort()).toEqual(['angle-1', 'angle-2', 'angle-3']);
  });

  it('schools.yaml: default and the two named schools, each naming existing tables of the right kind', () => {
    const d = parseHumanDesignData(base).data;
    const by = Object.fromEntries((d?.schools ?? []).map((s) => [s.id, s]));
    expect(by.default).toMatchObject({ type: 'type-default', authority: 'authority-by-type' });
    expect(by['type-narrow']).toMatchObject({
      type: 'type-narrow',
      authority: 'authority-by-type',
    });
    expect(by['authority-by-channel']).toMatchObject({
      type: 'type-default',
      authority: 'authority-by-channel',
    });
  });

  it('holds no name and no text of the tradition: ids and numbers only', () => {
    const text = JSON.stringify(base).toLowerCase();
    // the words of the review table of status 2.4 and the marks of status 2.2
    for (const w of [
      'generator',
      'manifestor',
      'projector',
      'reflector',
      'emotional',
      'splenic',
      'sacral',
      'solar plexus',
      'ajna',
      'ego',
      'bodygraph',
      'incarnation',
      'rave',
      'jovian',
      'strategy',
      'signature',
      'not-self',
    ]) {
      // ids such as `centre-6` are numbers; a source note may name a repository, never a word of the system
      const bare = w === 'ego' ? /\bego\b/ : new RegExp(w.replace('-', '\\-'));
      expect(bare.test(text), w).toBe(false);
    }
  });
});

describe('hostile and invalid packs are refused with a reason', () => {
  it('a reserved key anywhere', () => {
    for (const k of ['__proto__', 'constructor', 'prototype']) {
      const d = clone();
      d[file(d, 'wheel').key] = JSON.parse(`{"tables":{"default":{"order":[],"${k}":{"x":1}}}}`);
      expect(
        parseHumanDesignData(d)
          .problems.map((p) => p.message)
          .join(' | '),
        k,
      ).toContain('reserved key');
      expect(parseHumanDesignData(d).data, k).toBeNull();
    }
  });
  it('an oversized table (more than 200,000 values)', () => {
    const d = clone();
    table(file(d, 'wheel').doc).extra = Array.from({ length: 200_001 }, () => 0);
    expect(
      parseHumanDesignData(d)
        .problems.map((p) => p.message)
        .join(' | '),
    ).toContain('too large');
  });
  it('more than 60 tables or 60 schools', () => {
    expect(
      problems('wheel', (d) => {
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
    for (const id of ['Bad', '1x', 'a_b', 'a b', 'x'.repeat(41), '']) {
      for (const name of ['wheel', 'centres', 'channels', 'rules', 'crosses'])
        expect(
          problems(name, (d) => {
            d.tables[id] = structuredClone(table(d, name === 'rules' ? 'type-default' : 'default'));
          }),
          `${name} ${id}`,
        ).toContain('not a valid id');
    }
    expect(
      problems('rules', (d) => {
        table(d, 'type-default').rules[0].id = 'Type 1';
      }),
    ).toContain('rule 1 is not valid');
    expect(
      problems('centres', (d) => {
        table(d).centres[0].id = 'Centre1';
      }),
    ).toContain('valid id');
  });
  it('a missing file, or two files of one name', () => {
    for (const name of ['wheel', 'centres', 'channels', 'rules', 'crosses', 'schools']) {
      const d = clone();
      delete d[file(d, name).key];
      const r = parseHumanDesignData(d);
      expect(r.data, name).toBeNull();
      expect(r.problems.map((p) => p.message).join(' | '), name).toContain(`no \`${name}.yaml\``);
    }
    const d = clone();
    d['./extra/wheel.yaml'] = structuredClone(file(d, 'wheel').doc);
    expect(
      parseHumanDesignData(d)
        .problems.map((p) => p.message)
        .join(' | '),
    ).toContain('Two data files are named `wheel`');
  });
  it('a file that holds no tables, or a table that is not a mapping', () => {
    expect(problems('wheel', (d) => (d.tables = {}))).toContain('`tables` defines nothing');
    expect(problems('wheel', (d) => (d.tables = []))).toContain('must be a mapping of ids');
    expect(problems('wheel', (d) => (d.tables.default = 'x'))).toContain('must be a mapping');
  });

  it('a wheel that is not a permutation of 1 to 64, with a start or divisions the code does not read', () => {
    const order = (edit: (o: number[]) => void) =>
      problems('wheel', (d) => {
        edit(table(d).order);
      });
    expect(order((o) => o.pop())).toContain('each gate number from 1 to 64 exactly once');
    expect(order((o) => (o[1] = o[0] as number))).toContain('exactly once');
    expect(order((o) => (o[0] = 65))).toContain('exactly once');
    expect(order((o) => (o[0] = 0))).toContain('exactly once');
    expect(order((o) => (o[0] = 1.5))).toContain('exactly once');
    expect(order((o) => o.push(1))).toContain('exactly once');
    expect(problems('wheel', (d) => (table(d).order = 'x'))).toContain('exactly once');
    for (const start of [-1, 360, Number.NaN, '302', null])
      expect(
        problems('wheel', (d) => (table(d).start = start)),
        String(start),
      ).toContain('`default.start` must be a number');
    expect(problems('wheel', (d) => delete table(d).start)).toContain('start');
    expect(problems('wheel', (d) => (table(d).divisions.base = 6))).toContain('line: 6, colour: 6');
    expect(problems('wheel', (d) => delete table(d).divisions)).toContain('line: 6, colour: 6');
    expect(problems('wheel', (d) => (table(d).divisions.extra = 1))).toContain(
      'line: 6, colour: 6',
    );
  });

  it('centres that do not hold each gate exactly once, or are not nine', () => {
    expect(problems('centres', (d) => table(d).centres[0].gates.push(1))).toContain(
      'each gate from 1 to 64 in exactly one centre',
    );
    expect(problems('centres', (d) => table(d).centres[0].gates.pop())).toContain(
      'exactly one centre',
    );
    expect(
      problems('centres', (d) => (table(d).centres[1].gates = [4, 11, 17, 24, 43, 99])),
    ).toContain('numbers from 1 to 64');
    expect(problems('centres', (d) => table(d).centres.pop())).toContain('exactly 9 centres');
    expect(
      problems('centres', (d) => table(d).centres.push({ id: 'centre-10', gates: [1] })),
    ).toContain('exactly 9 centres');
    expect(problems('centres', (d) => (table(d).centres[1].id = 'centre-1'))).toContain(
      'repeats a centre id',
    );
    expect(problems('centres', (d) => (table(d).centres[0].extra = 1))).toContain('{ id, gates }');
    expect(problems('centres', (d) => (table(d).centres = 'x'))).toContain('exactly 9 centres');
  });

  it('a channel list that is not 36 distinct pairs of gates of two different centres', () => {
    const want = '36 different pairs';
    expect(problems('channels', (d) => table(d).channels.pop())).toContain(want);
    expect(problems('channels', (d) => table(d).channels.push('1-9'))).toContain(want);
    expect(problems('channels', (d) => (table(d).channels[1] = table(d).channels[0]))).toContain(
      want,
    );
    expect(problems('channels', (d) => (table(d).channels[0] = '8-1'))).toContain(want); // the smaller first
    expect(problems('channels', (d) => (table(d).channels[0] = '1-65'))).toContain(want);
    expect(problems('channels', (d) => (table(d).channels[0] = '01-8'))).toContain(want);
    expect(problems('channels', (d) => (table(d).channels[0] = '1 - 8'))).toContain(want);
    expect(problems('channels', (d) => (table(d).channels[0] = 8))).toContain(want);
    expect(problems('channels', (d) => (table(d).channels = 'x'))).toContain(want);
    // two gates of one centre (centre-4 holds 1 and 2)
    expect(problems('channels', (d) => (table(d).channels[0] = '1-2'))).toContain(
      'joins two gates of one centre',
    );
  });

  it('a rule table: a kind, an id, a list of at most 64 rules, a last rule that is always', () => {
    const t = (d: Doc) => table(d, 'type-default');
    expect(problems('rules', (d) => (t(d).kind = 'other'))).toContain(
      'must be `type` or `authority`',
    );
    expect(problems('rules', (d) => delete t(d).kind)).toContain('must be `type` or `authority`');
    expect(problems('rules', (d) => (t(d).rules = []))).toContain('1 to 64 rules');
    expect(problems('rules', (d) => (t(d).rules = 'x'))).toContain('1 to 64 rules');
    expect(
      problems('rules', (d) => {
        t(d).rules = Array.from({ length: 65 }, () => ({ id: 'type-1', when: {} }));
      }),
    ).toContain('1 to 64 rules');
    expect(
      problems('rules', (d) => {
        t(d).rules = Array.from({ length: 64 }, () => ({ id: 'type-1', when: {} }));
        t(d).rules[0].when = { no_centre_defined: true };
      }),
    ).not.toContain('1 to 64 rules');
    // a table with no final `when: {}`
    expect(problems('rules', (d) => t(d).rules.pop())).toContain('last rule must be `when: {}`');
    expect(
      problems(
        'rules',
        (d) => (t(d).rules[t(d).rules.length - 1].when = { defined: ['centre-6'] }),
      ),
    ).toContain('last rule must be `when: {}`');
    // a rule with a key the format does not know, a bad id, no `when`
    expect(problems('rules', (d) => (t(d).rules[0].extra = 1))).toContain('rule 1 is not valid');
    expect(problems('rules', (d) => delete t(d).rules[0].when)).toContain('rule 1 is not valid');
    expect(problems('rules', (d) => delete t(d).rules[0].id)).toContain('rule 1 is not valid');
  });

  it('a condition the code does not know, or a condition written wrongly', () => {
    const w = (when: unknown) =>
      problems('rules', (d) => {
        table(d, 'type-default').rules[0].when = when;
      });
    expect(w({ unknown_condition: true })).toContain('rule 1 is not valid');
    expect(w({ no_centre_defined: false })).toContain('rule 1 is not valid');
    expect(w({ no_centre_defined: 'yes' })).toContain('rule 1 is not valid');
    expect(w({ defined: 'centre-6' })).toContain('rule 1 is not valid');
    expect(w({ defined: [] })).toContain('rule 1 is not valid');
    expect(w({ defined: ['Centre 6'] })).toContain('rule 1 is not valid');
    expect(w({ undefined: [6] })).toContain('rule 1 is not valid');
    expect(w({ linked: { from: 'centre-3' } })).toContain('rule 1 is not valid');
    expect(w({ linked: { from: 'centre-3', to: [] } })).toContain('rule 1 is not valid');
    expect(w({ linked: { from: 'centre-3', to: ['centre-6'], extra: 1 } })).toContain(
      'rule 1 is not valid',
    );
    expect(w({ channel_between: ['centre-3'] })).toContain('rule 1 is not valid');
    expect(w({ channel_between: ['centre-3', 'centre-6', 'centre-1'] })).toContain(
      'rule 1 is not valid',
    );
    expect(w({ type: 5 })).toContain('rule 1 is not valid');
    expect(w('always')).toContain('rule 1 is not valid');
    expect(w(null)).toContain('rule 1 is not valid');
  });

  it('a type table that reads the type (rules that start from each other in a circle)', () => {
    expect(
      problems('rules', (d) => {
        table(d, 'type-default').rules[0].when = { type: 'type-5' };
      }),
    ).toContain('a type table cannot use `type:`');
    // the circle through an authority table: a type table may not read the authority table, and an authority table cannot be named as a type
    expect(
      problems('schools', (d) => {
        d.schools.default.type = 'authority-by-type';
      }),
    ).toContain('is not a `type` table');
  });

  it('a school that names a table that does not exist, a table of the wrong kind, a result or a centre the tables lack', () => {
    for (const k of ['wheel', 'centres', 'channels', 'type', 'authority', 'crosses'])
      expect(
        problems('schools', (d) => {
          d.schools.default[k] = 'missing';
        }),
        k,
      ).toContain(`\`default.${k}\` names \`missing\`, which the pack does not define`);
    expect(problems('schools', (d) => delete d.schools.default.wheel)).toContain(
      '`default.wheel` must name a table',
    );
    expect(
      problems('schools', (d) => {
        d.schools.default.authority = 'type-default';
      }),
    ).toContain('is not an `authority` table');
    expect(
      problems('schools', (d) => {
        d.schools['type-narrow'].type = 'authority-by-type';
      }),
    ).toContain('is not a `type` table');
    // an authority rule that reads a type the school's type table cannot give
    expect(
      problems('rules', (d) => {
        table(d, 'authority-by-type').rules[4].when.type = 'type-9';
      }),
    ).toContain('reads the type `type-9`');
    // a rule that names a centre the school's centres table does not define
    expect(
      problems('rules', (d) => {
        table(d, 'type-default').rules[1].when.defined = ['centre-99'];
      }),
    ).toContain('names a centre that `default` does not define');
    expect(
      problems('rules', (d) => {
        table(d, 'authority-by-channel').rules[4].when.channel_between = ['centre-5', 'centre-0'];
      }),
    ).toContain('names a centre that `default` does not define');
    expect(
      problems('rules', (d) => {
        table(d, 'type-narrow').rules[1].when.linked.to = ['centre-9', 'nowhere'];
      }),
    ).toContain('names a centre that `default` does not define');
  });

  it('a school list that is empty, a default that is not a school, a bad description', () => {
    expect(
      problems('schools', (d) => {
        d.schools = {};
        delete d.default;
      }),
    ).toContain('defines no school');
    expect(problems('schools', (d) => (d.default = 'nope'))).toContain(
      '`default` must name a school defined in the same file',
    );
    expect(problems('schools', (d) => (d.schools.default.description = 5))).toContain(
      'description',
    );
  });

  it('a crosses table with a bad profile, a repeated one, a bad angle id or too many rows', () => {
    const p = (edit: (rows: Doc[]) => void) =>
      problems('crosses', (d) => {
        edit(table(d).profiles);
      });
    const want = 'must be a list of different profiles';
    expect(p((r) => (r[0] = { id: '7/1', angle: 'angle-1' }))).toContain(want);
    expect(p((r) => (r[0] = { id: '1/0', angle: 'angle-1' }))).toContain(want);
    expect(p((r) => (r[0] = { id: '13', angle: 'angle-1' }))).toContain(want);
    expect(p((r) => (r[0] = { id: '1/3', angle: 'Angle 1' }))).toContain(want);
    expect(p((r) => (r[0] = { id: '1/3' }))).toContain(want);
    expect(p((r) => (r[0] = { id: '1/3', angle: 'angle-1', extra: 1 }))).toContain(want);
    expect(p((r) => (r[1] = structuredClone(r[0] as Doc)))).toContain(want);
    expect(p((r) => r.splice(0, r.length))).toContain(want);
    expect(problems('crosses', (d) => (table(d).profiles = 'x'))).toContain(want);
  });

  it('refuses a pack through the installer path with a SCHEMA finding, and installs the built-in without one', async () => {
    const { parsePack } = await import('../packs/pack.js');
    const { readPackDir } = await import('../node.js');
    const files = await readPackDir(BUILTIN('human-design-default'));
    expect(parsePack(files).ok).toBe(true);
    const bad = new Map(files);
    const wheel = [...bad.keys()].find((k) => k.endsWith('wheel.yaml')) ?? '';
    const text = new TextDecoder().decode(bad.get(wheel));
    expect(text).toContain('start: 302.0');
    bad.set(wheel, new TextEncoder().encode(text.replace('start: 302.0', 'start: 400')));
    const r = parsePack(bad);
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.errors.map((e) => `${e.code} ${e.message}`).join(' | ')).toMatch(/SCHEMA.*start/);
  });
});
