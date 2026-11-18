import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadArea } from '#lib/i18n/index.svelte.js';
import { load } from './+page.js';

vi.mock('#lib/i18n/index.svelte.js', () => ({ loadArea: vi.fn(() => Promise.resolve()) }));

beforeEach(() => vi.mocked(loadArea).mockClear());

describe('Settings loads the words of its index before it renders', () => {
  it('loads the chart options, the Heavy searches label (rectify) and the Professional section', async () => {
    await load();
    expect(vi.mocked(loadArea).mock.calls.map(([a]) => a)).toEqual([
      'charts',
      'rectify',
      'professionalSettings',
    ]);
  });
});
