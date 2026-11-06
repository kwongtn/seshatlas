import { AppError, type MethodSummary } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Library from '../../routes/library/+page.svelte';
import HexagramTable from '../../routes/library/methods/[id]/+page.svelte';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { rwsDeck, spread } from '../../test/fixtures.js';
import { goto, setUrl } from '../browse/test-env.svelte.js';
import { i18n } from '../i18n/index.svelte.js';
import { resetMethodCache } from './api.js';
import { ichingData } from './iching-fixture.js';

vi.mock('$app/state', () => import('../browse/test-env.svelte.js'));
vi.mock('$app/navigation', () => import('../browse/test-env.svelte.js'));

const iching: MethodSummary = {
  id: 'iching',
  name: 'I Ching',
  version: '1.0.0',
  ref: 'iching@1.0.0',
  adapter: 'iching',
  input_kind: 'cast',
  source: 'builtin',
};
const lenormand: MethodSummary = {
  id: 'lenormand',
  name: 'Lenormand',
  version: '1.0.0',
  ref: 'lenormand@1.0.0',
  adapter: 'lenormand',
  input_kind: 'cards',
  source: 'user',
};

function api(items: MethodSummary[] = [iching, lenormand]) {
  return installFakeApi({
    'GET /api/decks': () => [rwsDeck()],
    'GET /api/spreads': () => [spread('three-card')],
    'GET /api/methods': () => ({ items }),
    'GET /api/methods/:ref/data': ({ params }) => ({
      ...(params.ref.startsWith('lenormand') ? lenormand : iching),
      data: params.ref.startsWith('lenormand') ? {} : ichingData,
    }),
  });
}

beforeEach(() => resetMethodCache());
afterEach(() => {
  i18n.locale = 'en';
});

