// The stack's own guard (the kit's `clock-guard.test.ts` covers the time, the network, storage and the engines for the whole folder): the
// stack's sources import no chart engine or provider function from core (the browser has none), only the pure learners' functions, the
// contracts and the clock formatting. The test helpers are the one place that runs the providers.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = import.meta.dirname;
const sources = readdirSync(DIR)
  .filter((f) => /\.(ts|svelte)$/.test(f) && !/\.test\.ts$/.test(f) && f !== 'test-data.ts')
  .map((f) => ({ f, text: readFileSync(join(DIR, f), 'utf8') }));

describe('the stack in the browser', () => {
  it('scans its own sources', () => {
    expect(sources.length).toBeGreaterThan(12);
  });
  it('imports no engine or provider function from core', () => {
    const banned =
      /\b(ziweiFlow|ziweiAxis|ziweiFacts|baziFlow|baziFacts|westernFacts|setEphemerisBackend|iztro)\b/;
    const found = sources
      .filter(({ text }) => {
        const imports = [
          ...text.matchAll(/import\s+(?!type\b)\{([^}]*)\}\s+from\s+['"]@seshatlas\/core/g),
        ];
        return imports.some((m) => banned.test(m[1] ?? ''));
      })
      .map((s) => s.f);
    expect(found).toEqual([]);
  });
  it('asks only for the 紫微 flow, never for a sub-layer or the sky', () => {
    const client = sources.find((s) => s.f === 'flow-client.ts')?.text ?? '';
    expect(client).toMatch(/\/api\/learn\/flow/);
    expect(client).not.toMatch(/sky-window|liu_fen|liu_miao/);
  });
});
