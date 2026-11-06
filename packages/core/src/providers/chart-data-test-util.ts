// Test helper (not exported): reads a chart-data pack from a folder, the way the installer does.
import { join } from 'node:path';
import type { EntityBirth } from '../domain/entity.js';
import { readPackDir } from '../node.js';
import { parsePack } from '../packs/pack.js';
import type { LoadedMethod } from '../packs/types.js';
import { zonedTimestamp } from '../time.js';
import type { ProviderInput, ProviderOptions } from './types.js';

export const REPO = join(import.meta.dirname, '../../../..');
export const BUILTIN = (id: string) => join(REPO, 'packages/packs/methods', id);

/** The loaded method pack of a folder; throws with the issues if the loader refuses it. */
export async function loadChartPack(
  dir: string,
): Promise<{ data: LoadedMethod['data']; ref: string; warnings: string[] }> {
  const result = parsePack(await readPackDir(dir));
  if (!result.ok)
    throw new Error(
      `pack refused: ${result.errors.map((e) => `${e.code} ${e.message}`).join('; ')}`,
    );
  const m = result.packs.find((p): p is LoadedMethod => p.kind === 'method');
  if (!m) throw new Error('no method pack');
  return {
    data: m.data,
    ref: `${m.manifest.id}@${m.manifest.version}`,
    warnings: result.warnings.map((w) => w.code),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');
/** 132 births from a small linear generator: every year, month and hour class, both genders, a few with minutes near 23:00. */
export function births(): { input: ProviderInput; opts: ProviderOptions }[] {
  let x = 20261105;
  const next = (n: number) => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x % n;
  };
  const langs = ['zh-CN', 'zh-TW', 'en'] as const;
  return Array.from({ length: 132 }, (_, i) => {
    const y = 1931 + next(118);
    const hour = i % 11 === 0 ? 23 : next(24);
    const birth: EntityBirth = {
      datetime: zonedTimestamp(
        `${y}-${pad(1 + next(12))}-${pad(1 + next(28))}T${pad(hour)}:${pad(next(60))}:00`,
        'Asia/Shanghai',
      ),
      tz: 'Asia/Shanghai',
      time_known: 'exact',
    };
    return {
      input: {
        occurred_at: '2026-11-05T12:00:00+08:00',
        tz: 'Asia/Shanghai',
        birth,
        gender: i % 2 ? 'female' : 'male',
      },
      opts: {
        language: langs[i % 3],
        year_divide: i % 4 === 1 ? 'exact' : 'normal',
        horoscope_divide: i % 3 === 1 ? 'exact' : 'normal',
        fix_leap: i % 5 !== 0,
        late_zi_next_day: i % 2 === 0,
      },
    };
  });
}
