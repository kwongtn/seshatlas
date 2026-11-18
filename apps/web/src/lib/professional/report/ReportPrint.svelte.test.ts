// The print view of a report (M9 W3, ADR-0072's pattern): one GET and nothing else, a paper palette that is given back, a Print button
// that only calls the browser's print (printing is not an export), and the plain not-found state.
import { AppError } from '@seshatlas/core';
import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { installFakeApi } from '../../../test/fake-api.js';
import { ids } from '../../../test/fixtures.js';
import { loadArea, setUiLocale } from '../../i18n/index.svelte.js';
import ReportPrint from './ReportPrint.svelte';
import { REPORT_ID, reportView } from './test-fixtures.js';

beforeAll(() => loadArea('professionalReport'));
afterEach(async () => {
  delete document.documentElement.dataset.theme;
  await setUiLocale('en');
});

const props = { readingId: ids.reading, reportId: REPORT_ID };

describe('ReportPrint', () => {
  it('reads the frozen report with one GET, in a bare light page, and Print only prints', async () => {
    const user = userEvent.setup({ delay: null });
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const api = installFakeApi({ 'GET /api/reports/:id': () => reportView() });
    document.documentElement.dataset.theme = 'dark';
    const view = render(ReportPrint, props);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Mira Chen · 2026-11-19' }),
    ).toBeVisible();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.title).toBe('Mira Chen · 2026-11-19 · Seshatlas');
    expect(
      screen.getByRole('link', { name: 'Back to the reports of this session' }),
    ).toHaveAttribute('href', `/readings/${ids.reading}/report`);
    expect(screen.getByText(/Use Print, then Save as PDF/)).toBeVisible();
    expect(screen.getByText('The Moon')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Print or save as PDF' }));
    expect(print).toHaveBeenCalledTimes(1);
    // The reading, the person and the settings are not fetched; pressing Print writes nothing (no POST, PUT, PATCH or DELETE).
    expect(api.calls.map((c) => c.key)).toEqual(['GET /api/reports/:id']);
    expect(api.fetch).toHaveBeenCalledTimes(1);

    view.unmount();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('gives a deleted report a plain message', async () => {
    installFakeApi({
      'GET /api/reports/:id': () => {
        throw new AppError('NOT_FOUND');
      },
    });
    render(ReportPrint, props);
    expect(
      await screen.findByText('This report was not found. It may have been deleted.'),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to the reports of this session' })).toBeVisible();
  });

  it('passes axe in English and in Simplified Chinese', async () => {
    installFakeApi({ 'GET /api/reports/:id': () => reportView() });
    render(ReportPrint, props);
    await screen.findByRole('heading', { level: 1 });
    expect(await axeViolations()).toEqual([]);
    await setUiLocale('zh-CN');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '打印或存为 PDF' })).toBeVisible(),
    );
    expect(await axeViolations()).toEqual([]);
  });
});
