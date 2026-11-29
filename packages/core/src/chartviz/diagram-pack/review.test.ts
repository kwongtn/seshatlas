// The import review of a diagram pack (CP phase 3, ADR-0134 item 6): the three example packs review clean; a pack with a good or bad
// judgement word in a string is WARNED about, never refused; a refused pack gives its findings and nothing of the pack; the acknowledgement
// holds nothing but ids, a hash and the licences.
import { describe, expect, it } from 'vitest';
import { CHART_PROVIDER_IDS } from '../../api/views/context.js';
import {
  DiagramAck,
  DiagramImportReview,
  DiagramPackSummary,
  DiagramWarning,
} from '../../api/views/diagram.js';
import {
  diagramAck,
  diagramImportReview,
  diagramPackSummary,
  REVIEW_MAX_WARNINGS,
} from './review.js';
import { EXAMPLE_NAMES, loadExample, loadExampleMethod } from './test-util.js';
import { type Credit, DIAGRAM_PROVIDERS, DIAGRAM_RESPONSIBILITY_KEY } from './types.js';

type Doc = Record<string, unknown>;
const credit = (over: Partial<Credit> = {}): Credit => ({
  what: 'layout',
  licence: 'CC0-1.0',
  author: 'A',
  attribution: 'Layout by A, CC0',
  use: 'shared',
  ...over,
});
const diagram = (over: Doc = {}): Doc => ({
  schema: 'seshatlas/diagram/v1',
  kind: 'demo',
  name: 'Demo',
  provider: 'feng-shui',
  requires: { provider_version: '1' },
  reads: ['/kua/number'],
  reads_place: false,
  family: 'cycles',
  canvas: { w: 100, h: 100 },
  credits: [credit()],
  table: { caption: 'Demo', columns: ['A'] },
  nodes: [
    {
      type: 'text',
      key: 't',
      layer: 'terms',
      at: [10, 10],
      text: 'Plain',
      size: 10,
      tone: 'ink',
      anchor: 'start',
    },
  ],
  ...over,
});
const review = (doc: Doc, opts = {}) =>
  diagramImportReview(
    { './diagram.yaml': doc },
    { packId: 'diagram-demo', version: '1.0.0', ...opts },
  );
const textNode = (text: string) => ({
  type: 'text',
  key: 't2',
  layer: 'terms',
  at: [10, 30],
  text,
  size: 10,
  tone: 'ink',
  anchor: 'start',
});

describe.each(EXAMPLE_NAMES)('the review of the example pack %s', (name) => {
  it('is accepted with no problem and no warning, and parses as the shared view schema', async () => {
    const method = await loadExampleMethod(name);
    const r = diagramImportReview(method.data, {
      packId: method.manifest.id,
      version: method.manifest.version,
    });
    expect(r.problems).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.needs_ack).toBe(true);
    expect(r.responsibility).toBe(DIAGRAM_RESPONSIBILITY_KEY);
    expect(DiagramImportReview.parse(r)).toEqual(r);
    const s = r.summary;
    expect(s).toMatchObject({
      id: method.manifest.id,
      version: method.manifest.version,
      shareable: true,
      use: 'shared',
      installed_at: null,
      enabled: false,
      has_guide: false,
    });
    expect(s?.credits.every((c) => c.use === 'shared' && c.licence === 'CC0-1.0')).toBe(true);
    expect(s?.kinds).toHaveLength(1);
    expect(s?.kinds[0]?.kind).toMatch(new RegExp(`^pack:${method.manifest.id}/`));
    expect(s?.kinds[0]?.densities).toEqual(['glyphs', 'labelled', 'full']);
  });
});

describe('the summary', () => {
  it('lists the declared options and reads_place, and says personal when any credit is', async () => {
    const { pack } = await loadExample('feng-shui-compass');
    const s = diagramPackSummary(
      { ...pack, credits: [credit(), credit({ what: 'art', use: 'personal' })], readsPlace: true },
      {
        id: 'diagram-feng-shui-compass',
        version: '1.0.0',
        installedAt: '2026-11-30T10:00:00+08:00',
        enabled: true,
        hasGuide: true,
      },
    );
    expect(DiagramPackSummary.parse(s)).toEqual(s);
    expect(s.kinds[0]?.options).toEqual([
      { name: 'orientation', values: ['south_up', 'north_up'], default: 'south_up' },
    ]);
    expect(s).toMatchObject({
      shareable: false,
      use: 'personal',
      reads_place: true,
      enabled: true,
      has_guide: true,
      installed_at: '2026-11-30T10:00:00+08:00',
      provider: 'feng-shui',
    });
    expect(s.name).toEqual(pack.name);
  });

  it('has no kind when the kind id would be over 64 characters (the loader refuses such a pack before this)', async () => {
    const { pack } = await loadExample('maya-numerals');
    expect(diagramPackSummary(pack, { id: 'a'.repeat(60), version: '1.0.0' }).kinds).toEqual([]);
  });

  it('names a provider the chart list knows (the two lists are held equal)', () => {
    expect([...DIAGRAM_PROVIDERS].sort()).toEqual([...CHART_PROVIDER_IDS].sort());
  });
});

