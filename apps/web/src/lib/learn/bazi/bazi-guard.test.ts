// The stack's own guard (the kit's `clock-guard.test.ts` covers the time, the network, storage and the engines for the whole folder): the
// stack's sources import no chart engine or provider function from core (the browser has none), only the contracts, the pure learners'
// functions and the clock formatting; the one network file asks for the 八字 flow and nothing finer than a 时辰; no randomness. The test
// helpers are the one place that runs the provider.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = import.meta.dirname;
const sources = readdirSync(DIR)
  .filter((f) => /\.(ts|svelte)$/.test(f) && !/\.test\.ts$/.test(f) && f !== 'test-data.ts')
  .map((f) => ({ f, text: readFileSync(join(DIR, f), 'utf8') }));

describe('the 八字 stack in the browser', () => {
  it('scans its own sources', () => {
    expect(sources.length).toBeGreaterThan(12);
  });
  it('imports no engine or provider function from core', () => {
    const banned =
      /\b(ziweiFlow|ziweiAxis|ziweiFacts|baziFlow|baziFacts|westernFacts|setEphemerisBackend|iztro|lunar)\b/;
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
  it('asks only for the 八字 flow, never for a sub-hour layer, the sky or a 紫微 list', () => {
    const client = sources.find((s) => s.f === 'flow-client.ts')?.text ?? '';
    expect(client).toMatch(/\/api\/learn\/flow/);
    expect(client).not.toMatch(/sky-window|liu_fen|liu_miao|axis/);
    for (const { f, text } of sources) expect(text, f).not.toMatch(/liu_fen|liu_miao|sky-window/);
  });
  it('draws no random number and shuffles nothing', () => {
    // The P1 guard (`corepack pnpm guard`) scans the whole tree for these words, so the pattern is spelled in pieces.
    const source = new RegExp(`${'Math'}\\.${'random'}|getRandom${'Values'}`);
    for (const { f, text } of sources) expect(text, f).not.toMatch(source);
  });
  it('writes no relation mark: there is no relations table (L6c is blocked)', () => {
    for (const { f, text } of sources)
      expect(text, f).not.toMatch(/relations\.yaml|合冲刑害|六合|三合/);
  });
});
