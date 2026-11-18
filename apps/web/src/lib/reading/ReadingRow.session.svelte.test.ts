// The Session badge in a list row (M9): a session says so, a reading does not, and the word follows the interface language.
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { readingDetail, readingSummary } from '../../test/fixtures.js';
import { i18n, loadArea } from '../i18n/index.svelte.js';
import ReadingRow from './ReadingRow.svelte';

vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));

const row = (kind: 'reading' | 'daily_draw' | 'session') =>
  readingSummary(readingDetail(undefined, { kind, session: null }));

beforeAll(() => loadArea('professionalSession'));
afterEach(() => {
  i18n.locale = 'en';
});

describe('ReadingRow: the Session badge', () => {
  it('marks a session and nothing else', async () => {
    const { container, unmount } = render(ReadingRow, { reading: row('session') });
    expect(within(container).getByText('Session')).toBeVisible();
    expect(await axeViolations(container)).toEqual([]);
    unmount();
    render(ReadingRow, { reading: row('reading') });
    expect(screen.queryByText('Session')).toBeNull();
    expect(screen.queryByText('Daily card')).toBeNull();
  });

  it('says it in Chinese', () => {
    i18n.locale = 'zh-CN';
    render(ReadingRow, { reading: row('session') });
    expect(screen.getByText('咨询')).toBeVisible();
  });
});
