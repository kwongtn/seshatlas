// The reference ("ghost") layer on the Western wheel (ADR-0093): drawn under the live chart as decoration (aria-hidden, no mark, no tab stop,
// not in the name), shown and hidden by `showGhost`, steady while a mark is pinned, and the wheel without a reference is the wheel of before.
import { type WesternPayload, ZODIAC_SIGNS } from '@seshatlas/core';
import { ghostDisplacements } from '@seshatlas/core/chartviz';
import { render } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import ChartWheel from './ChartWheel.svelte';
import { westernWithHouses } from './test-fixtures.js';

type Ok = Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;
let reference: WesternPayload;
let live: WesternPayload;
beforeAll(async () => {
  reference = await westernWithHouses({ minor_aspects: true });
  live = JSON.parse(JSON.stringify(reference)) as WesternPayload;
  const n = live.natal as Ok;
  // The Sun and the Moon moved: 3.2 forward, 1.5 back (payload numbers are rounded to 0.01).
  n.bodies = n.bodies.map((b) => {
    const by = b.body === 'sun' ? 3.2 : b.body === 'moon' ? -1.5 : 0;
    if (!by) return b;
    const lon = Math.round(((((b.longitude + by) % 360) + 360) % 360) * 100) / 100;
    return {
      ...b,
      longitude: lon,
      sign: ZODIAC_SIGNS[Math.floor(lon / 30)] as typeof b.sign,
      degree: Math.round((lon % 30) * 100) / 100,
    };
  });
});
beforeEach(async () => {
  localStorage.clear();
  document.body.innerHTML = '';
  await setUiLocale('en');
});

const show = (props: Record<string, unknown> = {}) =>
  render(ChartWheel, { payload: live, tableId: 'tables', ...props });
const svg = () => document.querySelector('svg.scene') as SVGElement;
const ghostLayer = () => document.querySelector('svg.scene g[data-layer="ghost"]');
const dataKeys = () =>
  [...document.querySelectorAll('svg.scene [data-key]')].map((n) => n.getAttribute('data-key'));
const layerOrder = () =>
  [...document.querySelectorAll('svg.scene g[data-layer]')].map((g) =>
    g.getAttribute('data-layer'),
  );

