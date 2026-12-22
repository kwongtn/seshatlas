// The reading page with a rules pack: the badge of a regroup rule follows the half the person chooses.
import { type ReadingDetail, regroup } from '@seshatlas/core';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ReadingRoute from '../../routes/readings/[id]/+page.svelte';
import { installFakeApi } from '../../test/fake-api.js';
import { ids, loggedIn, readingDetail } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { setUrl } from '../browse/test-env.svelte.js';
import { resetMethodCache } from '../methods/api.js';
import { ichingData } from '../methods/iching-fixture.js';

vi.mock('$app/state', () => import('../browse/test-env.svelte.js'));
vi.mock('$app/navigation', () => import('../browse/test-env.svelte.js'));
vi.mock('$app/paths', () => ({
  resolve: (route: string, params: Record<string, string> = {}) =>
    route.replace(/\[(\w+)\]/g, (_, k: string) => params[k] ?? ''),
}));

const lines = [7, 9, 8, 7, 6, 8];
const numbersOf = (half: 'lower' | 'upper') => {
  const r = regroup(lines, { half });
  return r.ok ? r.rows.map((x) => x.number) : [];
};
const onlyLower = numbersOf('lower').find((n) => !numbersOf('upper').includes(n)) as number;

const summary = (id: string, adapter: string) => ({
  id,
  name: id,
  version: '1.0.0',
  ref: `${id}@1.0.0`,
  adapter,
  input_kind: 'none' as const,
  source: 'import' as const,
});

beforeEach(() => {
  session.set(loggedIn);
  resetMethodCache();
  setUrl(`/readings/${ids.reading}`, { id: ids.reading });
});

describe('reading page: rules', () => {
  it('badges a regroup match only once the half that gives it is chosen', async () => {
    const base = readingDetail([], { method: 'iching', deck_ref: null, spread_ref: null });
    const detail: ReadingDetail = {
      ...base,
      reading: { ...base.reading, cast: { technique: 'three-coin', lines } },
      deck: null,
      spread: null,
      placements: [],
      facts: { adapter: 'iching' },
    };
    installFakeApi({
      'GET /api/readings/:id': () => detail,
      'GET /api/methods': () => ({ items: [summary('mine', 'rules')] }),
      'GET /api/methods/:ref/data': (input) => {
        const { ref } = (input as { params: { ref: string } }).params;
        return ref === 'mine@1.0.0'
          ? {
              ...summary('mine', 'rules'),
              data: {
                rules: [
                  {
                    id: 'r',
                    label: { en: 'Lower only' },
                    when: { iching: { regroup: onlyLower } },
                  },
                ],
              },
            }
          : { ...summary('iching', 'iching'), data: ichingData };
      },
    });
    render(ReadingRoute);
    await userEvent.click(await screen.findByText('Regrouped halves (半相重组)'));
    await userEvent.click(screen.getByRole('radio', { name: 'Upper half' }));
    expect(screen.queryByText('Lower only')).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'Lower half' }));
    expect(await screen.findByRole('list', { name: 'Matched rules' })).toHaveTextContent(
      'Lower only',
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Upper half' }));
    expect(screen.queryByText('Lower only')).toBeNull();
  });
});
