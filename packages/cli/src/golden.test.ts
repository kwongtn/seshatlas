// `seshatctl pack validate` for diagram packs (CP phase 3, ADR-0134 item 9): the pack reader already runs `chartDiagramProblems`; with
// `--golden <folder>` each sample is also drawn and compared with its golden SVG. The goldens are the ones the core tests hold.
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { exitCode, formatReport, validatePath } from './validate.js';

const examples = join(import.meta.dirname, '../../packs/examples/diagram');
const coreGolden = join(import.meta.dirname, '../../core/src/chartviz/diagram-pack/golden');
const maya = join(examples, 'maya-numerals');
const main = join(import.meta.dirname, 'main.ts');
const tsx = join(import.meta.dirname, '../../../node_modules/.bin/tsx');
let tmp = '';
let n = 0;

beforeAll(async () => {
  tmp = await mkdtemp(join(tmpdir(), 'seshatctl-diagram-'));
});
afterAll(async () => {
  await rm(tmp, { recursive: true, force: true });
});

/** A golden folder for maya-numerals: the core goldens under the names the CLI looks for. */
async function goldenFolder(): Promise<string> {
  const dir = join(tmp, `golden-${n++}`);
  await cp(join(tmp, 'empty'), dir, { recursive: true });
  for (const [from, to] of [
    ['typical.default.light', 'typical.svg'],
    ['typical.default.dark', 'typical.dark.svg'],
    ['typical.default.print', 'typical.print.svg'],
    ['extremes.default.light', 'extremes.svg'],
  ] as const)
    await cp(join(coreGolden, `maya-numerals.${from}.svg`), join(dir, to));
  return dir;
}
beforeAll(async () => {
  await (await import('node:fs/promises')).mkdir(join(tmp, 'empty'));
});

describe('a diagram pack', () => {
  test('is checked by the pack reader: an example pack is valid, a pack with an unknown key is refused', async () => {
    const ok = await validatePath(maya);
    expect(ok).toMatchObject({ ok: true, errors: [], warnings: [] });
    expect(ok.golden).toBeUndefined();
    expect(exitCode(ok)).toBe(0);

    const bad = join(tmp, 'bad-pack');
    await cp(maya, bad, { recursive: true });
    const file = join(bad, 'diagram.yaml');
    await writeFile(file, `${await readFile(file, 'utf8')}\nhref: https://example.org/a.png\n`);
    const r = await validatePath(bad);
    expect(exitCode(r)).toBe(2);
    expect(r.errors.map((e) => e.code)).toContain('SCHEMA');
    expect(r.errors.some((e) => /href/.test(e.message))).toBe(true);
    // A refused pack is not drawn: the golden folder is not even read.
    const withGolden = await validatePath(bad, { golden: join(tmp, 'nope') });
    expect(withGolden.golden).toBeUndefined();
  });
});

describe('--golden', () => {
  test('a pack whose samples are drawn as the goldens say is valid, exit 0', async () => {
    const r = await validatePath(maya, { golden: await goldenFolder() });
    expect(r).toMatchObject({ ok: true, errors: [], warnings: [] });
    expect(r.golden).toBeUndefined();
    expect(exitCode(r)).toBe(0);
    expect(formatReport(r, false)).toContain('✓');
  });

  test('one changed byte in a golden is an error with the file and the position, exit 2 (mutation: a golden that is wrong must fail)', async () => {
    const dir = await goldenFolder();
    const file = join(dir, 'typical.svg');
    const svg = await readFile(file, 'utf8');
    const at = svg.indexOf('viewBox');
    expect(at).toBeGreaterThan(0);
    await writeFile(file, `${svg.slice(0, at)}V${svg.slice(at + 1)}`);
    const r = await validatePath(maya, { golden: dir });
    expect(r.ok).toBe(false);
    expect(r.golden).toEqual([
      {
        severity: 'error',
        file: 'typical.svg',
        message: expect.stringContaining(`first difference at character ${at}`),
      },
    ]);
    expect(exitCode(r)).toBe(2);
    const text = formatReport(r, false);
    expect(text).toContain('typical.svg');
    expect(text).toContain('GOLDEN');
    expect(text).toContain('1 error, 0 warnings.');
    expect(text).not.toContain('cannot be installed');
    expect(text).not.toContain('viewBox'); // never prints a drawing
  });

  test('another theme is compared on its own, and a sample with no golden or a golden with no sample is a warning, exit 1', async () => {
    const dir = await goldenFolder();
    await writeFile(join(dir, 'typical.dark.svg'), 'not a drawing');
    const dark = await validatePath(maya, { golden: dir });
    expect(dark.golden?.map((g) => [g.severity, g.file])).toEqual([['error', 'typical.dark.svg']]);

    const warn = await goldenFolder();
    await rm(join(warn, 'extremes.svg'));
    await writeFile(join(warn, 'ghost.svg'), '<svg/>');
    const r = await validatePath(maya, { golden: warn });
    expect(r.golden?.map((g) => [g.severity, g.file])).toEqual([
      ['warning', 'samples/extremes.json'],
      ['warning', 'ghost.svg'],
    ]);
    expect(r.ok).toBe(true);
    expect(exitCode(r)).toBe(1);
    expect(formatReport(r, false)).toContain('valid (0 errors, 2 warnings)');
  });

  test('a folder that cannot be read, or a pack that is no diagram pack, is an error', async () => {
    const missing = await validatePath(maya, { golden: join(tmp, 'does-not-exist') });
    expect(missing.golden?.[0]).toMatchObject({ severity: 'error' });
    expect(exitCode(missing)).toBe(2);
    const fixtures = join(import.meta.dirname, '../../../fixtures/packs');
    const deck = await validatePath(join(fixtures, 'valid/round-deck'), {
      golden: await goldenFolder(),
    });
    expect(deck.golden).toEqual([
      expect.objectContaining({
        severity: 'error',
        message: expect.stringContaining('no chart-diagram'),
      }),
    ]);
    expect(exitCode(deck)).toBe(2);
  });

  test('the binary takes --golden: exit 0, exit 2 on a difference, and the report is in --json', async () => {
    const run = async (...args: string[]) => {
      try {
        const { stdout } = await promisify(execFile)(tsx, [main, ...args]);
        return { code: 0, stdout };
      } catch (e) {
        const err = e as { code: number; stdout: string };
        return { code: err.code, stdout: err.stdout };
      }
    };
    const dir = await goldenFolder();
    expect((await run('pack', 'validate', maya, '--golden', dir)).code).toBe(0);
    await writeFile(join(dir, 'extremes.svg'), 'x');
    const bad = await run('pack', 'validate', maya, '--golden', dir, '--json');
    expect(bad.code).toBe(2);
    expect(JSON.parse(bad.stdout).golden).toEqual([
      expect.objectContaining({ severity: 'error', file: 'extremes.svg' }),
    ]);
  }, 30_000);
});
