import { lunarFacts, moonFacts } from '@seshatlas/core';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { i18n } from '../i18n/index.svelte.js';
import SkyPanel from './SkyPanel.svelte';
import { lunarPayload, moonLitPath, moonPayload, type Snapshot } from './sky.js';

// Chinese New Year 2026 (SPEC §12.2 fixture): 正月初一, year 丙午.
const AT = '2026-02-17T10:00:00+08:00';
const input = { occurred_at: AT, tz: 'Asia/Kuala_Lumpur' };
const snap = (provider_id: string, payload: unknown): Snapshot => ({
  provider_id,
  provider_version: '1.0',
  input_hash: `sha256:${provider_id}`,
  as_of: AT,
  location: null,
  payload: payload as never,
  rendered_text: { en: `${provider_id} text`, 'zh-CN': `${provider_id} 文本` },
  created_at: AT,
});
const SKY = [snap('lunar', lunarFacts(input)), snap('moon', moonFacts(input))];

describe('sky payloads', () => {
  it('reads only payloads of the expected shape', () => {
    expect(lunarPayload(SKY[0])?.date.month_name).toBe('正月');
    expect(lunarPayload(snap('lunar', { date: 1 }))).toBeNull();
    expect(moonPayload(SKY[0])).toBeNull();
    expect(moonPayload(SKY[1])?.phase).toBe('new');
  });

  it('draws the lit part of the moon on the right side while waxing', () => {
    expect(moonLitPath(0, 0, 20)).toBe('');
    // First quarter: half lit, a straight terminator; full: the whole disc.
    expect(moonLitPath(90, 0.5, 20)).toBe('M0 -20 A20 20 0 0 1 0 20 A0 20 0 0 0 0 -20Z');
    expect(moonLitPath(179, 1, 20)).toBe('M0 -20 A20 20 0 0 1 0 20 A20 20 0 0 1 0 -20Z');
    // Waning crescent: lit on the left, terminator bulging towards the lit edge.
    expect(moonLitPath(300, 0.25, 20)).toBe('M0 -20 A20 20 0 0 0 0 20 A10 20 0 0 1 0 -20Z');
  });
});

describe('SkyPanel', () => {
  it('shows the 农历 date, 干支, 节气 and the moon with each provider footer, and recomputes', async () => {
    i18n.locale = 'en';
    const onrecompute = vi.fn(async () => {});
    render(SkyPanel, { snapshots: SKY, tz: 'Asia/Kuala_Lumpur', onrecompute });
    expect(screen.getByRole('heading', { name: 'Calendar and sky' })).toBeInTheDocument();
    expect(screen.getByText('正月初一')).toBeInTheDocument();
    expect(screen.getByText(/^丙午年 \S+月 \S+日 \S+时$/)).toBeInTheDocument();
    expect(screen.getByText('New moon')).toBeInTheDocument();
    expect(
      screen.getByText('Computed by lunar v1.0. This is a calculation, not an interpretation.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Computed by moon v1.0. This is a calculation, not an interpretation.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Recompute' }));
    expect(onrecompute).toHaveBeenCalledOnce();
    expect(await screen.findByText('Recomputed.')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('falls back to the stored text for a provider it does not know', () => {
    i18n.locale = 'zh-CN';
    render(SkyPanel, { snapshots: [snap('ziwei', { anything: true })], tz: 'UTC' });
    expect(screen.getByText('ziwei 文本')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '历法与天象' })).toBeInTheDocument();
    i18n.locale = 'en';
  });
});
