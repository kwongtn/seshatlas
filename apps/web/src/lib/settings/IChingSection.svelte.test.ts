// The Settings section for how I Ching casts are shown and entered (ADR-0161).
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { i18n } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import IChingSection from './IChingSection.svelte';

afterEach(() => {
  settings.reset();
  i18n.locale = 'en';
});

async function withSettings(initial = fx.settings()) {
  let stored = initial;
  const api = installFakeApi({
    'GET /api/settings': () => stored,
    'PUT /api/settings': ({ body }) => {
      stored = { ...stored, ...body, updated_at: '2026-10-31T17:48:00+08:00' };
      return stored;
    },
  });
  await settings.load(true);
  return api;
}

const region = () => within(screen.getByRole('region', { name: 'I Ching' }));

describe('IChingSection', () => {
  it('opens on the traditional way when the document has no iching group', async () => {
    await withSettings();
    render(IChingSection);
    const r = region();
    expect(r.getByRole('combobox', { name: 'Hexagram order' })).toHaveValue('king-wen');
    expect(r.getByRole('combobox', { name: 'Where the three hexagrams sit' })).toHaveValue(
      'primary,relating,nuclear',
    );
    expect(r.getByRole('radio', { name: 'Stacked' })).toBeChecked();
    expect(r.getByRole('radio', { name: /^Traditional/ })).toBeChecked();
    expect(r.getByRole('radio', { name: /^6 and 9 change/ })).toBeChecked();
    expect(r.getByRole('radio', { name: 'Bottom line first' })).toBeChecked();
  });

  it('opens on what is stored', async () => {
    await withSettings(
      fx.settings({
        iching: {
          hexagram_order: 'mawangdui',
          hexagram_sequence: ['nuclear', 'primary', 'relating'],
          hexagram_flow: 'row',
          changing_mark: 'dot',
          changing_lines: 'none',
          entry_from: 'top',
        },
      }),
    );
    render(IChingSection);
    const r = region();
    expect(r.getByRole('combobox', { name: 'Hexagram order' })).toHaveValue('mawangdui');
    expect(r.getByRole('combobox', { name: 'Where the three hexagrams sit' })).toHaveValue(
      'nuclear,primary,relating',
    );
    expect(r.getByRole('radio', { name: /^Side by side/ })).toBeChecked();
    expect(r.getByRole('radio', { name: /^A dot/ })).toBeChecked();
    expect(r.getByRole('radio', { name: /^No line changes/ })).toBeChecked();
    expect(r.getByRole('radio', { name: 'Top line first' })).toBeChecked();
  });

  it('saves all six choices and keeps the rest of the document', async () => {
    const api = await withSettings();
    render(IChingSection);
    const user = userEvent.setup({ delay: null });
    const r = region();
    await user.selectOptions(r.getByRole('combobox', { name: 'Hexagram order' }), 'fu-xi');
    await user.selectOptions(
      r.getByRole('combobox', { name: 'Where the three hexagrams sit' }),
      'nuclear,primary,relating',
    );
    await user.click(r.getByRole('radio', { name: /^Side by side/ }));
    await user.click(r.getByRole('radio', { name: /^A cross/ }));
    await user.click(r.getByRole('radio', { name: /^7 and 8 change/ }));
    await user.click(r.getByRole('radio', { name: 'Top line first' }));
    await user.click(screen.getByRole('button', { name: 'Save: I Ching' }));

    const call = api.callsTo('PUT /api/settings').at(-1);
    expect((call?.input as { body?: { iching?: unknown } } | undefined)?.body?.iching).toEqual({
      hexagram_order: 'fu-xi',
      hexagram_sequence: ['nuclear', 'primary', 'relating'],
      hexagram_flow: 'row',
      changing_mark: 'cross',
      changing_lines: 'reversed',
      entry_from: 'top',
    });
    expect(call?.input).toMatchObject({
      body: { name: 'Mei', default_deck_id: 'rws-1909', show_streaks: false },
    });
    await waitFor(() => expect(settings.current?.iching?.hexagram_order).toBe('fu-xi'));
  });

  it('sends the traditional defaults in full when nothing was changed', async () => {
    const api = await withSettings();
    render(IChingSection);
    await userEvent.setup({ delay: null }).click(screen.getByRole('button', { name: /^Save/ }));
    expect(api.callsTo('PUT /api/settings').at(-1)?.input).toMatchObject({
      body: {
        iching: {
          hexagram_order: 'king-wen',
          hexagram_sequence: ['primary', 'relating', 'nuclear'],
          hexagram_flow: 'column',
          changing_mark: 'traditional',
          changing_lines: 'usual',
          entry_from: 'bottom',
        },
      },
    });
  });

  it('draws the mark preview from the draft choice, before anything is saved', async () => {
    const api = await withSettings();
    const { container } = render(IChingSection);
    const user = userEvent.setup({ delay: null });
    const figure = () => container.querySelector('svg.fig');
    const count = (sel: string) => figure()?.querySelectorAll(sel).length;

    expect(figure()).toHaveAttribute('aria-hidden', 'true'); // the text beside it says what it shows
    expect([count('.ring'), count('.cross'), count('.dot')]).toEqual([1, 1, 0]);
    await user.click(screen.getByRole('radio', { name: /^A dot/ }));
    expect([count('.ring'), count('.cross'), count('.dot')]).toEqual([0, 0, 2]);
    await user.click(screen.getByRole('radio', { name: /^A cross/ }));
    expect([count('.ring'), count('.cross'), count('.dot')]).toEqual([0, 2, 0]);
    expect(api.callsTo('PUT /api/settings')).toHaveLength(0);
  });

  it('has no axe violations, in English and in Chinese', async () => {
    await withSettings();
    const { unmount } = render(IChingSection);
    expect(await axeViolations()).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    render(IChingSection);
    const r = within(screen.getByRole('region', { name: '易经' }));
    expect(r.getByRole('combobox', { name: '卦序' })).toHaveValue('king-wen');
    expect(
      r.getByRole('combobox', { name: '三个卦的位置' }).querySelector('option:checked'),
    ).toHaveTextContent('本卦、之卦、互卦');
    expect(r.getByRole('radio', { name: '先输入初爻（最下面）' })).toBeChecked();
    expect(await axeViolations()).toEqual([]);
  });
});
