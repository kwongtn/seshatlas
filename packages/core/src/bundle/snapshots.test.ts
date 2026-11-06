// Byte-stability contract (SPEC §15 Snapshot): every fixture under fixtures/bundles renders to the
// committed expected.md / expected.json.snap (or refusal.json.snap). A change in output needs new
// snapshots (`vitest -u`) AND a new BUNDLE_RENDERER_VERSION entry in renderer-versions.json.
// JSON snapshots end in `.snap` so Biome never reformats the exact bytes under test.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { BUNDLE_RENDERER_VERSION } from './constants.js';
import { type BundleResult, bundleHash, renderBundle } from './render.js';
import { BundleSidecar, bundleJsonSchemaText } from './sidecar.js';

const root = join(import.meta.dirname, '../../../..');
const dir = join(root, 'fixtures/bundles');
const names = readdirSync(dir, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

function load(name: string) {
  return parse(readFileSync(join(dir, name, 'input.yaml'), 'utf8'));
}

function outputs(r: BundleResult): [string, string][] {
  if (!r.ok) return [['refusal.json.snap', `${JSON.stringify(r, null, 2)}\n`]];
  return [
    ['expected.md', r.render.markdown],
    ['expected.json.snap', `${JSON.stringify(r.render.json, null, 2)}\n`],
  ];
}

const results = new Map(names.map((n) => [n, renderBundle(load(n).input, load(n).options)]));

describe('bundle snapshots', () => {
  it('covers the fixture set the SPEC asks for', () => {
    expect(names).toEqual([
      'client-without-consent',
      'horseshoe-appendix-b',
      'over-budget-trims',
      'round-deck-banded',
      'single-card-minimal',
      'zh-cn-pseudonymize',
    ]);
  });

  it.each(names)('%s matches its snapshot', async (name) => {
    for (const [file, text] of outputs(results.get(name) as BundleResult))
      await expect(text).toMatchFileSnapshot(join(dir, name, file));
  });

  it.each(names)('%s renders the same bytes twice', (name) => {
    const again = renderBundle(load(name).input, load(name).options);
    expect(outputs(again)).toEqual(outputs(results.get(name) as BundleResult));
  });

  it.each(names)('%s sidecar validates (Zod and the generated JSON Schema)', (name) => {
    const r = results.get(name) as BundleResult;
    if (!r.ok) return;
    expect(BundleSidecar.safeParse(r.render.json).success).toBe(true);
    const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true });
    addFormats(ajv);
    const validate = ajv.compile(JSON.parse(bundleJsonSchemaText()));
    expect(validate(r.render.json), JSON.stringify(validate.errors)).toBe(true);
    expect(r.render.bundle_hash).toBe(bundleHash(r.render.markdown));
    expect(r.render.json.bundle_hash).toBe(r.render.bundle_hash);
  });

  it('pins the renderer version to the snapshot digest', () => {
    const all = names.flatMap((n) =>
      outputs(results.get(n) as BundleResult).map(([f, t]) => `${n}/${f}\0${t}`),
    );
    const digest = bundleHash(all.join('\0'));
    const versions: Record<string, string> = JSON.parse(
      readFileSync(join(dir, 'renderer-versions.json'), 'utf8'),
    );
    expect(
      versions[BUNDLE_RENDERER_VERSION],
      `Bundle output changed: bump BUNDLE_RENDERER_VERSION and add "${digest}" for it to fixtures/bundles/renderer-versions.json`,
    ).toBe(digest);
  });
});

describe('schemas/bundle.v1.json', () => {
  it('is generated from BundleSidecar and up to date (pnpm --filter @seshatlas/core gen:bundle-schema)', () => {
    expect(readFileSync(join(root, 'schemas/bundle.v1.json'), 'utf8')).toBe(bundleJsonSchemaText());
  });
});
