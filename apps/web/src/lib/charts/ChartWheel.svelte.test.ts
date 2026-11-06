// The natal chart wheel from a real core payload (a stand-in ephemeris supplies houses, the true node and Chiron,
// which the default astronomy-engine backend does not): structure, labels, legend, a stellium, the planets-only wheel
// (no houses), the minimal (symbols only) mode, en/zh-CN/zh-TW, axe.
import {
  type EphemerisBackend,
  getEphemerisBackend,
  type ProviderInput,
  setEphemerisBackend,
  type WesternPayload,
  westernAstrologyProvider,
} from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import ChartWheel from './ChartWheel.svelte';
import { capitalized } from './labels.js';
import { BODY_GLYPHS, shortName } from './wheel.js';

type Ok = Extract<NonNullable<WesternPayload['natal']>, { status: 'ok' }>;

const input: ProviderInput = {
  occurred_at: '2026-11-05T12:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  birth: {
    datetime: '1990-03-15T08:30:00+08:00',
    tz: 'Asia/Shanghai',
    time_known: 'exact',
    location: { lat: 3.139, lon: 101.6869 },
    calendar: 'solar',
  },
  gender: 'female',
};

/** Uneven cusps, Ascendant 100, Midheaven 10, so the houses are not simply 30 degrees each. */
const CUSPS = [100, 128, 158, 190, 222, 252, 280, 308, 338, 10, 40, 70];

function standIn(): EphemerisBackend {
  const real = getEphemerisBackend();
  return {
    ...real,
    id: 'stand-in',
    data: 'test',
    body(q) {
      if (q.body === 'true_node') return { ok: true, lon: 300, lat: 0, speed: -0.05, mode: 'test' };
      if (q.body === 'chiron') return { ok: true, lon: 25, lat: 0, speed: 0.01, mode: 'test' };
      return real.body(q);
    },
    houses: () => ({
      ok: true,
      used: 'placidus',
      cusps: CUSPS,
      asc: 100,
      mc: 10,
      vertex: 50,
      mode: 'test',
    }),
  };
}

let payload: WesternPayload;
beforeAll(async () => {
  setEphemerisBackend(standIn());
  try {
    payload = JSON.parse(
      JSON.stringify(
        await westernAstrologyProvider.compute(input, {
          minor_aspects: true,
          extra_bodies: ['chiron'],
        }),
      ),
    );
  } finally {
    setEphemerisBackend(null);
  }
});
afterAll(() => setUiLocale('en'));
beforeEach(() => setUiLocale('en'));

const natalOf = (p: WesternPayload) => p.natal as Ok;
const clone = (p: WesternPayload): WesternPayload => JSON.parse(JSON.stringify(p));
const labels = (c: HTMLElement) =>
  [...c.querySelectorAll('svg text.lbl')].map((n) => n.textContent ?? '');
/** Aspects whose two ends the wheel places: the bodies, the Ascendant and the Midheaven. */
const drawn = (p: WesternPayload) => {
  const n = natalOf(p);
  const ids = new Set([...n.bodies.map((b) => b.body), 'asc', 'mc']);
  return n.aspects.filter((a) => ids.has(a.a) && ids.has(a.b));
};

describe('the payload used here', () => {
  it('has houses, retrograde bodies and more than one kind of aspect', () => {
    const n = natalOf(payload);
    expect(n.houses.status).toBe('ok');
    expect(n.bodies.some((b) => b.retrograde)).toBe(true);
    expect(n.bodies.map((b) => b.body)).toEqual(
      expect.arrayContaining(['sun', 'north_node', 'chiron']),
    );
    expect(new Set(drawn(payload).map((a) => a.aspect)).size).toBeGreaterThan(2);
  });
});

