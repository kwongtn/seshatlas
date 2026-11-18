import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadArea } from '#lib/i18n/index.svelte.js';
import { load as loadPage } from './[id]/+page.js';
import { load as loadEdit } from './[id]/edit/+page.js';
import { load as loadNew } from './new/+page.js';

vi.mock('#lib/i18n/index.svelte.js', () => ({ loadArea: vi.fn(() => Promise.resolve()) }));

beforeEach(() => vi.mocked(loadArea).mockClear());
const areas = () => vi.mocked(loadArea).mock.calls.map(([a]) => a);

describe('the reading routes load the words of sessions (M9) before they render', () => {
  it('the new and edit forms: methods and the session choice and fields', async () => {
    await loadNew();
    expect(areas()).toEqual(['methods', 'professionalSession']);
    vi.mocked(loadArea).mockClear();
    await loadEdit();
    expect(areas()).toEqual(['methods', 'professionalSession']);
  });

  it('the reading page: methods, charts, and the Session badge and card', async () => {
    await loadPage();
    expect(areas()).toEqual(['methods', 'charts', 'professionalSession']);
  });
});
