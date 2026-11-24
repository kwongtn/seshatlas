// The tab list and the first tab of the Charts section (MM.0): the three built-in tabs are always there, in the order of core's
// `CHART_PROVIDER_IDS`, and the first tab shown is the remembered one if it can be had, else the first state that is ok.
// (`EntityCharts.svelte.test.ts` covers the rest of the section.)
import type { ChartState } from '@seshatlas/core';
import { render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import EntityCharts from './EntityCharts.svelte';
import { ASOF, allOk, blocked, chartsFixture, ok } from './test-fixtures.js';

polyfillDialog();

const ZIWEI = '紫微斗数 · Zi Wei Dou Shu';
const BAZI = '八字 · Four Pillars';
const WESTERN = 'Western natal';

async function mount(states: ChartState[]) {
  settingsStore.reset();
  const charts = structuredClone(await chartsFixture('en'));
  const entity = entityView();
  installFakeApi({
    'GET /api/settings': () => settings({ ui_locale: 'en' }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts,
    }),
    'GET /api/methods': () => ({ items: [] }),
  });
  await settingsStore.load();
  render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
}

const tabs = () => screen.getAllByRole('tab').map((t) => t.textContent?.trim());
const selected = () =>
  screen
    .getAllByRole('tab')
    .filter((t) => t.getAttribute('aria-selected') === 'true')
    .map((t) => t.textContent?.trim());

beforeEach(() => localStorage.clear());

describe('the tabs of the Charts section', () => {
  it('lists the three built-in tabs in order and opens on the first one that can be had', async () => {
    await mount(allOk());
    expect(tabs()).toEqual([ZIWEI, BAZI, WESTERN]);
    expect(selected()).toEqual([ZIWEI]);
  });

  it('keeps the three tabs without a state; the missing one says it is not shown, and the selection falls to the first ok tab', async () => {
    await mount([ok('bazi'), ok('western-astrology')]);
    expect(tabs()).toEqual([`${ZIWEI} (not shown)`, BAZI, WESTERN]);
    expect(selected()).toEqual([BAZI]);
  });

  it('opens on the first tab when no chart can be had', async () => {
    await mount([blocked('ziwei', 'gender_missing')]);
    expect(tabs()).toEqual([
      `${ZIWEI} (not shown)`,
      `${BAZI} (not shown)`,
      `${WESTERN} (not shown)`,
    ]);
    expect(selected()).toEqual([`${ZIWEI} (not shown)`]);
  });
});
