// The natal chart wheel from a real core payload (a stand-in ephemeris supplies houses, the true node and Chiron,
// which the default astronomy-engine backend does not): structure, labels, legend, a stellium, the planets-only wheel
// (no houses), the minimal (symbols only) mode, en/zh-CN/zh-TW, axe. The picture is a core scene drawn by SceneSvg:
// symbols are drawn paths (not font characters), so the tests look at the nodes by role and `data-key`.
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
import { shortName } from './wheel.js';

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
/** The text of every body, the Ascendant and the Midheaven label (the sign ring and the house numbers are not in it). */
const labels = (c: HTMLElement) =>
  [...c.querySelectorAll('svg text[data-key^="western.body."]')].map((n) => n.textContent ?? '');
const keyed = (c: ParentNode, key: string) => c.querySelector(`[data-key="${key}"]`);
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
    // The scene's title and description are there for the day the picture is not hidden (M7.1); nothing is focusable.
    expect(svg.querySelector('a, button, [tabindex]')).toBeNull();
    expect(svg.querySelector(':scope > title')).toHaveTextContent('Natal chart wheel');
    expect(svg.querySelectorAll('line.r-house')).toHaveLength(12);
    expect(svg.querySelectorAll('line.r-angle')).toHaveLength(4);
    expect(svg.querySelectorAll('path.r-sign')).toHaveLength(12);
    expect([...svg.querySelectorAll('text.r-number')].map((n) => n.textContent)).toEqual(
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
    );
    // A sign's symbol is a drawn path now, not a font character.
    expect(keyed(svg, 'western.sign.aries.glyph')?.tagName).toBe('path');
    expect(svg.querySelectorAll('text.r-glyph')).toHaveLength(0);
    expect(
      [...svg.querySelectorAll('text[data-key^="western.sign."]')].map((n) => n.textContent),
    ).toEqual([...'Ari Tau Gem Can Leo Vir Lib Sco Sag Cap Aqu Pis'.split(' ')]);
  });

  it('puts the first cusp at 9 o’clock: the Ascendant label is left of the centre, level with it', () => {
    const { container } = render(ChartWheel, { payload });
    const asc = [...container.querySelectorAll('svg text.r-point')].find(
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
      expect(texts).toContain(name);
      // The symbol is drawn beside the name (a path with a name of its own in the scene).
      expect(keyed(container, `western.body.${b.body}.glyph`)?.tagName).toBe('path');
    }
    expect(texts).toEqual(expect.arrayContaining(['Sun', 'Chi', 'ASC', 'MC']));
  });

  it('marks retrograde bodies with the retrograde mark, and only those; the tooltip says Rx', () => {
    const { container } = render(ChartWheel, { payload });
    for (const b of natalOf(payload).bodies) {
      const group = keyed(container, `western.body.${b.body}`) as Element;
      expect(keyed(group, `western.body.${b.body}.retro`) !== null).toBe(b.retrograde);
      expect(group.querySelector(':scope > title')?.textContent?.endsWith(' Rx')).toBe(
        b.retrograde,
      );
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
    // The sample is drawn from the same style as the line: the square is the thickest.
    const width = (li: Element) => Number(li.querySelector('.asp')?.getAttribute('stroke-width'));
    const square = items.find((li) => li.textContent === 'Square');
    if (square) for (const li of items) expect(width(li)).toBeLessThanOrEqual(width(square));
    // Majors come first, in the usual order.
    const majors = ['conjunction', 'sextile', 'square', 'trine', 'opposition'].filter((id) =>
      ids.includes(id),
    );
    expect(items.slice(0, majors.length).map((li) => li.textContent?.toLowerCase())).toEqual(
      majors,
    );
    // One line (or ring, for a conjunction) per drawn aspect, in the style of its type.
    expect(container.querySelectorAll('.wheel > svg .r-aspect')).toHaveLength(
      drawn(payload).length,
    );
    const styled = (id: string) =>
      drawn(payload).filter((a) => a.aspect === id).length ===
      container.querySelectorAll(`.wheel > svg [data-key^="western.aspect."][data-key*=".${id}."]`)
        .length;
    expect(styled('square')).toBe(true);
    expect(styled('conjunction')).toBe(true);
    // Colour and the dash differ by type (the colour is a token, never a literal).
    const look = (id: string) =>
      container.querySelector(`.wheel > svg [data-key^="western.aspect."][data-key*=".${id}."]`);
    expect(look('square')).toHaveAttribute('stroke', 'var(--c-danger)');
    expect(look('trine')).toHaveAttribute('stroke', 'var(--c-success)');
    expect(look('sextile')).toHaveAttribute('stroke-dasharray', '6 4');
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
    expect(container.querySelectorAll('.r-aspect')).toHaveLength(0);
  });

  it('skips an aspect whose body is not on the wheel', () => {
    const odd = clone(payload);
    natalOf(odd).aspects = [
      { a: 'sun', b: 'vertex', aspect: 'trine', orb: 1 },
      { a: 'sun', b: 'moon', aspect: 'quincunx', orb: 1 },
    ];
    const { container } = render(ChartWheel, { payload: odd });
    expect(container.querySelectorAll('.wheel > svg .r-aspect')).toHaveLength(1);
    expect(container.querySelectorAll('.wheel > svg [data-key*=".quincunx."]')).toHaveLength(1);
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
    expect(svg.querySelectorAll('.r-house, .r-angle, .r-number')).toHaveLength(0);
    expect(svg.querySelectorAll('path.r-sign')).toHaveLength(12);
    expect(svg.querySelectorAll('[data-key^="western.ring."]')).toHaveLength(1);
    // The Sun at 0 degrees of Aries sits level with the centre, on the left (radius 164 from the centre 200).
    expect(
      [...svg.querySelectorAll('line.r-tick')].some(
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
    expect(svg.querySelectorAll('.r-aspect')).toHaveLength(between);
    expect(container.querySelector('figcaption')).toHaveTextContent(
      'Chart wheel with the planets only: the houses and angles need the birth place.',
    );
  });

  it('minimal: symbols instead of names on the labels and the sign ring, the same places, ASC, MC and the legend kept', async () => {
    const placesOf = (c: HTMLElement) =>
      [...c.querySelectorAll('svg line.r-tick')].map((l) =>
        ['x1', 'y1', 'x2', 'y2'].map((a) => l.getAttribute(a)),
      );
    const full = render(ChartWheel, { payload });
    const places = placesOf(full.container);
    full.unmount();
    const { container } = render(ChartWheel, { payload, minimal: true });
    // Every tick and leader (where a label was nudged) is where it was.
    expect(placesOf(container)).toEqual(places);
    const texts = labels(container);
    for (const b of natalOf(payload).bodies) {
      // A body with a drawn symbol has no written name; the retrograde mark is drawn too.
      expect(keyed(container, `western.body.${b.body}.glyph`)?.tagName).toBe('path');
      expect(keyed(container, `western.body.${b.body}.name`)).toBeNull();
      expect(keyed(container, `western.body.${b.body}.retro`) !== null).toBe(b.retrograde);
    }
    expect(texts).toEqual(['ASC', 'MC']);
    expect(container.querySelectorAll('text[data-key^="western.sign."]')).toHaveLength(0);
    expect(
      container.querySelectorAll('path[data-key$=".glyph"][data-key^="western.sign."]'),
    ).toHaveLength(12);
    expect(screen.getByRole('list', { name: 'Aspect lines in the wheel' })).toBeInTheDocument();
    expect(container.querySelector('figcaption')).toHaveTextContent(
      'Chart wheel with symbols only. Show the written details to see the names and the tables.',
    );
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(await axeViolations()).toEqual([]);
  });

  it.each([false, true])('keeps the markers of a stellium apart (minimal: %s)', (minimal) => {
    const crowd = clone(payload);
    const n = natalOf(crowd);
    ['sun', 'moon', 'mercury', 'venus'].forEach((id, i) => {
      const b = n.bodies.find((x) => x.body === id);
      if (b) b.longitude = 200 + i;
    });
    const { container } = render(ChartWheel, { payload: crowd, minimal });
    // Where each label is drawn: at the end of its leader when it was nudged, else at the end of its tick.
    const angleOf = (id: string) => {
      const end = (kind: string) =>
        keyed(container, `western.body.${id}.${kind}`) as SVGLineElement | null;
      const l = end('leader') ?? (end('tick') as SVGLineElement);
      const [x, y] = [Number(l.getAttribute('x2')) - 200, Number(l.getAttribute('y2')) - 200];
      return (Math.atan2(y, x) * 180) / Math.PI;
    };
    const at = n.bodies.map((b) => angleOf(b.body));
    // 7.5 degrees apart at the least, about one line of text at the inner end of a label.
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++) {
        const d = Math.abs((((at[i] as number) - (at[j] as number) + 540) % 360) - 180);
        expect(d).toBeGreaterThan(7);
      }
  });

  it.each([
    ['en', 'Sun', 'Gem', 'ASC', 'Rx'],
    ['zh-CN', '太阳', '双子', '上升', '逆'],
    ['zh-TW', '太陽', '', '', ''],
  ] as const)('speaks %s and has no axe violations', async (locale, sun, gemini, asc, retro) => {
    await setUiLocale(locale);
    const { container } = render(ChartWheel, { payload });
    const texts = labels(container);
    expect(texts).toContain(sun);
    if (gemini)
      expect(
        [...container.querySelectorAll('text[data-key^="western.sign."]')].map(
          (n) => n.textContent,
        ),
      ).toContain(gemini);
    if (asc) expect(texts).toContain(asc);
    if (retro)
      expect(
        [...container.querySelectorAll('svg g[data-key^="western.body."] > title')].some((x) =>
          x.textContent?.endsWith(` ${retro}`),
        ),
      ).toBe(true);
    expect(await axeViolations()).toEqual([]);
  });
});
