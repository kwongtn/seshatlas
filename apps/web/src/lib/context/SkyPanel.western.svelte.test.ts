// "Calendar and sky" gains the planet table when the reading's context holds a western-astrology snapshot (M6 / W6).
import { westernAstrologyProvider } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { i18n } from '../i18n/index.svelte.js';
import SkyPanel from './SkyPanel.svelte';
import type { Snapshot } from './sky.js';

afterEach(() => {
  i18n.locale = 'en';
});

async function western(payloadOver: object = {}): Promise<Snapshot> {
  const at = '2026-11-05T09:00:00+08:00';
  const payload = await westernAstrologyProvider.compute(
    { occurred_at: at, tz: 'Asia/Kuala_Lumpur' },
    {},
  );
  return {
    provider_id: 'western-astrology',
    provider_version: '1',
    input_hash: 'h',
    as_of: at,
    location: null,
    payload: { ...JSON.parse(JSON.stringify(payload)), ...payloadOver },
    rendered_text: { en: 'raw text', 'zh-CN': '原始文字' },
    created_at: at,
  };
}

describe('SkyPanel with the western sky', () => {
  it('shows the ten planets with sign, degrees and motion, labelled as a calculation', async () => {
    render(SkyPanel, { snapshots: [await western()], tz: 'Asia/Kuala_Lumpur' });
    const table = screen.getByRole('table', { name: /Planets on / });
    expect(within(table).getAllByRole('row')).toHaveLength(11);
    expect(within(table).getByRole('rowheader', { name: 'Mercury' })).toBeInTheDocument();
    expect(screen.getByText('Planets · western sky')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Computed by western-astrology v1. This is a calculation, not an interpretation.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('raw text')).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it('says so, calmly, when the snapshot holds no positions', async () => {
    render(SkyPanel, { snapshots: [await western({ transit: [] })], tz: 'Asia/Kuala_Lumpur' });
    expect(screen.getByText('This snapshot holds no planet positions.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('falls back to the stored text when the payload is not a western chart', async () => {
    render(SkyPanel, { snapshots: [await western({ transit: 'nope' })], tz: 'Asia/Kuala_Lumpur' });
    expect(screen.getByText('raw text')).toBeInTheDocument();
  });

  it('is in Chinese for a zh-CN reader', async () => {
    i18n.locale = 'zh-CN';
    render(SkyPanel, { snapshots: [await western()], tz: 'Asia/Kuala_Lumpur' });
    const table = screen.getByRole('table', { name: /的行星位置/ });
    expect(within(table).getByRole('rowheader', { name: '水星' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
