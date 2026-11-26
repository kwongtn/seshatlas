// Structure of the built-in `human-design-default` pack (MM.6, SPEC 12.12 and 12.8): the shape the parser reads, the counts the
// structure fixes (64 gates once in nine centres, 36 channels), the wheel arithmetic, the rule tables walked on hand-worked gate sets,
// the 12 profile angles recomputed from the wheel, and the refusal of any name or text of the tradition. Ids and numbers only: no
// value here is a published value, every fixture is arithmetic or hand-worked and computed equal.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { p2Findings, validatePack } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { methodsDir } from './index';

const dir = join(methodsDir, 'human-design-default');
type Obj = Record<string, unknown>;
const text = (f: string) => readFileSync(join(dir, f), 'utf8');
const load = (f: string) => parse(text(f)) as Obj;
const FILES = ['wheel', 'centres', 'channels', 'rules', 'crosses', 'schools'] as const;
const method = load('method.yaml');
const docs: Record<(typeof FILES)[number], Obj> = {
  wheel: load('wheel.yaml'),
  centres: load('centres.yaml'),
  channels: load('channels.yaml'),
  rules: load('rules.yaml'),
  crosses: load('crosses.yaml'),
  schools: load('schools.yaml'),
};

const ID = /^[a-z][a-z0-9-]{0,39}$/;
const tables = (doc: Obj) => doc.tables as Record<string, Obj>;
const rows = (v: unknown) => Object.entries(v as Record<string, Obj>);
const hasSource = (o: Obj) =>
  typeof o.source === 'string' && o.source.length > 0 && o.source.length <= 800;

const wheel = tables(docs.wheel).default as {
  start: number;
  divisions: Record<string, number>;
  order: number[];
};
const centres = (tables(docs.centres).default as { centres: { id: string; gates: number[] }[] })
  .centres;
const channelIds = (tables(docs.channels).default as { channels: string[] }).channels;
const pairs = channelIds.map((c) => c.split('-').map(Number) as [number, number]);
const centreOf = new Map(centres.flatMap((c) => c.gates.map((g) => [g, c.id] as const)));
const centreIds = centres.map((c) => c.id);
type Rule = { id: string; when: Record<string, unknown> };
const ruleTables = tables(docs.rules) as Record<string, { kind: string; rules: Rule[] }>;
const profiles = (tables(docs.crosses).default as { profiles: { id: string; angle: string }[] })
  .profiles;
const schoolList = (docs.schools.schools ?? {}) as Record<string, Obj>;

const norm360 = (x: number) => ((x % 360) + 360) % 360;
const CELLS = 69120; // 64 gates x 1080 bases
const GATE = 1080;
/** The cell of the integer base index `u` (the steps of status 4, step 4). */
const cellOfIndex = (u: number) => {
  const gateIndex = Math.floor(u / GATE);
  let r = u % GATE;
  const line = Math.floor(r / 180) + 1;
  r %= 180;
  const colour = Math.floor(r / 30) + 1;
  r %= 30;
  return {
    gateIndex,
    gate: wheel.order[gateIndex],
    line,
    colour,
    tone: Math.floor(r / 5) + 1,
    base: (r % 5) + 1,
  };
};
const cellKey = (lon: number) => {
  const c = cellOfIndex(Math.floor(norm360(lon - wheel.start) * 192) % CELLS);
  return `${c.gate}.${c.line}.${c.colour}.${c.tone}.${c.base}`;
};