describe('ChartWheel', () => {
  it('draws a hidden svg, twelve house spokes and the sign ring', () => {
    const { container } = render(ChartWheel, { payload });
    const svg = container.querySelector('svg[viewBox="0 0 400 400"]') as SVGElement;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveAttribute('focusable', 'false');
    expect(svg.querySelector('title, desc, a, button, [tabindex]')).toBeNull();
    expect(svg.querySelectorAll('.spoke:not(.angle)')).toHaveLength(12);
    expect(svg.querySelectorAll('.spoke.angle')).toHaveLength(4);
    expect(svg.querySelectorAll('.sign')).toHaveLength(12);
    expect([...svg.querySelectorAll('.no')].map((n) => n.textContent)).toEqual(
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
    );
    expect(svg.querySelector('.glyph')?.textContent).toBe('♈︎');
    expect([...svg.querySelectorAll('.abbr')].map((n) => n.textContent)).toEqual([
      ...'Ari Tau Gem Can Leo Vir Lib Sco Sag Cap Aqu Pis'.split(' '),
    ]);
  });

  it('puts the first cusp at 9 o’clock: the Ascendant label is left of the centre, level with it', () => {
    const { container } = render(ChartWheel, { payload });
    const asc = [...container.querySelectorAll('svg text.lbl')].find(
      (n) => n.textContent === 'ASC',
    );
    expect(Number(asc?.getAttribute('x'))).toBeLessThan(200);
    expect(Math.abs(Number(asc?.getAttribute('y')) - 200)).toBeLessThan(60); // a crowd may nudge it a little
  });

  it('labels every body, the Ascendant and the Midheaven with text', () => {
    const { container } = render(ChartWheel, { payload });
    const texts = labels(container);
    const bodies = natalOf(payload).bodies;
    expect(texts).toHaveLength(bodies.length + 2);
    for (const b of bodies) {
      const name = shortName(payload.labels.bodies[b.body]?.en ?? b.body);
      expect(texts.some((x) => x.startsWith(BODY_GLYPHS[b.body] ?? '') && x.includes(name))).toBe(
        true,
      );
    }
    expect(texts).toContain('☉︎ Sun');
    expect(texts).toContain('⚷︎ Chi');
    expect(texts).toEqual(expect.arrayContaining(['ASC', 'MC']));
  });

  it('marks retrograde bodies with the letters Rx, set apart by a space, and only those', () => {
    const { container } = render(ChartWheel, { payload });
    const texts = labels(container);
    for (const b of natalOf(payload).bodies) {
      const name = shortName(payload.labels.bodies[b.body]?.en ?? b.body);
      const text = texts.find((x) => x.includes(name)) as string;
      expect(text.endsWith(' Rx')).toBe(b.retrograde);
    }
  });

  it('lists in the legend exactly the aspects that are drawn, each with a sample', () => {
    const { container } = render(ChartWheel, { payload });
    const ids = [...new Set(drawn(payload).map((a) => a.aspect))];
    const list = screen.getByRole('list', { name: 'Aspect lines in the wheel' });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((li) => li.textContent).sort()).toEqual(
      ids.map((id) => capitalized(payload.labels.aspects[id]?.en ?? id)).sort(),
    );
    for (const li of items) expect(li.querySelector('svg[aria-hidden="true"] .asp')).not.toBeNull();
    // Majors come first, in the usual order.
    const majors = ['conjunction', 'sextile', 'square', 'trine', 'opposition'].filter((id) =>
      ids.includes(id),
    );
    expect(items.slice(0, majors.length).map((li) => li.textContent?.toLowerCase())).toEqual(
      majors,
    );
    // One line (or ring, for a conjunction) per drawn aspect, in the style of its type.
    expect(container.querySelectorAll('.wheel > svg .asp')).toHaveLength(drawn(payload).length);
    const styled = (id: string, cls: string) =>
      drawn(payload).filter((a) => a.aspect === id).length ===
      container.querySelectorAll(`.wheel > svg .${cls}`).length;
    expect(styled('square', 'asp-square')).toBe(true);
    expect(styled('conjunction', 'asp-conjunction')).toBe(true);
  });

  it('shows a visible caption and no legend when there are no aspects', () => {
    const none = clone(payload);
    natalOf(none).aspects = [];
    const { container } = render(ChartWheel, { payload: none });
    expect(container.querySelector('figcaption')).toHaveTextContent(
      'Chart wheel: a drawing of the same numbers as the tables below. The tables are the full record.',
    );
    expect(container.querySelector('figcaption')).toBeVisible();
    expect(container.querySelector('.legend')).toBeNull();
    expect(container.querySelectorAll('.asp')).toHaveLength(0);
  });

  it('skips an aspect whose body is not on the wheel', () => {
    const odd = clone(payload);
    natalOf(odd).aspects = [
      { a: 'sun', b: 'vertex', aspect: 'trine', orb: 1 },
      { a: 'sun', b: 'moon', aspect: 'quincunx', orb: 1 },
    ];
    const { container } = render(ChartWheel, { payload: odd });
    expect(container.querySelectorAll('.wheel > svg .asp')).toHaveLength(1);
    expect(container.querySelectorAll('.wheel > svg .asp-minor')).toHaveLength(1);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Quincunx']);
  });

  it('draws nothing without a natal chart', () => {
    const noBirth = { ...clone(payload), natal: null };
    const unknownTime = {
      ...clone(payload),
      natal: { status: 'not_computable', reason: 'BIRTH_TIME_UNKNOWN' } as const,
    };
    for (const p of [noBirth, unknownTime]) {
      const { container, unmount } = render(ChartWheel, { payload: p });
      expect(container.querySelector('figure, svg')).toBeNull();
      unmount();
    }
  });

  it('draws a planets-only wheel without houses: 0 Aries at 9 o’clock, no spokes, numbers or angle marks', () => {
    const none = clone(payload);
    const n = natalOf(none);
    n.houses = { status: 'unavailable', reason: 'location_required' };
    n.angles = [];
    const sun = n.bodies.find((b) => b.body === 'sun');
    if (sun) sun.longitude = 0;
    const { container } = render(ChartWheel, { payload: none });
    const svg = container.querySelector('svg[viewBox="0 0 400 400"]') as SVGElement;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg.querySelectorAll('.spoke, .no')).toHaveLength(0);
    expect(svg.querySelectorAll('.sign')).toHaveLength(12);
    expect(svg.querySelectorAll('.ring')).toHaveLength(1);
    // The Sun at 0 degrees of Aries sits level with the centre, on the left (radius 164 from the centre 200).
    expect(
      [...svg.querySelectorAll('.tick')].some(
        (l) => l.getAttribute('x1') === '36' && l.getAttribute('y1') === '200',
      ),
    ).toBe(true);
    const texts = labels(container);
    expect(texts).toHaveLength(n.bodies.length);
    expect(texts).not.toContain('ASC');
    expect(texts).not.toContain('MC');
    // The aspects between the bodies are still drawn.
    const ids = new Set(n.bodies.map((b) => b.body));
    const between = n.aspects.filter((a) => ids.has(a.a) && ids.has(a.b)).length;
    expect(svg.querySelectorAll('.asp')).toHaveLength(between);
    expect(container.querySelector('figcaption')).toHaveTextContent(
      'Chart wheel with the planets only: the houses and angles need the birth place.',
    );
  });

  it('minimal: glyphs only on the labels and the sign ring, the same places, ASC, MC and the legend kept', async () => {
    const full = render(ChartWheel, { payload });
    const placesOf = (c: HTMLElement) =>
      [...c.querySelectorAll('svg text.lbl')].map((t) => [
        t.getAttribute('x'),
        t.getAttribute('y'),
      ]);
    const places = placesOf(full.container);
    full.unmount();
    const { container } = render(ChartWheel, { payload, minimal: true });
    expect(placesOf(container)).toEqual(places);
    const texts = labels(container);
    for (const b of natalOf(payload).bodies)
      expect(texts).toContain(`${BODY_GLYPHS[b.body]}${b.retrograde ? ' Rx' : ''}`);
    expect(texts).toEqual(expect.arrayContaining(['ASC', 'MC']));
    expect(container.querySelectorAll('.abbr')).toHaveLength(0);
    expect(container.querySelectorAll('.glyph')).toHaveLength(12);
    expect(screen.getByRole('list', { name: 'Aspect lines in the wheel' })).toBeInTheDocument();
    expect(container.querySelector('figcaption')).toHaveTextContent(
      'Chart wheel with symbols only. Show the written details to see the names and the tables.',
    );
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(await axeViolations()).toEqual([]);
  });

  it.each([false, true])('keeps the labels of a stellium apart (minimal: %s)', (minimal) => {
    const crowd = clone(payload);
    const n = natalOf(crowd);
    ['sun', 'moon', 'mercury', 'venus'].forEach((id, i) => {
      const b = n.bodies.find((x) => x.body === id);
      if (b) b.longitude = 200 + i;
    });
    const { container } = render(ChartWheel, { payload: crowd, minimal });
    const at = [...container.querySelectorAll('svg text.lbl')].map((t) => [
      Number(t.getAttribute('x')),
      Number(t.getAttribute('y')),
    ]) as [number, number][];
    // Every label starts at the same radius, so the gap between starts is the gap between the markers: 12 units
    // is one line of text at the inner end of a label (7.5 degrees at radius 100).
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++) {
        const [a, b] = [at[i], at[j]] as [[number, number], [number, number]];
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(18);
      }
  });

  it.each([
    ['en', '☉︎ Sun', 'Gem', 'ASC', 'Rx'],
    ['zh-CN', '☉︎ 太阳', '双子', '上升', '逆'],
    ['zh-TW', '☉︎ 太陽', '', '', ''],
  ] as const)('speaks %s and has no axe violations', async (locale, sun, gemini, asc, retro) => {
    await setUiLocale(locale);
    const { container } = render(ChartWheel, { payload });
    const texts = labels(container);
    expect(texts).toContain(sun);
    if (gemini)
      expect([...container.querySelectorAll('.abbr')].map((n) => n.textContent)).toContain(gemini);
    if (asc) expect(texts).toContain(asc);
    if (retro) expect(texts.some((x) => x.endsWith(` ${retro}`))).toBe(true);
    expect(await axeViolations()).toEqual([]);
  });
});
