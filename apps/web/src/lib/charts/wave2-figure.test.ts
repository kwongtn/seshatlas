// The pure parts of the four pictures of MM.D wave 2 (no DOM): the keys the arrows follow, the marks of each scene against its rows, and the
// choices each picture publishes for "Save as a picture". Payloads are the probe chart of the 5a status 7.4 and core's real Hebrew payloads
// (computed, not published values).
import type { VedicPayload } from '@seshatlas/core';
import {
  buildHebrewYearInputScene,
  hebrewYearOf,
  vedicDashaOf,
  vedicNakshatraOf,
} from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import { linearNavigate } from './cycles-figure.js';
import { hebrewPayloadOf, vedicRingPayload } from './cycles-fixtures.js';
import { hebrewMarks, hebrewNavigate } from './hebrew-figure.js';
import { exportOptions, type PictureState } from './picture-state.svelte.js';
import { printHref } from './print.js';
import { vedicDashaScene, vedicNakshatraScene } from './scene-words.js';
import { dashaMarks } from './vedic-dasha-figure.js';
import { nakshatraMarks, nakshatraTables } from './vedic-nakshatra-figure.js';

describe('linearNavigate', () => {
  const go = linearNavigate(['a', 'b', 'c']);
  it('steps by one in reading order, stays at the ends, and Home and End go to the ends', () => {
    expect(go('a', 'Right')).toBe('b');
    expect(go('a', 'Down')).toBe('b');
    expect(go('c', 'Left')).toBe('b');
    expect(go('b', 'Up')).toBe('a');
    expect(go('a', 'Left')).toBe('a');
    expect(go('c', 'Down')).toBe('c');
    expect(go('b', 'Home')).toBe('a');
    expect(go('b', 'End')).toBe('c');
  });
  it('leaves a key that is not a mark where it is, and an empty list alone', () => {
    expect(go('zz', 'Right')).toBe('zz');
    expect(linearNavigate([])('a', 'End')).toBe('a');
  });
});

describe('the dasha marks', () => {
  const input = vedicDashaOf(vedicRingPayload(), 'en');
  const scene = vedicDashaScene(input, 'en', 'labelled');
  it('are the nine first-level periods and the arrows never lead to a period that is not a mark', () => {
    expect(scene).not.toBeNull();
    const { specs, navigate } = dashaMarks(scene as NonNullable<typeof scene>);
    expect(specs.map((s) => s.key)).toEqual(
      Array.from({ length: 9 }, (_, i) => `vedic.dasha.period.${i}`),
    );
    const keys = specs.map((s) => s.key);
    for (const k of keys)
      for (const d of ['Left', 'Right', 'Up', 'Down', 'Home', 'End'] as const)
        expect(keys, `${k} ${d}`).toContain(navigate(k, d));
    expect(navigate(keys[0] as string, 'Right')).toBe(keys[1]);
    expect(navigate(keys[0] as string, 'Left')).toBe(keys[0]);
    expect(navigate(keys[0] as string, 'End')).toBe(keys[8]);
  });
  it('are none for a payload with no periods', () => {
    const p = vedicRingPayload();
    expect(vedicDashaOf({ ...p, dasha: { ...p.dasha, periods: [] } }, 'en')).toBeNull();
    expect(vedicDashaScene(null, 'en', 'labelled')).toBeNull();
  });
});

describe('the nakshatra marks and tables', () => {
  const ring = (p: VedicPayload) => {
    const input = vedicNakshatraOf(p, 'en');
    if (input?.status !== 'ok') throw new Error('no ring');
    const scene = vedicNakshatraScene(input, 'en', 'full');
    if (!scene) throw new Error('no scene');
    return { input, scene };
  };
  it('are the 27 parts and the grahas drawn, each with a box inside the picture and an exact shape for a part', () => {
    const { input, scene } = ring(vedicRingPayload());
    const { specs, keys } = nakshatraMarks(scene, input);
    expect(keys).toHaveLength(27 + 9);
    for (const s of specs) {
      expect(s.box, s.key).toBeDefined();
      expect(s.box?.x).toBeGreaterThanOrEqual(0);
      expect(s.box?.y).toBeGreaterThanOrEqual(0);
      expect((s.box?.x ?? 0) + (s.box?.w ?? 0)).toBeLessThanOrEqual(scene.width);
      expect((s.box?.y ?? 0) + (s.box?.h ?? 0)).toBeLessThanOrEqual(scene.height);
      expect(s.shape?.kind === 'path', s.key).toBe(s.key.includes('.part.'));
    }
  });
  it('leave out a graha the payload has no position for, and its table row has dashes', () => {
    const p = vedicRingPayload();
    const { input, scene } = ring({ ...p, grahas: p.grahas.filter((g) => g.body !== 'ketu') });
    expect(nakshatraMarks(scene, input).keys).toHaveLength(27 + 8);
    const head = {
      graha: 'Graha',
      number: 'No.',
      nakshatra: 'Nakshatra',
      pada: 'Pada',
      lord: 'Lord',
      longitude: 'Longitude',
    };
    const [grahas, parts] = nakshatraTables(input, (id) => id, head);
    expect(grahas?.rows).toHaveLength(9);
    expect(grahas?.rows.find((r) => r[0] === 'ketu')).toEqual(['ketu', '-', '-', '-', '-', '-']);
    expect(parts?.rows).toHaveLength(27);
    // One number or one name in each cell: a cell never holds two numbers.
    for (const r of [...(grahas?.rows ?? []), ...(parts?.rows ?? [])])
      for (const c of r) expect(c, c).not.toMatch(/\d[\s,;:-]+\d/);
  });
});