describe('the P2 lint of the pack strings', () => {
  it('warns about a judgement word in a text, a name and a credit, and still accepts the pack', () => {
    const r = review(
      diagram({
        name: { en: 'A lucky ring', 'zh-CN': '吉环' },
        credits: [credit({ attribution: 'Layout by A, you will like it' })],
        nodes: [textNode('A favourable sign')],
      }),
    );
    expect(r.ok).toBe(true);
    expect(r.summary).not.toBeNull();
    const where = r.warnings.map((w) => `${w.pointer} ${w.category}:${w.word}`);
    expect(where).toContain('/name/en value:lucky');
    expect(where).toContain('/name/zh-CN value:吉');
    expect(where).toContain('/credits/0/attribution second-person:you');
    expect(where).toContain('/credits/0/attribution predictive:will');
    expect(where.some((w) => w.endsWith('/text value:favourable'))).toBe(true);
    for (const w of r.warnings) {
      expect(DiagramWarning.parse(w)).toEqual(w);
      expect(w.file).toBe('./diagram.yaml');
    }
    expect(DiagramImportReview.parse(r)).toEqual(r);
  });

  it('does not lint identifiers: a key, a pointer or a kind that holds a flagged word is not prose', () => {
    const r = review(
      diagram({
        kind: 'you-will',
        reads: ['/kua/number', '/you/will/be-lucky'],
        nodes: [
          {
            ...textNode('Plain'),
            key: 'you.will.be.lucky',
            text: { fn: 'fmt', args: [{ ptr: '/kua/number' }, 'int'] },
          },
        ],
      }),
    );
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([]);
  });

  it('lists a string once for each word, by place, and does not repeat the string', () => {
    const phrase = 'You should be lucky, you really should';
    const r = review(diagram({ nodes: [textNode(phrase)] }));
    const mine = r.warnings.filter((w) => w.pointer === '/nodes/0/text');
    expect(mine.map((w) => w.word)).toEqual(['you', 'should', 'lucky']);
    expect(JSON.stringify(r.warnings)).not.toContain(phrase);
  });

  it('caps the list', () => {
    const many = Array.from({ length: 150 }, (_, i) => ({ ...textNode('lucky'), key: `t${i}` }));
    expect(review(diagram({ nodes: many })).warnings).toHaveLength(REVIEW_MAX_WARNINGS);
  });
});

describe('a refused pack', () => {
  it('gives the findings, the id, no summary and no warning, and still needs the acknowledgement', () => {
    const r = review(
      diagram({
        name: 'A lucky ring',
        credits: [],
        nodes: [{ ...textNode('x'), href: 'https://example.org/a.png' }],
      }),
    );
    expect(r.ok).toBe(false);
    expect(r.id).toBe('diagram-demo');
    expect(r.summary).toBeNull();
    expect(r.warnings).toEqual([]);
    expect(r.problems.length).toBeGreaterThan(0);
    for (const p of r.problems) expect(p.code).toBe('SCHEMA');
    expect(r.needs_ack).toBe(true);
    expect(DiagramImportReview.parse(r)).toEqual(r);
  });

  it('refuses a pack whose kind id would be over 64 characters, with the loader finding', () => {
    const r = review(diagram(), { packId: 'a'.repeat(60) });
    expect(r.ok).toBe(false);
    expect(r.problems.map((p) => p.message).join(' ')).toMatch(/not a valid kind id/);
  });

  it('refuses a file that is no diagram, and a document of no pack at all', () => {
    expect(diagramImportReview({ './art.yaml': {} }).ok).toBe(false);
    expect(review({} as Doc).ok).toBe(false);
  });
});

describe('the acknowledgement', () => {
  const meta = { id: 'diagram-demo', version: '1.0.0', hash: `sha256:${'a'.repeat(64)}` };
  it('holds the pack, its hash, the licences and uses, and the acknowledgement, and nothing else', () => {
    const credits = [credit(), credit({ what: 'art', licence: 'CC-BY-4.0', use: 'personal' })];
    const ack = diagramAck(meta, credits);
    expect(ack).toEqual({
      ...meta,
      credits: [
        { what: 'layout', licence: 'CC0-1.0', use: 'shared' },
        { what: 'art', licence: 'CC-BY-4.0', use: 'personal' },
      ],
      acknowledged: true,
    });
    expect(DiagramAck.parse(ack)).toEqual(ack);
    const text = JSON.stringify(ack);
    expect(text).not.toContain('Layout by A');
    expect(text).not.toContain('"author"');
  });
  it('is strict: an extra key, a missing acknowledgement or a bad hash is refused', () => {
    const ok = diagramAck(meta, [credit()]);
    expect(DiagramAck.safeParse({ ...ok, name: 'x' }).success).toBe(false);
    expect(DiagramAck.safeParse({ ...ok, acknowledged: false }).success).toBe(false);
    expect(DiagramAck.safeParse({ ...ok, hash: 'abc' }).success).toBe(false);
    expect(
      DiagramAck.safeParse({
        ...ok,
        credits: [{ what: 'art', licence: 'x', use: 'shared', author: 'A' }],
      }).success,
    ).toBe(false);
  });
});
