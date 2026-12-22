import { mergeMethodData, type ReadingDetail } from '@seshatlas/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedIn, readingDetail } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { resetMethodCache } from '../methods/api.js';
import { loadRulePacks } from './load.js';
import { ruleInput, ruleMatches } from './match.js';

// Two data files, merged as the data route serves them (no `schema`, no `method`).
const merged = mergeMethodData({
  './a.yaml': {
    schema: 'seshatlas/method-data/v1',
    method: 'rules',
    rules: [
      { id: 'work', label: { en: 'Work' }, when: { reading: { tags: ['work'] } } },
      { id: 'open', label: { en: 'Open' }, when: { prediction: { status: 'open' } } },
    ],
  },
}) as Record<string, unknown>;

const pack = (ref: string, adapter = 'rules') => ({
  id: ref.split('@')[0] as string,
  name: ref,
  version: '1.0.0',
  ref,
  adapter,
  input_kind: 'none' as const,
  source: 'import' as const,
});

function api(packs: ReturnType<typeof pack>[], bad: string[] = []) {
  return installFakeApi({
    'GET /api/methods': () => ({ items: packs }),
    'GET /api/methods/:ref/data': (input) => {
      const { ref } = (input as { params: { ref: string } }).params;
      if (bad.includes(ref)) throw new Error('down');
      return { ...pack(ref), data: merged };
    },
  });
}

beforeEach(() => {
  session.set(loggedIn);
  resetMethodCache();
});

describe('loadRulePacks', () => {
  it('reads only the rules packs, from the merged data', async () => {
    const fake = api([pack('mine@1.0.0'), pack('iching@1.0.0', 'iching')]);
    const packs = await loadRulePacks();
    expect(packs.map((p) => [p.ref, p.rules.map((r) => r.id)])).toEqual([
      ['mine@1.0.0', ['work', 'open']],
    ]);
    expect(fake.callsTo('GET /api/methods/:ref/data')).toHaveLength(1);
  });

  it('is empty without a rules pack or when the list fails, and one bad pack hides only itself', async () => {
    api([]);
    expect(await loadRulePacks()).toEqual([]);
    installFakeApi({});
    expect(await loadRulePacks()).toEqual([]);
    api([pack('bad@1.0.0'), pack('mine@1.0.0')], ['bad@1.0.0']);
    expect((await loadRulePacks()).map((p) => p.ref)).toEqual(['mine@1.0.0']);
  });
});

describe('ruleInput', () => {
  const base = readingDetail([]);
  const detail = (status: string): ReadingDetail =>
    ({
      ...base,
      interpretations: [{ id: 'i1', status }],
      predictions: [{ interpretation_id: 'i1', status: 'open', text: 'x' }],
    }) as unknown as ReadingDetail;

  it('gives the rules accepted predictions only', () => {
    expect(ruleInput(detail('accepted')).predictions).toHaveLength(1);
    expect(ruleInput(detail('pending')).predictions).toEqual([]);
  });

  it('has a cast for an I Ching reading with six values only', () => {
    const cast = { lines: [7, 7, 8, 7, 7, 6] };
    expect(ruleInput(readingDetail([], { cast })).cast).toBeNull();
    expect(ruleInput(readingDetail([], { method: 'iching', cast })).cast).toEqual(cast.lines);
    expect(
      ruleInput(readingDetail([], { method: 'iching', cast: { lines: [7] } })).cast,
    ).toBeNull();
    expect(ruleInput(readingDetail([], { method: 'iching', cast }), 'upper').half).toBe('upper');
  });

  it('keys matches by pack, so two packs may share a rule id', async () => {
    api([pack('one@1.0.0'), pack('two@1.0.0')]);
    const matches = ruleMatches(await loadRulePacks(), ruleInput(base));
    expect(matches.map((m) => m.key)).toEqual(['one@1.0.0/work', 'two@1.0.0/work']);
  });
});
