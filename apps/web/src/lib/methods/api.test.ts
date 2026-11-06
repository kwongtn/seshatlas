// Method data is cached per ref: another pack's tables are never reused (ADR-0045).
import { beforeEach, describe, expect, it } from 'vitest';
import { installFakeApi } from '../../test/fake-api.js';
import { activeMethodRef, loadMethodData, resetMethodCache } from './api.js';
import { ichingData } from './iching-fixture.js';

const view = (ref: string) => {
  const [id = '', version = ''] = ref.split('@');
  return {
    id,
    name: id,
    version,
    ref,
    adapter: 'iching',
    input_kind: 'cast' as const,
    source: 'builtin' as const,
    data: ichingData,
  };
};

beforeEach(() => resetMethodCache());

describe('loadMethodData', () => {
  it('asks once per ref, and round-trips a ref with a slash and an @', async () => {
    const fake = installFakeApi({
      'GET /api/methods/:ref/data': ({ params }) => view(params.ref),
    });
    const wilhelm = 'kwongtn/iching-wilhelm@1.0.0';
    const [a, b] = await Promise.all([loadMethodData('iching@1.0.0'), loadMethodData(wilhelm)]);
    expect([a.ref, b.ref]).toEqual(['iching@1.0.0', wilhelm]);
    await loadMethodData(wilhelm);
    expect(
      fake
        .callsTo('GET /api/methods/:ref/data')
        .map((c) => (c.input as { params: { ref: string } }).params.ref),
    ).toEqual(['iching@1.0.0', wilhelm]);
  });
});

describe('activeMethodRef', () => {
  const m = (ref: string, extra: object = {}) => ({
    id: ref.split('@')[0] ?? '',
    name: ref,
    version: '1.0.0',
    ref,
    adapter: 'iching',
    input_kind: 'cast' as const,
    source: 'builtin' as const,
    ...extra,
  });
  it('prefers the active pack, then the default, then the adapter id', () => {
    const list = [m('iching@1.0.0', { default: true }), m('x/y@1.0.0', { active: true })];
    expect(activeMethodRef(list, 'iching')).toBe('x/y@1.0.0');
    expect(activeMethodRef([m('iching@1.0.0', { default: true })], 'iching')).toBe('iching@1.0.0');
    expect(activeMethodRef([m('iching@1.0.0')], 'iching')).toBe('iching');
    expect(activeMethodRef([], 'iching')).toBe('iching');
  });
});
