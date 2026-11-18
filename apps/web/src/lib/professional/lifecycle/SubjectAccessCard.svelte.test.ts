// The subject access card (M9 W3): a plain same-origin download link, and the two existing deletion steps handed back to the page.
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { installFakeApi } from '../../../test/fake-api.js';
import { loadArea, setUiLocale } from '../../i18n/index.svelte.js';
import { uid } from '../../llm/test-fixtures.svelte.js';
import SubjectAccessCard from './SubjectAccessCard.svelte';

beforeAll(() => loadArea('professionalReport'));
afterEach(() => setUiLocale('en'));

const ID = uid('d', 1);
const props = (over: Record<string, unknown> = {}) => ({
  id: ID,
  name: 'Mira Chen',
  trashed: false,
  ontrash: vi.fn(),
  onpurge: vi.fn(),
  ...over,
});

describe('SubjectAccessCard', () => {
  it('downloads the subject export with a plain link and says what is inside', async () => {
    const api = installFakeApi({});
    render(SubjectAccessCard, props());
    const link = await screen.findByRole('link', {
      name: 'Download everything about Mira Chen (.zip)',
    });
    expect(link).toHaveAttribute('href', `/api/entities/${ID}/subject-export`);
    expect(link).toHaveAttribute('download');
    const inside = screen.getByText(/A zip file written for Mira Chen/);
    for (const part of [
      'contact in clear text',
      'consent history',
      'reports',
      'photos',
      'activity list',
      'pseudonyms',
    ])
      expect(inside).toHaveTextContent(part);
    // Showing the card requests nothing; the file is fetched only when the link is followed.
    expect(api.fetch).not.toHaveBeenCalled();
    expect(await axeViolations()).toEqual([]);
  });

  it('explains the two steps and offers the first one while the person is not in the trash', async () => {
    const user = userEvent.setup({ delay: null });
    const p = props();
    render(SubjectAccessCard, p);
    const steps = await screen.findAllByRole('listitem');
    expect(steps).toHaveLength(2);
    expect(steps[0]).toHaveTextContent('Move Mira Chen to the trash. Nothing is deleted yet');
    expect(steps[1]).toHaveTextContent('Delete forever');
    expect(steps[1]).toHaveTextContent('type a code to confirm');
    expect(screen.queryByRole('button', { name: 'Delete forever' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Move to trash' }));
    expect(p.ontrash).toHaveBeenCalledTimes(1);
    expect(p.onpurge).not.toHaveBeenCalled();
  });

  it('offers the second step once the person is in the trash, and only hands it to the page', async () => {
    const user = userEvent.setup({ delay: null });
    const p = props({ trashed: true });
    const api = installFakeApi({});
    render(SubjectAccessCard, p);
    expect(await screen.findByText('Mira Chen is in the trash.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Move to trash' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Delete forever' }));
    expect(p.onpurge).toHaveBeenCalledTimes(1);
    expect(api.fetch).not.toHaveBeenCalled();
  });

  it('reads in Simplified Chinese', async () => {
    installFakeApi({});
    render(SubjectAccessCard, props());
    await screen.findByRole('region', { name: 'Subject access' });
    await setUiLocale('zh-CN');
    expect(
      await screen.findByRole('link', { name: '下载关于Mira Chen的全部内容（.zip）' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: '移到回收站' })).toBeVisible();
    expect(await axeViolations()).toEqual([]);
  });
});
