import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { exitCode, formatReport, validatePath } from './validate.js';

const fixtures = join(import.meta.dirname, '../../../fixtures/packs');
const main = join(import.meta.dirname, 'main.ts');
const tsx = join(import.meta.dirname, '../../../node_modules/.bin/tsx');
let tmp = '';

beforeAll(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'seshatctl-'));
});
afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
});

describe('validatePath', () => {
  test('a valid directory', async () => {
    const r = await validatePath(join(fixtures, 'valid/tidal-garden-oracle'));
    expect(r).toMatchObject({ ok: true, errors: [], warnings: [] });
    expect(exitCode(r)).toBe(0);
    expect(formatReport(r, false)).toContain('✓');
  });
  test('errors group by file with line, pointer and hint', async () => {
    const r = await validatePath(join(fixtures, 'invalid/card-key-duplicate'));
    expect(exitCode(r)).toBe(2);
    // The fixture's expect.json is reported as FILE_UNREFERENCED, in its own group.
    const text = formatReport(r, false);
    expect(text).toContain(
      [
        'deck.yaml',
        '  12:7    error   CARD_KEY_DUPLICATE  Card key `one` is used by 2 cards (entries 0, 1).',
        '                  at /cards/1/key',
        '                  hint: Card keys must be unique within a deck.',
        '',
      ].join('\n'),
    );
    expect(text.endsWith(`✗ ${r.path}: 1 error, 1 warning; the pack cannot be installed.\n`)).toBe(
      true,
    );
  });
  test('warnings only exit 1', async () => {
    const dir = join(tmp, 'warn');
    const deck = (await import('node:fs')).readFileSync(
      join(fixtures, 'valid/tidal-garden-oracle/deck.yaml'),
      'utf8',
    );
    await (await import('node:fs/promises')).mkdir(dir);
    await writeFile(join(dir, 'deck.yaml'), deck); // no meanings/en.yaml -> MEANINGS_FILE_MISSING
    const r = await validatePath(dir);
    expect(r.warnings.map((w) => w.code)).toEqual(['MEANINGS_FILE_MISSING']);
    expect(exitCode(r)).toBe(1);
  });
  test('a zip, and a refused zip', async () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    const spread =
      'schema: seshatlas/spread/v1\nid: one\nversion: 1.0.0\nname: One\nlicense: { spdx: CC0-1.0 }\nlayout: { type: none }\npositions: []\n';
    await writeFile(join(tmp, 'ok.zip'), zipSync({ 'my-pack/spread.yaml': enc(spread) }));
    expect(exitCode(await validatePath(join(tmp, 'ok.zip')))).toBe(0);
    await writeFile(
      join(tmp, 'evil.zip'),
      zipSync({ 'spread.yaml': enc(spread), 'run.exe': enc('MZ') }),
    );
    const r = await validatePath(join(tmp, 'evil.zip'));
    expect(r.errors.map((e) => e.code)).toEqual(['FILE_TYPE_NOT_ALLOWED']);
  });
  test('a single manifest file keeps its own name in the report', async () => {
    const file = join(tmp, 'three-card.yaml');
    await writeFile(
      file,
      'schema: seshatlas/spread/v1\nid: three-card\nversion: 1.0.0\nname: Three\nlicense: { spdx: CC0-1.0 }\nlayout: { type: free }\npositions: [{ key: p1, order: 1 }]\n',
    );
    const r = await validatePath(file);
    expect(r.errors.map((e) => [e.code, e.file])).toEqual([
      ['SPREAD_POSITION_XY_MISSING', 'three-card.yaml'],
    ]);
  });
  test('a missing path is an error, not a crash', async () => {
    const r = await validatePath(join(tmp, 'nope'));
    expect(r.errors[0]?.message).toContain('does not exist');
  });
});

test('the binary: exit codes and --json', async () => {
  const run = async (...args: string[]) => {
    try {
      const { stdout } = await promisify(execFile)(tsx, [main, ...args]);
      return { code: 0, stdout };
    } catch (e) {
      const err = e as { code: number; stdout: string };
      return { code: err.code, stdout: err.stdout };
    }
  };
  const ok = await run('pack', 'validate', join(fixtures, 'valid/round-deck'), '--json');
  expect(ok.code).toBe(0);
  expect(JSON.parse(ok.stdout)).toMatchObject({ ok: true, errors: [], warnings: [] });
  const bad = await run('pack', 'validate', join(fixtures, 'invalid/band-gap'));
  expect(bad.code).toBe(2);
  expect(bad.stdout).toContain('BAND_GAP');
  expect((await run('pack', 'validate')).code).toBe(2); // usage error never reads as "warnings only"
  expect((await run('--help')).code).toBe(0);
}, 30_000);