describe('human-design-default pack', () => {
  it('is a built-in chart method for the human-design adapter, CC0, with its six data files and no names file', () => {
    expect(method).toMatchObject({
      id: 'human-design-default',
      version: '1.0.0',
      publisher: 'builtin',
      adapter: 'human-design',
      input_kind: 'chart',
      license: { spdx: 'CC0-1.0' },
    });
    expect([...(method.data as string[])].sort()).toEqual(FILES.map((f) => `./${f}.yaml`).sort());
    expect(readdirSync(dir).sort()).toEqual(
      ['ATTRIBUTION.md', 'method.yaml', ...FILES.map((f) => `${f}.yaml`)].sort(),
    );
  });

  it('has a table of valid id and a source note in every table file', () => {
    for (const f of ['wheel', 'centres', 'channels', 'rules', 'crosses'] as const)
      for (const [id, t] of rows(tables(docs[f]))) {
        expect(id).toMatch(ID);
        expect(hasSource(t), `${f}.${id}`).toBe(true);
      }
    for (const [id, s] of rows(schoolList)) {
      expect(id).toMatch(ID);
      expect(hasSource(s), `schools.${id}`).toBe(true);
    }
  });

  describe('wheel.yaml', () => {
    it('lists the 64 gate numbers once each, starts at 302.0 degrees and cuts a gate in 6, 6, 6 and 5', () => {
      expect(wheel.order).toHaveLength(64);
      expect([...wheel.order].sort((a, b) => a - b)).toEqual(
        Array.from({ length: 64 }, (_, i) => i + 1),
      );
      expect(wheel.start).toBe(302.0);
      expect(Number.isFinite(wheel.start) && wheel.start >= 0 && wheel.start < 360).toBe(true);
      expect(wheel.divisions).toEqual({ line: 6, colour: 6, tone: 6, base: 5 });
      expect(6 * 6 * 6 * 5).toBe(GATE);
    });

    it('reaches each of the 69,120 base cells once, with every part in range', () => {
      const seen = new Set<string>();
      for (let u = 0; u < CELLS; u++) {
        const c = cellOfIndex(u);
        expect(c.gateIndex >= 0 && c.gateIndex < 64).toBe(true);
        expect(c.line >= 1 && c.line <= 6 && c.colour >= 1 && c.colour <= 6).toBe(true);
        expect(c.tone >= 1 && c.tone <= 6 && c.base >= 1 && c.base <= 5).toBe(true);
        seen.add(`${c.gateIndex}.${c.line}.${c.colour}.${c.tone}.${c.base}`);
      }
      expect(seen.size).toBe(CELLS);
    });

    // Computed with exact fractions (status 7.1), not published values. Boundaries are start-inclusive (the later cell).
    it.each([
      [302.0, '41.1.1.1.1'],
      [301.999999, '60.6.6.6.5'],
      [307.625, '19.1.1.1.1'],
      [307.624999, '41.6.6.6.5'],
      [302.9375, '41.2.1.1.1'],
      [302.9374, '41.1.6.6.5'],
      [0.0, '25.2.6.2.2'],
      [359.999999, '25.2.6.2.1'],
      [180.0, '46.2.6.2.2'],
      [257.151206, '26.1.1.6.5'],
    ])('puts the longitude %f in the cell %s (computed, not a published value)', (lon, cell) => {
      expect(cellKey(lon)).toBe(cell);
    });
  });

  describe('centres.yaml', () => {
    it('has nine centres with ids centre-1 to centre-9 and 3, 6, 11, 8, 4, 9, 7, 7, 9 gates', () => {
      expect(centreIds).toEqual(Array.from({ length: 9 }, (_, i) => `centre-${i + 1}`));
      expect(centres.map((c) => c.gates.length)).toEqual([3, 6, 11, 8, 4, 9, 7, 7, 9]);
      for (const c of centres) expect(Object.keys(c).sort()).toEqual(['gates', 'id']);
    });

    it('holds each of the 64 gates exactly once', () => {
      const all = centres.flatMap((c) => c.gates);
      expect(all).toHaveLength(64);
      expect([...all].sort((a, b) => a - b)).toEqual(Array.from({ length: 64 }, (_, i) => i + 1));
    });
  });

  describe('channels.yaml', () => {
    it('has 36 distinct pairs a-b with a < b, both gates from 1 to 64', () => {
      expect(pairs).toHaveLength(36);
      expect(new Set(channelIds).size).toBe(36);
      for (const [a, b] of pairs) {
        expect(a < b && a >= 1 && b <= 64, `${a}-${b}`).toBe(true);
        expect(`${a}-${b}`).toMatch(/^[1-9]\d?-[1-9]\d?$/);
      }
    });

    it('joins gates of two different centres, in 17 distinct centre pairs, never centre-9 to centre-3', () => {
      const centrePairs = new Set<string>();
      for (const [a, b] of pairs) {
        const ca = centreOf.get(a);
        const cb = centreOf.get(b);
        expect(ca, `${a}-${b}`).not.toBe(cb);
        centrePairs.add([ca, cb].sort().join('+'));
      }
      expect(centrePairs.size).toBe(17);
      expect(centrePairs.has('centre-3+centre-9')).toBe(false);
    });

    it('uses every gate, gates 10, 20, 34 and 57 three times and the other 60 once', () => {
      const count = new Map<number, number>();
      for (const g of pairs.flat()) count.set(g, (count.get(g) ?? 0) + 1);
      expect(count.size).toBe(64);
      for (let g = 1; g <= 64; g++)
        expect(count.get(g), `gate ${g}`).toBe([10, 20, 34, 57].includes(g) ? 3 : 1);
    });
  });

  describe('rules.yaml', () => {
    const CONDITIONS = [
      'channel_between',
      'defined',
      'linked',
      'no_centre_defined',
      'type',
      'undefined',
    ];
    const centreOk = (c: unknown) => typeof c === 'string' && centreIds.includes(c);

    it('has four tables of a known kind, ids that fit, known conditions only, centres that exist and a last rule that always holds', () => {
      expect(Object.keys(ruleTables).sort()).toEqual([
        'authority-by-channel',
        'authority-by-type',
        'type-default',
        'type-narrow',
      ]);
      for (const [tid, t] of Object.entries(ruleTables)) {
        expect(['type', 'authority']).toContain(t.kind);
        expect(t.rules.length).toBeLessThanOrEqual(64);
        expect(t.rules.at(-1)?.when, tid).toEqual({});
        for (const r of t.rules) {
          expect(r.id).toMatch(ID);
          for (const k of Object.keys(r.when)) expect(CONDITIONS, `${tid}.${r.id}`).toContain(k);
          const w = r.when as {
            defined?: string[];
            undefined?: string[];
            linked?: { from: string; to: string[] };
            channel_between?: string[];
            type?: string;
          };
          for (const c of [
            ...(w.defined ?? []),
            ...(w.undefined ?? []),
            ...(w.channel_between ?? []),
          ])
            expect(centreOk(c), `${tid}.${r.id} ${c}`).toBe(true);
          if (w.linked) {
            expect(centreOk(w.linked.from)).toBe(true);
            for (const c of w.linked.to) expect(centreOk(c)).toBe(true);
          }
          // A `type:` test is for authority tables only, so no rule starts from another in a circle; it names an id a type table gives.
          if (w.type !== undefined) {
            expect(t.kind).toBe('authority');
            expect(ruleTables['type-default']?.rules.map((x) => x.id)).toContain(w.type);
          }
        }
      }
    });

    it('gives exactly type-1 to type-5 and authority-1 to authority-8', () => {
      const ids = (t: string) => ruleTables[t]?.rules.map((r) => r.id).sort();
      for (const t of ['type-default', 'type-narrow'])
        expect(ids(t), t).toEqual(['type-1', 'type-2', 'type-3', 'type-4', 'type-5']);
      for (const t of ['authority-by-type', 'authority-by-channel'])
        expect(ids(t), t).toEqual(Array.from({ length: 8 }, (_, i) => `authority-${i + 1}`));
    });

    // The status 4 steps 5 and 6, written again here as the oracle of the table, never as the provider.
    const derive = (active: number[]) => {
      const on = new Set(active);
      const defined = pairs.filter(([a, b]) => on.has(a) && on.has(b));
      const adj = new Map<string, Set<string>>();
      const edge = (x: string, y: string) => adj.set(x, (adj.get(x) ?? new Set()).add(y));
      for (const [a, b] of defined) {
        edge(centreOf.get(a) ?? '', centreOf.get(b) ?? '');
        edge(centreOf.get(b) ?? '', centreOf.get(a) ?? '');
      }
      const area = new Map<string, number>();
      let areas = 0;
      for (const c of centreIds) {
        if (!adj.has(c) || area.has(c)) continue;
        areas++;
        const stack = [c];
        area.set(c, areas);
        for (let x = stack.pop(); x !== undefined; x = stack.pop())
          for (const y of adj.get(x) ?? []) {
            if (area.has(y)) continue;
            area.set(y, areas);
            stack.push(y);
          }
      }
      return {
        defined: new Set(area.keys()),
        areas,
        adj,
        channels: defined.map(([a, b]) => `${a}-${b}`),
      };
    };
    type State = ReturnType<typeof derive>;
    const holds = (s: State, w: Rule['when'], typeId: string): boolean => {
      const c = w as {
        no_centre_defined?: boolean;
        defined?: string[];
        undefined?: string[];
        linked?: { from: string; to: string[] };
        channel_between?: string[];
        type?: string;
      };
      if (c.no_centre_defined && s.defined.size > 0) return false;
      if (!(c.defined ?? []).every((x) => s.defined.has(x))) return false;
      if ((c.undefined ?? []).some((x) => s.defined.has(x))) return false;
      if (c.linked) {
        const from = c.linked.from;
        if (!s.defined.has(from)) return false;
        // The area of `from`: centres joined by defined channels, through any number of centres.
        const seen = new Set([from]);
        const stack = [from];
        for (let x = stack.pop(); x !== undefined; x = stack.pop())
          for (const y of s.adj.get(x) ?? []) {
            if (seen.has(y)) continue;
            seen.add(y);
            stack.push(y);
          }
        if (!c.linked.to.some((x) => x !== from && seen.has(x))) return false;
      }
      if (c.channel_between) {
        const [x, y] = c.channel_between;
        if (!s.adj.get(x ?? '')?.has(y ?? '')) return false;
      }
      return c.type === undefined || c.type === typeId;
    };
    const walk = (table: string, s: State, typeId = ''): string =>
      ruleTables[table]?.rules.find((r) => holds(s, r.when, typeId))?.id ?? 'none';

    // Hand-worked in status 7.5 and computed equal: active gates, then areas, the two type tables, the two authority tables.
    const fixtures: [string, number[], number, string, string, string, string][] = [
      ['R1', [20, 34], 1, 'type-3', 'type-2', 'authority-2', 'authority-2'],
      ['R2', [1, 8, 25, 51], 1, 'type-4', 'type-4', 'authority-4', 'authority-5'],
      ['R3', [], 0, 'type-1', 'type-1', 'authority-8', 'authority-8'],
      ['R4', [4, 63, 27, 50], 2, 'type-2', 'type-2', 'authority-2', 'authority-2'],
      ['R5', [10, 20, 34, 57], 1, 'type-3', 'type-2', 'authority-2', 'authority-2'],
      [
        'R6',
        Array.from({ length: 64 }, (_, i) => i + 1),
        1,
        'type-3',
        'type-3',
        'authority-1',
        'authority-1',
      ],
      [
        'R7',
        [6, 11, 12, 13, 14, 15, 19, 20, 22, 26, 38, 43, 45, 47, 48, 54, 56, 60, 63, 64],
        1,
        'type-4',
        'type-4',
        'authority-1',
        'authority-1',
      ],
      ['R8', [21, 45], 1, 'type-4', 'type-4', 'authority-4', 'authority-4'],
      ['R9', [25, 51], 1, 'type-5', 'type-5', 'authority-5', 'authority-5'],
      ['R10', [1, 8], 1, 'type-5', 'type-5', 'authority-6', 'authority-6'],
      ['R11', [47, 64], 1, 'type-5', 'type-5', 'authority-7', 'authority-7'],
      ['R12', [4, 63, 27, 50, 21, 45], 3, 'type-3', 'type-3', 'authority-2', 'authority-2'],
      ['R13', [4, 63, 27, 50, 21, 45, 19, 49], 4, 'type-3', 'type-3', 'authority-1', 'authority-1'],
      ['R14', [26, 44], 1, 'type-5', 'type-5', 'authority-3', 'authority-3'],
    ];
    it.each(fixtures)(
      'walks the hand-worked gate set %s to the worked answers (computed, not a published value)',
      (_name, active, areas, typeDefault, typeNarrow, byType, byChannel) => {
        const s = derive(active);
        expect(s.areas).toBe(areas);
        expect(walk('type-default', s)).toBe(typeDefault);
        expect(walk('type-narrow', s)).toBe(typeNarrow);
        expect(walk('authority-by-type', s, typeDefault)).toBe(byType);
        expect(walk('authority-by-channel', s, typeDefault)).toBe(byChannel);
      },
    );

    it('gives the Brussels union of status 7.6 the three channels, four centres, one area, type-4 and authority-1 (computed, not a published value)', () => {
      const s = derive([
        6, 11, 12, 13, 14, 15, 19, 20, 22, 26, 38, 43, 45, 47, 48, 54, 56, 60, 63, 64,
      ]);
      expect(s.channels.sort()).toEqual(['11-56', '12-22', '47-64']);
      expect([...s.defined].sort()).toEqual(['centre-1', 'centre-2', 'centre-3', 'centre-7']);
      expect(s.areas).toBe(1);
    });
  });

  describe('crosses.yaml', () => {
    // The design Sun is the personality Sun minus exactly 88 degrees = 16,896 bases (status 3.7): the 12 profiles, the angle and the
    // four cross gates follow from the personality Sun's cell alone.
    const DESIGN = 88 * 192;
    const angleOf = new Map(profiles.map((p) => [p.id, p.angle]));
    const sunCells = Array.from({ length: CELLS }, (_, u) => {
      const p = cellOfIndex(u);
      const d = cellOfIndex((u - DESIGN + CELLS) % CELLS);
      return { p, d, profile: `${p.line}/${d.line}`, steps: (p.gateIndex - d.gateIndex + 64) % 64 };
    });

    it('has exactly the 12 profiles and the three angle ids', () => {
      expect(profiles).toHaveLength(12);
      expect(new Set(profiles.map((p) => p.id)).size).toBe(12);
      expect(new Set(profiles.map((p) => p.angle))).toEqual(
        new Set(['angle-1', 'angle-2', 'angle-3']),
      );
      for (const p of profiles) expect(p.id).toMatch(/^[1-6]\/[1-6]$/);
    });

    it('equals the pairs of Sun lines the wheel produces over all 69,120 cells (computed, not a published value)', () => {
      expect([...new Set(sunCells.map((c) => c.profile))].sort()).toEqual(
        profiles.map((p) => p.id).sort(),
      );
    });

    it('puts the design Sun 16 gates before the personality Sun for angle-1 and 15 for the others', () => {
      for (const c of sunCells)
        expect(c.steps, c.profile).toBe(angleOf.get(c.profile) === 'angle-1' ? 16 : 15);
    });

    it('gives 192 pairs of gate and angle and 128 distinct sets of four gates, so a cross needs no table', () => {
      const pairsSeen = new Set<string>();
      const quads = new Set<string>();
      for (const c of sunCells) {
        const gate = (i: number) => wheel.order[i % 64];
        pairsSeen.add(`${c.p.gate}/${angleOf.get(c.profile)}`);
        quads.add(
          [
            gate(c.p.gateIndex),
            gate(c.p.gateIndex + 32),
            gate(c.d.gateIndex),
            gate(c.d.gateIndex + 32),
          ].join('/'),
        );
      }
      expect(pairsSeen.size).toBe(192);
      expect(quads.size).toBe(128);
    });

    it('gives the Brussels Sun (computed, not a published value) the profile 1/3, angle-1 and the gates 26, 45, 47, 22', () => {
      const u = Math.floor(norm360(257.151206 - wheel.start) * 192);
      const c = sunCells[u];
      expect(c?.profile).toBe('1/3');
      expect(angleOf.get('1/3')).toBe('angle-1');
      const gate = (i: number) => wheel.order[i % 64];
      expect([
        gate(c?.p.gateIndex ?? 0),
        gate((c?.p.gateIndex ?? 0) + 32),
        gate(c?.d.gateIndex ?? 0),
        gate((c?.d.gateIndex ?? 0) + 32),
      ]).toEqual([26, 45, 47, 22]);
      expect([c?.d.gate, c?.d.line]).toEqual([47, 3]);
    });
  });

  describe('schools.yaml', () => {
    it('has default, type-narrow and authority-by-channel, each naming a table that exists, of the right kind', () => {
      expect(docs.schools.default).toBe('default');
      expect(Object.keys(schoolList)).toEqual(['default', 'type-narrow', 'authority-by-channel']);
      for (const [id, s] of Object.entries(schoolList)) {
        for (const f of ['wheel', 'centres', 'channels', 'crosses'] as const)
          expect(Object.hasOwn(tables(docs[f]), s[f] as string), `${id}.${f}`).toBe(true);
        expect(ruleTables[s.type as string]?.kind, `${id}.type`).toBe('type');
        expect(ruleTables[s.authority as string]?.kind, `${id}.authority`).toBe('authority');
        expect(Object.keys(s).sort(), id).toEqual(
          [
            'authority',
            'centres',
            'channels',
            'crosses',
            'description',
            'name',
            'source',
            'type',
            'wheel',
          ].sort(),
        );
      }
      expect(schoolList.default).toMatchObject({
        type: 'type-default',
        authority: 'authority-by-type',
      });
      expect(schoolList['type-narrow']).toMatchObject({
        type: 'type-narrow',
        authority: 'authority-by-type',
      });
      expect(schoolList['authority-by-channel']).toMatchObject({
        type: 'type-default',
        authority: 'authority-by-channel',
      });
    });
  });

  describe('no name and no text of the tradition', () => {
    const yamlText = ['method', ...FILES].map((f) => text(`${f}.yaml`)).join('\n');
    it('carries no name of a centre, type, authority or cross and none of the rights holder’s marks in any file', () => {
      const words =
        /\b(head|ajna|throat|heart|sacral|solar|plexus|spleen|splenic|root|reflector|generator|manifest\w*|projector|emotional|ego|lunar|juxtaposition|rave|bodygraph|incarnation|jovian|strategy|signature|not-self)\b/i;
      expect(yamlText.match(words)).toBeNull();
      expect(
        text('ATTRIBUTION.md')
          .replace(/Jovian\s+Archive/g, '')
          .match(words),
      ).toBeNull();
    });

    it('says in ATTRIBUTION.md that it is not affiliated with or endorsed by Jovian Archive', () => {
      expect(text('ATTRIBUTION.md')).toContain('not affiliated with or endorsed by Jovian Archive');
    });

    it('passes the P2 word lists in every string (no second person, no prediction, no judgement)', () => {
      const found: string[] = [];
      const scan = (t: string, locale: string, where: string) => {
        for (const f of p2Findings(t, locale)) found.push(`${where}: ${f.category} "${f.word}"`);
      };
      const walkNode = (node: unknown, where: string): void => {
        if (typeof node === 'string') scan(node, 'en', where);
        if (typeof node !== 'object' || node === null) return;
        for (const [k, v] of Object.entries(node)) {
          const here = `${where}.${k}`;
          if ((k === 'name' || k === 'description') && typeof v === 'object' && v !== null)
            for (const [loc, t] of Object.entries(v)) scan(String(t), loc, `${here}.${loc}`);
          else walkNode(v, here);
        }
      };
      walkNode(method, 'method');
      for (const f of FILES) walkNode(docs[f], f);
      expect(found).toEqual([]);
    });
  });

  it('validates as a folder with zero errors and zero warnings (the engine validator)', async () => {
    const result = validatePack(await readPackDir(dir));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});