describe('ChartWheel with a reference', () => {
  it('draws a ghost layer right above the sign ring and under the houses and the bodies', () => {
    show({ reference });
    expect(ghostLayer()).not.toBeNull();
    const order = layerOrder();
    expect(order.indexOf('ghost')).toBe(order.indexOf('signs') + 1);
    expect(order.indexOf('ghost')).toBeLessThan(order.indexOf('houses'));
    expect(order.indexOf('ghost')).toBeLessThan(order.indexOf('bodies'));
  });

  it('is decoration: aria-hidden, no button, no tab stop, no mark of its own', () => {
    show({ reference });
    const layer = ghostLayer() as Element;
    expect(layer).toHaveAttribute('aria-hidden', 'true');
    expect(
      layer.querySelectorAll('[tabindex], [role], [data-mark], a, button, input'),
    ).toHaveLength(0);
    // The picture keeps ONE roving tab stop, and no mark is named for the ghost.
    expect(svg().querySelectorAll('[role="button"][tabindex="0"]')).toHaveLength(1);
    expect(
      [...document.querySelectorAll('[data-mark]')].some((m) =>
        m.getAttribute('data-mark')?.startsWith('ghost'),
      ),
    ).toBe(false);
  });

  it('leaves the accessible name, the description and the marks as they were', () => {
    const plain = show();
    const name = svg().querySelector(':scope > title')?.textContent;
    const desc = svg().querySelector(':scope > desc')?.textContent;
    const buttons = [...document.querySelectorAll('[data-mark]')].map((m) => [
      m.getAttribute('data-mark'),
      m.getAttribute('aria-label'),
    ]);
    const chips = document.querySelector('.chips')?.textContent;
    plain.unmount();
    show({ reference });
    expect(svg().querySelector(':scope > title')?.textContent).toBe(name);
    expect(svg().querySelector(':scope > desc')?.textContent).toBe(desc);
    expect(
      [...document.querySelectorAll('[data-mark]')].map((m) => [
        m.getAttribute('data-mark'),
        m.getAttribute('aria-label'),
      ]),
    ).toEqual(buttons);
    expect(document.querySelector('.chips')?.textContent).toBe(chips);
    // The ghost's words are in no accessible name: nothing in it is a title or a label either.
    expect(ghostLayer()?.querySelectorAll('title, text, desc')).toHaveLength(0);
    expect(ghostLayer()?.textContent?.trim()).toBe('');
  });

  it('draws the ghost with the ghost token, dashes on every line, and one arc per body that moved', () => {
    show({ reference });
    const layer = ghostLayer() as Element;
    for (const el of layer.querySelectorAll('line'))
      expect(el.getAttribute('stroke-dasharray'), el.getAttribute('data-key') ?? '').toMatch(/\d/);
    for (const el of layer.querySelectorAll('line, path, circle'))
      expect(el.getAttribute('stroke')).toBe('var(--c-ghost)');
    const moved = ghostDisplacements(reference, live).filter(
      (m) => m.degrees !== 0 && m.presence === 'both',
    );
    expect(moved.map((m) => m.body).sort()).toEqual(['moon', 'sun']);
    expect(
      [...layer.querySelectorAll('[data-key^="ghost:move."]')]
        .map((n) => n.getAttribute('data-key'))
        .sort(),
    ).toEqual(['ghost:move.moon', 'ghost:move.sun']);
    // The solid arcs are the only solid ghost marks.
    for (const el of layer.querySelectorAll('[data-key^="ghost:move."]'))
      expect(el.getAttribute('stroke-dasharray')).toBeNull();
  });

  it('is not drawn when showGhost is off, and the rest of the picture is the same', async () => {
    const plain = show();
    const without = dataKeys().filter((k) => !k?.startsWith('ghost:'));
    plain.unmount();
    const { rerender } = show({ reference });
    expect(dataKeys().some((k) => k?.startsWith('ghost:'))).toBe(true);
    expect(dataKeys().filter((k) => !k?.startsWith('ghost:'))).toEqual(without);
    await rerender({ payload: live, tableId: 'tables', reference, showGhost: false });
    expect(ghostLayer()).toBeNull();
    expect(dataKeys()).toEqual(without);
    await rerender({ payload: live, tableId: 'tables', reference, showGhost: true });
    expect(ghostLayer()).not.toBeNull();
  });

  it('is the wheel of before without a reference: no ghost element, no ghost key', () => {
    show();
    expect(ghostLayer()).toBeNull();
    expect(dataKeys().some((k) => k?.startsWith('ghost'))).toBe(false);
    expect(document.querySelector('[class*="r-ghost"]')).toBeNull();
  });

  it('keeps the ghost steady while a mark is pinned: it neither lights nor dims', async () => {
    show({ reference });
    const chip = document.querySelector('.chips button') as HTMLElement;
    await userEvent.click(chip);
    expect(svg().querySelector('.dim, .lit')).not.toBeNull(); // the pin lights and dims the live chart
    for (const el of ghostLayer()?.querySelectorAll('[data-key]') ?? []) {
      expect(el.classList.contains('dim'), el.getAttribute('data-key') ?? '').toBe(false);
      expect(el.classList.contains('lit'), el.getAttribute('data-key') ?? '').toBe(false);
    }
  });

  it('has a ghost mark for each body of the reference', () => {
    show({ reference });
    // Every ghost key is one the core ghost layer names; a body of the reference has its ghost mark.
    const n = (reference.natal as Ok).bodies.map((b) => `ghost:body.${b.body}`);
    for (const k of n) expect(dataKeys()).toContain(k);
  });

  for (const locale of ['en', 'zh-CN'] as const)
    it(`passes axe with the ghost on (${locale})`, async () => {
      await setUiLocale(locale);
      show({ reference });
      expect(await axeViolations()).toEqual([]);
    });
});
