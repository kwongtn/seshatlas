import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ContextSnapshot } from '../domain/records.js';
import { LIB_VERSIONS } from './chart.js';
import { baziProvider, westernAstrologyProvider, ziweiProvider } from './registry.js';
import { computeSnapshot } from './snapshot.js';
import type { ProviderInput } from './types.js';

const input: ProviderInput = {
  occurred_at: '2026-11-05T09:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  birth: { datetime: '1990-07-01T12:00:00+01:00', tz: 'Europe/London', time_known: 'exact' },
  gender: 'female',
};

describe('chart providers', () => {
  it('LIB_VERSIONS match the installed packages, so cache keys cannot drift', () => {
    for (const [name, version] of Object.entries(LIB_VERSIONS)) {
      const file = join(import.meta.dirname, '../../node_modules', name, 'package.json');
      expect(JSON.parse(readFileSync(file, 'utf8')).version, name).toBe(version);
    }
  });

  it('produce a valid ContextSnapshot with zh-CN and en text', async () => {
    const id = '0192f3b2-7c1a-7d00-8000-000000000001';
    for (const p of [ziweiProvider, baziProvider, westernAstrologyProvider]) {
      const draft = await computeSnapshot(p, input, {}, { now: '2026-11-05T09:05:00+08:00' });
      expect(ContextSnapshot.parse({ id, ...draft })).toEqual({ id, ...draft });
      expect(Object.keys(draft.rendered_text)).toEqual(['zh-CN', 'en']);
      expect(draft.provider_version).toBe('1');
    }
  });
});