describe('the Hebrew marks and arrows', () => {
  const year = async (day: string) => {
    const input = hebrewYearOf(await hebrewPayloadOf(day), 'en');
    if (!input) throw new Error('no input');
    const scene = buildHebrewYearInputScene(input, { language: 'en' });
    if (!scene) throw new Error('no scene');
    return { input, scene, marks: hebrewMarks(scene, input) };
  };
  it('are 13 months in a leap year and 12 months and 49 days in a common year with the count', async () => {
    expect((await year('2026-11-18')).marks.map((m) => m.key)).toHaveLength(13);
    const common = await year('2026-04-14');
    expect(common.marks).toHaveLength(12 + 49);
    // A month's box and exact shape are its segment, a day of the count its own rectangle.
    for (const m of common.marks)
      expect(Boolean(m.shape), m.key).toBe(m.key.startsWith('hebrew.month.'));
  });
  it('lead only to marks, from every mark in every direction', async () => {
    for (const day of ['2026-11-18', '2026-04-14']) {
      const { input, marks } = await year(day);
      const keys = marks.map((m) => m.key);
      const go = hebrewNavigate(input);
      for (const k of keys)
        for (const d of ['Left', 'Right', 'Up', 'Down', 'Home', 'End'] as const)
          expect(keys, `${day} ${k} ${d}`).toContain(go(k, d));
    }
  });
  it('are one mark and nowhere to go for the typed state', async () => {
    const input = hebrewYearOf(
      await hebrewPayloadOf(
        '2026-04-03',
        { day_begins: 'sunset', withhold_place: true },
        {
          lat: 31.7683,
          lon: 35.2137,
        },
      ),
      'en',
    );
    expect(input).toEqual({ kind: 'state', reason: 'place_withheld' });
    const scene = buildHebrewYearInputScene(input as NonNullable<typeof input>, {
      language: 'en',
    }) as NonNullable<ReturnType<typeof buildHebrewYearInputScene>>;
    const marks = hebrewMarks(scene, input as NonNullable<typeof input>);
    expect(marks.map((m) => m.key)).toEqual(['hebrew.state']);
    const go = hebrewNavigate(input as NonNullable<typeof input>);
    for (const d of ['Left', 'Right', 'Up', 'Down', 'Home', 'End'] as const)
      expect(go('hebrew.state', d)).toBe('hebrew.state');
  });
});

describe('what each picture publishes for the dialog', () => {
  const none: PictureState = {
    western: null,
    ziwei: null,
    bazi: null,
    vedic: { density: 'full', layout: 'nakshatra' },
    mesoamerican: null,
    numerology: { density: 'glyphs' },
    hebrew: { density: 'full' },
    fengshui: null,
  };
  it('is the detail and nothing else, for each of the four kinds', () => {
    expect(exportOptions('vedic-dasha', none)).toEqual({ density: 'full' });
    expect(exportOptions('vedic-nakshatra', none)).toEqual({ density: 'full' });
    expect(exportOptions('numerology-pinnacles', none)).toEqual({ density: 'glyphs' });
    expect(exportOptions('hebrew-year', none)).toEqual({ density: 'full' });
  });
  it('is the defaults (nothing) when a tab has published nothing, or there is no section', () => {
    expect(exportOptions('hebrew-year', { ...none, hebrew: null })).toEqual({});
    expect(exportOptions('numerology-pinnacles', undefined)).toEqual({});
    expect(exportOptions('vedic-dasha', { ...none, vedic: null })).toEqual({});
  });
  it('is addressed to the print view by the closed words of the Vedic picture, and the other two tabs by their own', () => {
    expect(printHref('abc', 'vedic', '2026-11-05', 'dasha')).toMatch(
      /\?kind=vedic&as_of=2026-11-05&layout=dasha$/,
    );
    expect(printHref('abc', 'vedic', undefined, 'nakshatra')).toMatch(
      /\?kind=vedic&layout=nakshatra$/,
    );
    expect(printHref('abc', 'numerology', '2026-11-05', 'dasha')).toMatch(
      /\?kind=numerology&as_of=2026-11-05$/,
    );
    expect(printHref('abc', 'hebrew', '2026-11-05')).toMatch(/\?kind=hebrew&as_of=2026-11-05$/);
  });
});
