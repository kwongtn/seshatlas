import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs without types
import { staleness } from './mutation-user-scope.mjs';

// Only fixtures here: the real anchors are checked by running the proof (corepack pnpm mutation:user-scope), which is kept
// out of `pnpm check` on purpose, so a refactor of an anchored line does not turn the check red.
describe('user-scope mutation proof: stale anchors', () => {
  const root = mkdtempSync(join(tmpdir(), 'xu-anchor-'));
  mkdirSync(join(root, 'apps/server/src/x'), { recursive: true });
  writeFileSync(
    join(root, 'apps/server/src/x/once.ts'),
    'a\n.where(eq(t.user_id, userId))\n.get();\n',
  );
  writeFileSync(join(root, 'apps/server/src/x/twice.ts'), 'a\nb\na\n');
  const m = (file: string, find: string) => ({ file: `apps/server/src/${file}`, find });

  it('reports a moved file and an anchor that matches zero or several times as stale', () => {
    expect(staleness(m('x/gone.ts', 'a'), root)).toBe(
      'STALE: apps/server/src/x/gone.ts does not exist',
    );
    expect(staleness(m('x/once.ts', '.all()'), root)).toMatch(
      /^STALE ANCHOR \(matches 0 times in /,
    );
    expect(staleness(m('x/twice.ts', 'a\n'), root)).toMatch(/^STALE ANCHOR \(matches 2 times in /);
    expect(
      staleness(m('x/once.ts', '.where(eq(t.user_id, userId))\n.get();'), root),
    ).toBeUndefined();
  });
});
