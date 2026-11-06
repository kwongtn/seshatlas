// The bundle renderer picks the reading's adapter: `## Method facts` for every method, tarot unchanged.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { BundleInput, BundlePlacement } from '../bundle/input.js';
import { renderBundle } from '../bundle/render.js';
import { BundleSidecar, bundleJsonSchemaText } from '../bundle/sidecar.js';
import { ichingData, NAMES } from './test-data.js';

const root = join(import.meta.dirname, '../../../..');
const base: BundleInput = parse(
  readFileSync(join(root, 'fixtures/bundles/single-card-minimal/input.yaml'), 'utf8'),
).input;
const NONE = { type: 'none' as const };

function render(patch: Partial<BundleInput>, reading: Record<string, unknown>, chain = ['en']) {
  const input = {
    ...structuredClone(base),
    locale_chain: chain,
    ...patch,
    reading: { ...structuredClone(base.reading), ...reading },
  } as BundleInput;
  const r = renderBundle(input, { variant: 'full' });
  if (!r.ok) throw new Error('refused');
  return r.render;
}

function facts(markdown: string) {
  const at = markdown.indexOf('## Method facts');
  return at < 0 ? null : markdown.slice(at).split('\n\n## ')[0];
}

function validSidecar(json: unknown) {
  expect(BundleSidecar.safeParse(json).success).toBe(true);
  const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true });
  addFormats(ajv);
  expect(ajv.compile(JSON.parse(bundleJsonSchemaText()))(json)).toBe(true);
}

describe('bundle method facts', () => {
  it('iching: the cast, its hexagrams and the sidecar', () => {
    const r = render(
      { deck: null, spread: null, placements: [], method_data: ichingData() },
      {
        method: 'iching',
        deck_ref: null,
        spread_ref: null,
        cast: { technique: 'three-coin', lines: [9, 7, 7, 7, 7, 7], note: 'private words' },
      },
    );
    expect(facts(r.markdown)).toBe(
      [
        '## Method facts',
        '',
        '- Cast (three-coin), lines from bottom to top: 9 7 7 7 7 7 (6 and 9 are changing).',
        '- Primary hexagram: 1 The Creative (Heaven); lower trigram ☰ Heaven, upper trigram ☰ Heaven.',
        '- Changing lines: 1 (bottom).',
        '- Relating hexagram: 44 Coming to Meet; lower trigram ☴ Wind, upper trigram ☰ Heaven.',
        '- Nuclear hexagram: 1 The Creative (Heaven); lower trigram ☰ Heaven, upper trigram ☰ Heaven.',
        '',
        'Derived from the recorded cast; facts only, no interpretation.',
      ].join('\n'),
    );
    expect(r.markdown).not.toContain('private words');
    expect(r.json.facts).toMatchObject({ adapter: 'iching', changing: [1] });
    expect(JSON.stringify(r.json)).not.toContain('private words');
    validSidecar(r.json);
  });

  it('iching without a usable cast leaves the section out', () => {
    const r = render(
      { deck: null, spread: null, placements: [], method_data: ichingData() },
      { method: 'iching', deck_ref: null, spread_ref: null, cast: null },
    );
    expect(facts(r.markdown)).toBeNull();
    expect(r.json.facts).toBeNull();
  });

  const card = (n: number): BundlePlacement => {
    const [en, zh] = NAMES[n - 1] as readonly [string, string];
    return {
      id: `0192f4c0-0001-7000-8000-00000000000${n}`,
      role: 'position',
      position_key: `r${Math.ceil(n / 3)}c${((n - 1) % 3) + 1}`,
      clarifies: null,
      card_ref: `len9/0${n}`,
      deck_override: null,
      rotation_deg: 0,
      orientation_key: 'upright',
      sequence: n,
      face_down: false,
      note: null,
      card: { key: `0${n}`, canonical: `lenormand:0${n}`, name: { en, 'zh-CN': zh }, number: n },
      orientation_model: NONE,
      meaning: null,
    };
  };
  const lenormand = {
    deck: {
      ref: 'len9@1.0.0',
      name: { en: 'Nine' },
      default_locale: 'en',
      orientation_model: NONE,
      meanings_in_bundle: true,
    },
    spread: {
      ref: 'box@1.0.0',
      name: { en: 'Box' },
      positions: Array.from({ length: 9 }, (_, i) => ({
        key: `r${Math.floor(i / 3) + 1}c${(i % 3) + 1}`,
        order: i + 1,
        row: Math.floor(i / 3) + 1,
        col: (i % 3) + 1,
        house: i + 1,
      })),
    },
    placements: [
      ...Array.from({ length: 9 }, (_, i) => card(i + 1)),
      {
        ...card(5),
        id: '0192f4c0-0001-7000-8000-0000000000aa',
        role: 'significator' as const,
        position_key: null,
        sequence: 10,
      },
    ],
  } satisfies Partial<BundleInput>;

  it('lenormand: grid facts from the spread cells; zh-CN names follow the locale chain', () => {
    const reading = { method: 'lenormand', deck_ref: 'len9@1.0.0', spread_ref: 'box@1.0.0' };
    const en = render(lenormand as Partial<BundleInput>, reading);
    const text = facts(en.markdown) ?? '';
    expect(text).toContain('- Significator: Tree [r2c2].');
    expect(text).toContain('- Layout: 3×3 grid; 9 cards.');
    expect(en.json.facts).toMatchObject({ adapter: 'lenormand', grid: { rows: 3, cols: 3 } });
    validSidecar(en.json);
    const zh =
      facts(render(lenormand as Partial<BundleInput>, reading, ['zh-CN', 'zh', 'en']).markdown) ??
      '';
    expect(zh).toContain('- Significator: 树 (Tree) [r2c2].');
  });

  it('the minimal variant carries no facts', () => {
    const input = {
      ...structuredClone(base),
      reading: { ...structuredClone(base.reading), method: 'tarot' },
    };
    const r = renderBundle(input as BundleInput, { variant: 'minimal' });
    expect(r.ok && r.render.markdown.includes('## Method facts')).toBe(false);
  });

  it('tarot keeps its sidecar shape (no adapter key)', () => {
    const r = render({}, {});
    expect(r.json.facts).not.toBeNull();
    expect(r.json.facts).not.toHaveProperty('adapter');
    expect(facts(r.markdown)).toMatch(/^## Method facts\n\nSuits: none; majors 1 of 1\./);
  });

  it('is byte-stable', () => {
    const args = [
      { deck: null, spread: null, placements: [], method_data: ichingData() },
      {
        method: 'iching',
        deck_ref: null,
        spread_ref: null,
        cast: { technique: 'yarrow', lines: [6, 8, 7, 9, 8, 7] },
      },
    ] as const;
    expect(render(...args).markdown).toBe(render(...args).markdown);
    expect(render(...args).bundle_hash).toBe(render(...args).bundle_hash);
  });
});