describe('Library: Methods tab', () => {
  beforeEach(() => setUrl('/library?tab=methods'));

  it('lists installed methods; only the I Ching links to a hexagram table', async () => {
    api();
    render(Library);
    const panel = await screen.findByRole('tabpanel');
    expect(await within(panel).findByRole('link', { name: 'I Ching' })).toHaveAttribute(
      'href',
      '/library/methods/iching',
    );
    const items = within(panel).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Version 1.0.0');
    expect(items[0]).toHaveTextContent('Adapter: iching');
    expect(items[0]).toHaveTextContent('Input: cast lines');
    expect(items[0]).toHaveTextContent('Built in');
    expect(items[1]).toHaveTextContent('Lenormand');
    expect(items[1]).toHaveTextContent('Input: cards');
    expect(items[1]).toHaveTextContent('Made by you');
    expect(within(items[1] as HTMLElement).queryByRole('link')).toBeNull();
    expect(screen.getByRole('tab', { name: /Methods/, selected: true })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('links a pack id with a slash (encoded) and marks the pack new readings use', async () => {
    const wilhelm: MethodSummary = {
      ...iching,
      id: 'kwongtn/iching-wilhelm',
      name: 'I Ching (Wilhelm)',
      ref: 'kwongtn/iching-wilhelm@1.0.0',
      source: 'import',
      active: true,
    };
    api([{ ...iching, default: true }, wilhelm]);
    render(Library);
    const panel = await screen.findByRole('tabpanel');
    expect(await within(panel).findByRole('link', { name: 'I Ching (Wilhelm)' })).toHaveAttribute(
      'href',
      '/library/methods/kwongtn%2Fiching-wilhelm',
    );
    const items = within(panel).getAllByRole('listitem');
    expect(items[0]).not.toHaveTextContent('In use for new readings');
    expect(items[1]).toHaveTextContent('In use for new readings');
  });

  it('keeps the tab in the URL and leaves the other tabs working', async () => {
    api();
    setUrl('/library');
    render(Library);
    await userEvent.click(await screen.findByRole('tab', { name: /Methods/ }));
    expect(goto).toHaveBeenCalledWith('/library?tab=methods', { replace: true, reset: false });
    expect(await screen.findByRole('link', { name: 'I Ching' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Spreads/ }));
    expect(goto).toHaveBeenLastCalledWith('/library?tab=spreads', { replace: true, reset: false });
  });

  it('says so when no method is installed, and when loading fails', async () => {
    api([]);
    const { unmount } = render(Library);
    expect(await screen.findByText('No methods installed')).toBeInTheDocument();
    unmount();
    installFakeApi({
      'GET /api/decks': () => [],
      'GET /api/spreads': () => [],
      'GET /api/methods': () => {
        throw new AppError('NOT_FOUND');
      },
    });
    render(Library);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('is in Chinese with a clean axe run', async () => {
    api();
    i18n.locale = 'zh-CN';
    render(Library);
    expect(await screen.findByRole('link', { name: 'I Ching' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /方法/ })).toBeInTheDocument();
    expect(screen.getByText('输入：手动起卦的六爻')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('Hexagram table', () => {
  beforeEach(() => setUrl('/library/methods/iching', { id: 'iching' }));

  const table = () => screen.getByRole('table', { name: 'The 64 hexagrams, in King Wen order' });
  const numbers = () =>
    within(table())
      .getAllByRole('rowheader')
      .map((h) => Number(h.textContent));

  async function search(text: string) {
    await userEvent.clear(screen.getByRole('searchbox', { name: /Search hexagrams/ }));
    if (text)
      await userEvent.type(screen.getByRole('searchbox', { name: /Search hexagrams/ }), text);
  }

  it('browses all 64 hexagrams with figure, names and trigrams', async () => {
    const fake = api();
    render(HexagramTable);
    expect(await screen.findByRole('heading', { level: 1, name: 'I Ching' })).toBeInTheDocument();
    expect(fake.callsTo('GET /api/methods/:ref/data')[0]?.input).toMatchObject({
      params: { ref: 'iching' },
    });
    expect(screen.getByRole('status')).toHaveTextContent('64 of 64 hexagrams');
    expect(numbers()).toEqual(Array.from({ length: 64 }, (_, i) => i + 1));
    const row = within(table()).getByRole('row', { name: /^11 / });
    expect(row).toHaveTextContent('泰');
    expect(row).toHaveTextContent('Tài');
    expect(row).toHaveTextContent('Flourishing; things open');
    // Upper trigram first, then lower: 11 has Earth over Heaven.
    const cells = within(row).getAllByRole('cell');
    expect(cells.at(-2)).toHaveTextContent('坤');
    expect(cells.at(-1)).toHaveTextContent('乾');
    // The figures are decoration beside the names; the pack's judgment is folded and labelled.
    expect(within(table()).queryAllByRole('img')).toHaveLength(0);
    const classical = within(row).getByText('Classical text').closest('details');
    expect(classical?.open).toBe(false);
    expect(classical).toHaveTextContent('Public domain, from the method pack');
    expect(classical?.querySelector('[lang="zh-Hant"]')).toHaveTextContent('泰：小往大來，吉亨。');
    expect(await axeViolations()).toEqual([]);
  });

  it('loads the table of a pack whose id has a slash', async () => {
    setUrl('/library/methods/kwongtn%2Fiching-wilhelm', { id: 'kwongtn/iching-wilhelm' });
    const fake = api();
    render(HexagramTable);
    await screen.findByRole('table');
    expect(fake.callsTo('GET /api/methods/:ref/data')[0]?.input).toMatchObject({
      params: { ref: 'kwongtn/iching-wilhelm' },
    });
  });

  it('searches by number (exact or prefix), pinyin without tones, English and Chinese', async () => {
    api();
    render(HexagramTable);
    await screen.findByRole('table');

    await search('11');
    expect(numbers()).toEqual([11]);
    expect(screen.getByRole('status')).toHaveTextContent('1 of 64 hexagrams');

    await search('6');
    expect(numbers()).toEqual([6, 60, 61, 62, 63, 64]);

    await search('tai');
    expect(numbers()).toContain(11);
    await search('QIAN');
    expect(numbers()).toEqual(expect.arrayContaining([1, 15]));
    expect(numbers().length).toBeLessThan(10);

    await search('flourishing');
    expect(numbers()).toContain(11);
    await search('RETURN');
    expect(numbers()).toContain(24);

    await search('泰');
    expect(numbers()).toEqual([11]);

    await search('zzzz');
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('No hexagram matches your search.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('0 of 64 hexagrams');

    await search('');
    expect(numbers()).toHaveLength(64);
  });

  it('says there is nothing to browse for a method without a table, and shows load errors', async () => {
    api();
    setUrl('/library/methods/lenormand', { id: 'lenormand' });
    const { unmount } = render(HexagramTable);
    expect(await screen.findByText('This method has no table to browse.')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).toBeNull();
    unmount();

    resetMethodCache();
    installFakeApi({
      'GET /api/methods/:ref/data': () => {
        throw new AppError('NOT_FOUND');
      },
    });
    setUrl('/library/methods/nope', { id: 'nope' });
    render(HexagramTable);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('is in Chinese with a clean axe run', async () => {
    api();
    i18n.locale = 'zh-CN';
    render(HexagramTable);
    expect(await screen.findByRole('searchbox', { name: /搜索卦/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('显示 64 / 64 卦');
    expect(screen.getByRole('table', { name: '六十四卦（文王序）' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
