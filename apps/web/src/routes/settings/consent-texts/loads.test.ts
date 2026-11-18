import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadArea } from '#lib/i18n/index.svelte.js';
import { load } from './+page.js';

vi.mock('#lib/i18n/index.svelte.js', () => ({ loadArea: vi.fn(() => Promise.resolve()) }));

beforeEach(() => vi.mocked(loadArea).mockClear());

describe('the consent texts page loads its words before it renders', () => {
  it('loads the professionalSettings area', async () => {
    await load();
    expect(vi.mocked(loadArea).mock.calls.map(([a]) => a)).toEqual(['professionalSettings']);
  });
});
