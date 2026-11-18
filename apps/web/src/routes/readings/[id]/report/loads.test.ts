import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadArea } from '#lib/i18n/index.svelte.js';
import { load as loadBuilder } from './+page.js';
import { load as loadPrint } from './[rid]/+page.js';

vi.mock('#lib/i18n/index.svelte.js', () => ({ loadArea: vi.fn(() => Promise.resolve()) }));

beforeEach(() => vi.mocked(loadArea).mockClear());

describe('the report pages load their words before they render', () => {
  it.each([
    ['builder', loadBuilder],
    ['print view', loadPrint],
  ])('the %s loads the professionalReport area', async (_name, load) => {
    await load();
    expect(vi.mocked(loadArea).mock.calls.map(([a]) => a)).toEqual(['professionalReport']);
  });
});
