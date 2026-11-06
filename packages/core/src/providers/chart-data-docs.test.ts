// The worked examples in docs/CHART-DATA-PACKS.md are real: this test assembles them into packs, loads them like the
// installer, and checks the result the guide promises.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePack } from '../packs/pack.js';
import type { LoadedMethod } from '../packs/types.js';
import { baziFacts } from './bazi.js';
import { REPO } from './chart-data-test-util.js';
import type { ProviderInput } from './types.js';
import { ziweiFacts } from './ziwei.js';

const doc = readFileSync(join(REPO, 'docs/CHART-DATA-PACKS.md'), 'utf8');
/** `# example-pack: ziwei / brightness.yaml` blocks of the guide, as a pack folder. */
function examples(kind: 'ziwei' | 'bazi'): Map<string, string> {
  const files = new Map<string, string>();
  for (const m of doc.matchAll(/```yaml\n# example-pack: (\w+) \/ (\S+)\n([\s\S]*?)```/g))
    if (m[1] === kind) files.set(m[2] ?? '', m[3] ?? '');
  return files;
}
function load(kind: 'ziwei' | 'bazi') {
  const r = parsePack(examples(kind));
  if (!r.ok) throw new Error(r.errors.map((e) => `${e.code}: ${e.message}`).join('; '));
  const m = r.packs.find((p): p is LoadedMethod => p.kind === 'method');
  return { data: m?.data ?? {}, warnings: r.warnings };
}
const input = (datetime: string, gender: 'male' | 'female'): ProviderInput => ({
  occurred_at: '2026-11-05T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  birth: { datetime, tz: 'Asia/Shanghai', time_known: 'exact' },
  gender,
});
const where = (p: Awaited<ReturnType<typeof ziweiFacts>>, star: string) => {
  for (const pal of p.astrolabe.palaces)
    for (const s of [...pal.majorStars, ...pal.minorStars, ...pal.adjectiveStars])
      if (s.name === star)
        return { branch: pal.earthlyBranch, brightness: s.brightness, mutagen: s.mutagen };
  return undefined;
};

describe('docs/CHART-DATA-PACKS.md', () => {
  it('has every example block', () => {
    expect([...examples('ziwei').keys()].sort()).toEqual([
      'auxiliary-stars.yaml',
      'brightness.yaml',
      'method.yaml',
      'schools.yaml',
      'transformations.yaml',
    ]);
    expect([...examples('bazi').keys()].sort()).toEqual([
      'hidden-stems.yaml',
      'method.yaml',
      'schools.yaml',
    ]);
  });

  it('the 紫微 example loads without a warning and does what the guide says', async () => {
    const { data, warnings } = load('ziwei');
    expect(warnings).toEqual([]);
    // 2000-08-16 04:00, a woman, 庚辰 year: 紫微 in 午; 寅时 (index 2).
    const born = input('2000-08-16T04:00:00+08:00', 'female');
    const common = await ziweiFacts(born);
    const mine = await ziweiFacts(born, { chart_data: data, chart_pack: 'my-ziwei@1.0.0' });
    expect(where(common, '紫微')).toMatchObject({ branch: '午', brightness: '庙' });
    expect(where(mine, '紫微')).toMatchObject({ branch: '午', brightness: '平' });
    // 庚: common 太阳禄 武曲权 太阴科 天同忌; the example 天同科 太阴忌.
    expect(where(common, '天同')?.mutagen).toBe('忌');
    expect(where(common, '太阴')?.mutagen).toBe('科');
    expect(where(mine, '天同')?.mutagen).toBe('科');
    expect(where(mine, '太阴')?.mutagen).toBe('忌');
    // 文昌: 戌 - 2 = 申 backward, 戌 + 2 = 子 forward.
    expect(where(common, '文昌')?.branch).toBe('申');
    expect(where(mine, '文昌')?.branch).toBe('子');
    expect(mine.options.year_divide).toBe('exact');
    expect(mine.chart_data?.changes).toEqual([{ star: '文昌', from: '申', to: '子' }]);
    // The school that lists nothing applies nothing.
    const plain = await ziweiFacts(born, { chart_data: data, school: 'plain' });
    expect(where(plain, '紫微')).toEqual(where(common, '紫微'));
    expect(plain.chart_data?.changes).toEqual([]);
  });

  it('the 八字 example loads without a warning and does what the guide says', () => {
    const { data, warnings } = load('bazi');
    expect(warnings).toEqual([]);
    const b = input('2000-01-01T12:00:00+08:00', 'male');
    expect(baziFacts(b, {}).pillars.day.hidden_stems).toEqual(['丁', '己']);
    const mine = baziFacts(b, { chart_data: data });
    expect(mine.pillars.day.hidden_stems).toEqual(['丁']);
    expect(mine.options.late_zi_next_day).toBe(true);
  });
});
