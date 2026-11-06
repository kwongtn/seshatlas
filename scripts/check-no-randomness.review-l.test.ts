import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs without types
import { findViolations } from './check-no-randomness.mjs';

const flagged = (files: Record<string, string>) => {
  const root = mkdtempSync(join(tmpdir(), 'guard-l-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return new Set<string>(findViolations(root).map((v: string) => v.split(':')[0] as string));
};

// M5 independent review: the guard is a tripwire, not a sandbox. These are the ways around it that a
// careless edit (not an adversary) would take; each must be caught. The ways it cannot catch (a clock in
// a different shape, a hand-rolled generator) are listed in docs/security-review.md.
describe('P1 guard, review additions', () => {
  const caught: Record<string, string> = {
    'an alias of Math': 'const M = Math;\nconst i = M.r' + 'andom();',
    'a destructured random': 'const { r' + 'andom } = Math;',
    'Math and the call on two lines': 'const x = Math\n  .r' + 'andom();',
    'uuid outside ids.ts': "import { v4 } from 'uuid';",
    nanoid: "import { nanoid } from 'nanoid';",
    'a clock as a die': 'const card = Date.now() % 36;',
    'a performance clock as a die': 'const card = performance.now() % 36;',
    'an alias of crypto': 'const c = crypto;',
    'a page script': '<script>Math.r' + 'andom()</script>',
  };
  for (const [name, body] of Object.entries(caught))
    it(`flags ${name}`, () => {
      const file = name === 'a page script' ? 'apps/web/index.html' : 'packages/core/src/x.ts';
      expect(flagged({ [file]: body }).size).toBe(1);
    });

  it('leaves the id file and ordinary code alone', () => {
    expect(
      flagged({
        'packages/core/src/ids.ts': "import { v7 } from 'uuid';",
        'packages/core/src/ok.ts':
          'const t = Date.now();\nconst n = a.length % 36;\nconst m = Math.max(1, 2);',
      }).size,
    ).toBe(0);
  });
});
