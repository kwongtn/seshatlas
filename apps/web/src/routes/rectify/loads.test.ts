import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadArea } from '#lib/i18n/index.svelte.js';
import { load as loadSection } from './+layout.js';
import { load as loadStart } from './+page.js';
import { load as loadCase } from './[id]/+layout.js';
import { load as loadCandidates } from './[id]/candidates/+page.js';
import { load as loadEvents } from './[id]/events/+page.js';
import { load as loadQuestions } from './[id]/questions/+page.js';
import { load as loadReview } from './[id]/review/+page.js';
import { load as loadSetup } from './[id]/setup/+page.js';

vi.mock('#lib/i18n/index.svelte.js', () => ({ loadArea: vi.fn(() => Promise.resolve()) }));

beforeEach(() => vi.mocked(loadArea).mockClear());

describe('the words of Reverse engineer arrive with the route that needs them', () => {
  it.each([
    ['the section', loadSection, ['rectify']],
    ['Start', loadStart, ['rectifyStart']],
    ['a case page', loadCase, ['rectifyRun']],
    ['Set-up', loadSetup, ['rectifySetup']],
    ['Questions', loadQuestions, ['rectifyQuestions', 'rectifyEvents']],
    ['Life events', loadEvents, ['rectifyEvents']],
    ['Candidates', loadCandidates, ['rectifyCandidates']],
    ['Review', loadReview, ['rectifyReview']],
  ] as const)('%s loads %j and nothing else', async (_name, load, areas) => {
    await load();
    expect(vi.mocked(loadArea).mock.calls.map(([a]) => a)).toEqual(areas);
  });
});
