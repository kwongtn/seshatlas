import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs without types
import { findViolations } from './check-no-randomness.mjs';

function tree(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'guard-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
}

describe('P1 guard', () => {
  it('flags random calls outside the allow-list', () => {
    const root = tree({ 'packages/core/src/spread.ts': 'const i = Math.random();' });
    expect(findViolations(root)).toHaveLength(1);
  });
  it('permits random calls in allow-listed id/auth files', () => {
    const root = tree({
      'packages/core/src/ids.ts': 'crypto.getRandomValues(new Uint8Array(10));',
      'apps/server/src/auth/token.ts': 'randomBytes(32)',
    });
    expect(findViolations(root)).toEqual([]);
  });
  it('flags exported draw/shuffle/pick/random symbols', () => {
    const root = tree({
      'packages/core/src/x.ts': 'export function shuffle() {}\nexport const pickerOpen = 1;',
    });
    expect(findViolations(root)).toHaveLength(1);
  });
  it('flags indirect ways to reach randomness', () => {
    const evasions = [
      "globalThis['Math']['random']();",
      "Math['rand' + 'om']();",
      "const m = await import('node:' + 'crypto');",
      // biome-ignore lint/suspicious/noTemplateCurlyInString: the source text under test
      'const m = await import(`node:${x}`);',
      "import * as nc from 'node:crypto';",
      "import nc from 'crypto';",
      "const nc = require('node:crypto');",
      "import shuffleCards from 'lodash/shuffle';",
      "import { sample } from 'lodash-es';",
      "import seed from 'seedrandom';",
      "new Function('return Ma' + 'th.ran' + 'dom()')();",
      'export default function shuffle() {}',
    ];
    const root = tree(
      Object.fromEntries(evasions.map((line, i) => [`packages/core/src/e${i}.ts`, line])),
    );
    const flagged = new Set(findViolations(root).map((v: string) => v.split(':')[0]));
    expect(flagged.size).toBe(evasions.length);
  });
  it('ignores comments and ordinary crypto imports', () => {
    const root = tree({
      'apps/server/src/x.ts': [
        "import { createHash } from 'node:crypto';",
        '// Zod probes `new Function` once; import(...) in a comment',
        ' * eval( in a doc comment',
        "const mod = await import('./lazy.js');",
      ].join('\n'),
    });
    expect(findViolations(root)).toEqual([]);
  });
  it('passes on the real repository', () => {
    expect(findViolations(join(import.meta.dirname, '..'))).toEqual([]);
  });
});
