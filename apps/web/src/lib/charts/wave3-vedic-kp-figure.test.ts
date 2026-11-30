// The pure parts of the two pictures of MM.D wave 3 that sit in the Vedic and KP tabs (no DOM): the fixtures read as core reads them, the
// keys the arrows follow, the marks of each scene against its rows, and what each picture publishes for "Save as a picture". The payloads
// are hand-made or the probe charts of the tabs (computed or hand-made, not published values).
import {
  buildKpSublordsInputScene,
  buildVedicAshtakavargaInputScene,
  kpSublordsOf,
  kpSublordsRows,
  sceneTerms,
  VEDIC_ASHTAKAVARGA_TABLES,
  vedicAshtakavargaOf,
  vedicAshtakavargaRows,
} from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import { ashtakavargaPayload, ashtakavargaState } from './ashtakavarga-fixtures.js';
import { linearNavigate } from './cycles-figure.js';
import type { Direction } from './figure.js';
import { kpSublordsMarks, kpSublordsNavigate } from './kp-sublords-figure.js';
import { kpSublordsPayload, kpSublordsWithout } from './kp-sublords-fixtures.js';
import { kpPayload, vedicPayload } from './payload.js';
import { exportOptions, type PictureState } from './picture-state.svelte.js';
import { printHref } from './print.js';
import { kpSublordsScene, vedicAshtakavargaScene } from './scene-words.js';
import {
  ashtakavargaKey,
  ashtakavargaMarks,
  ashtakavargaNavigate,
} from './vedic-ashtakavarga-figure.js';
import { validAshtakavargaTable } from './vedic-figure.js';

const DIRECTIONS: Direction[] = ['Left', 'Right', 'Up', 'Down', 'Home', 'End'];

describe('the fixtures are what the tabs read (a "could not be loaded" is then not the fixture)', () => {
  it('the Ashtakavarga block passes the tab validator and core reads twelve counts of each of the nine tables', () => {
    const p = ashtakavargaPayload();
    expect(vedicPayload(JSON.parse(JSON.stringify(p)))).toEqual(p);
    const input = vedicAshtakavargaOf(p, 'en');
    expect(input?.status).toBe('ok');
    if (input?.status !== 'ok') return;
    for (const t of VEDIC_ASHTAKAVARGA_TABLES) expect(input.tables[t], t).toHaveLength(12);
    expect(input.names?.[0]).toBe('Mesha');
    expect(input.ascendant).toBe(1);
    // Each table has numbers of its own: a test can tell the tables apart.
    const tables = VEDIC_ASHTAKAVARGA_TABLES.map((t) => input.tables[t].join(','));
    expect(new Set(tables).size).toBe(9);
  });
  it('the KP payload passes the tab validator and core reads every name and the 249 parts', () => {
    const p = kpSublordsPayload();
    expect(kpPayload(JSON.parse(JSON.stringify(p)))).toEqual(p);
    const input = kpSublordsOf(p, 'en');
    expect(input?.status).toBe('ok');
    if (input?.status !== 'ok') return;
    expect(input.table.parts).toHaveLength(249);
    expect(input.planets).toHaveLength(9);
    expect(input.cusps.status).toBe('ok');
  });
});

describe('the Ashtakavarga marks', () => {
  const input = vedicAshtakavargaOf(ashtakavargaPayload(), 'en');
  if (input?.status !== 'ok') throw new Error('no counts');
  const sceneOf = (table: Parameters<typeof vedicAshtakavargaScene>[3]) =>
    vedicAshtakavargaScene(input, 'en', 'labelled', table) as NonNullable<
      ReturnType<typeof vedicAshtakavargaScene>
    >;

  it('are the twelve boxes in the order of the signs, each named by its sign and the number of the table drawn, and a box needs no box of its own', () => {
    const rows = vedicAshtakavargaRows(input);
    for (const table of VEDIC_ASHTAKAVARGA_TABLES) {
      const marks = ashtakavargaMarks(sceneOf(table));
      expect(
        marks.map((m) => m.key),
        table,
      ).toEqual(Array.from({ length: 12 }, (_, i) => ashtakavargaKey(i + 1)));
      marks.forEach((m, i) => {
        expect(m.label, `${table} ${m.key}`).toBe(`${rows[i]?.name}: ${rows[i]?.points[table]}`);
        expect(m.box).toBeUndefined();
      });
    }
  });
  it('lead only to marks, from every mark in every direction, and follow the South grid', () => {
    const keys = ashtakavargaMarks(sceneOf('sav')).map((m) => m.key);
    for (const k of keys)
      for (const d of DIRECTIONS) expect(keys, `${k} ${d}`).toContain(ashtakavargaNavigate(k, d));
    const box = ashtakavargaKey;
    // Mesha is the second box of the top row: Right is Vrishabha, Left is Meena (the corner), Up stays, Down crosses the middle to Tula.
    expect(ashtakavargaNavigate(box(1), 'Right')).toBe(box(2));
    expect(ashtakavargaNavigate(box(1), 'Left')).toBe(box(12));
    expect(ashtakavargaNavigate(box(1), 'Up')).toBe(box(1));
    expect(ashtakavargaNavigate(box(1), 'Down')).toBe(box(8));
    expect(ashtakavargaNavigate(box(6), 'Home')).toBe(box(1));
    expect(ashtakavargaNavigate(box(6), 'End')).toBe(box(12));
    expect(ashtakavargaNavigate('somewhere.else', 'Right')).toBe('somewhere.else');
  });
  it('are none for a scene without the boxes (the typed state)', () => {
    const state = vedicAshtakavargaOf(ashtakavargaState('location_required'), 'en');
    expect(state).toEqual({ status: 'unavailable', reason: 'location_required' });
    const scene = buildVedicAshtakavargaInputScene(state as NonNullable<typeof state>, {
      language: 'en',
    }) as NonNullable<ReturnType<typeof buildVedicAshtakavargaInputScene>>;
    expect(ashtakavargaMarks(scene)).toEqual([]);
  });
  it('is the seven added when the word is not one of the nine, and never echoes it', () => {
    expect(validAshtakavargaTable('saturn')).toBe('saturn');
    expect(validAshtakavargaTable('lagna')).toBe('lagna');
    expect(validAshtakavargaTable('<b>x</b>')).toBe('sav');
    expect(validAshtakavargaTable(null)).toBe('sav');
  });
});

describe('the KP marks', () => {
  const rowsOf = (p = kpSublordsPayload()) => {
    const input = kpSublordsOf(p, 'en');
    if (input?.status !== 'ok') throw new Error('no table');
    const scene = kpSublordsScene(input, 'en', 'full') as NonNullable<
      ReturnType<typeof kpSublordsScene>
    >;
    return { input, scene, marks: kpSublordsMarks(scene, input) };
  };

  it('are the nine planets in the order of the table twin and then the twelve cusps, each with a box inside the picture', () => {
    const { input, scene, marks } = rowsOf();
    expect(marks.keys).toEqual([
      ...['sun', 'moon', 'mars', 'mercury', 'jupiter', 'venus', 'saturn', 'rahu', 'ketu'].map(
        (b) => `kp.sublords.body.${b}`,
      ),
      ...Array.from({ length: 12 }, (_, i) => `kp.sublords.cusp.${i + 1}`),
    ]);
    expect(marks.keys).toHaveLength(kpSublordsRows(input).length);
    for (const s of marks.specs) {
      expect(s.box, s.key).toBeDefined();
      expect(s.box?.x).toBeGreaterThanOrEqual(0);
      expect(s.box?.y).toBeGreaterThanOrEqual(0);
      expect((s.box?.x ?? 0) + (s.box?.w ?? 0)).toBeLessThanOrEqual(scene.width);
      expect((s.box?.y ?? 0) + (s.box?.h ?? 0)).toBeLessThanOrEqual(scene.height);
      expect(s.label, s.key).toBeTruthy();
    }
    expect(marks.specs[0]?.label).toBe('Sun: Saturn, Sun, Rahu, Mars');
    expect(marks.specs[9]?.label).toBe('Cusp 1: Mars, Ketu, Jupiter, Rahu');
  });
  it('are the planets alone while the place is withheld or absent, and the part of the table is never a mark', () => {
    for (const reason of ['place_withheld', 'location_required'])
      expect(rowsOf(kpSublordsWithout(reason)).marks.keys, reason).toHaveLength(9);
    for (const k of rowsOf().marks.keys) expect(k).not.toContain('.part.');
  });
  it('leave out a planet the payload has no position for', () => {
    const p = kpSublordsPayload();
    p.planets = p.planets.filter((g) => g.body !== 'ketu');
    const { marks } = rowsOf(p);
    expect(marks.keys).toHaveLength(8 + 12);
    expect(marks.keys).not.toContain('kp.sublords.body.ketu');
  });
  it('lead only to marks and step in reading order, with Home and End at the ends', () => {
    const { marks } = rowsOf();
    const go = kpSublordsNavigate(marks.keys);
    for (const k of marks.keys)
      for (const d of DIRECTIONS) expect(marks.keys, `${k} ${d}`).toContain(go(k, d));
    expect(go('kp.sublords.body.sun', 'Right')).toBe('kp.sublords.body.moon');
    expect(go('kp.sublords.body.ketu', 'Down')).toBe('kp.sublords.cusp.1');
    expect(go('kp.sublords.cusp.1', 'Left')).toBe('kp.sublords.body.ketu');
    expect(go('kp.sublords.body.sun', 'Up')).toBe('kp.sublords.body.sun');
    expect(go('kp.sublords.body.sun', 'End')).toBe('kp.sublords.cusp.12');
    expect(go('kp.sublords.cusp.12', 'Home')).toBe('kp.sublords.body.sun');
    expect(go('kp.sublords.part.3', 'Right')).toBe('kp.sublords.part.3');
    expect(linearNavigate([])('a', 'End')).toBe('a');
  });
  it('are none for the typed states (a calm sentence is shown instead)', () => {
    for (const edit of [
      (p: ReturnType<typeof kpSublordsPayload>) => ({ ...p, table: undefined }),
      (p: ReturnType<typeof kpSublordsPayload>) => ({
        ...p,
        labels: { ...p.labels, nakshatra: {} },
      }),
    ]) {
      const input = kpSublordsOf(edit(kpSublordsPayload()) as never, 'en');
      expect(['table_missing', 'names_missing']).toContain(input?.status);
      const scene = buildKpSublordsInputScene(input as NonNullable<typeof input>, {
        language: 'en',
      });
      expect(scene).not.toBeNull();
    }
  });
});

describe('what each picture publishes for the dialog and the print address', () => {
  const state = (over: Partial<PictureState>): PictureState => ({
    western: null,
    ziwei: null,
    bazi: null,
    vedic: null,
    mesoamerican: null,
    numerology: null,
    hebrew: null,
    fengshui: null,
    ...over,
  });
  it('is the detail and the table (left out for the seven added) of the Ashtakavarga picture', () => {
    const on = state({ vedic: { density: 'full', layout: 'ashtakavarga', table: 'saturn' } });
    expect(exportOptions('vedic-ashtakavarga', on)).toEqual({ density: 'full', table: 'saturn' });
    const sav = state({ vedic: { density: 'glyphs', layout: 'ashtakavarga', table: 'sav' } });
    expect(exportOptions('vedic-ashtakavarga', sav)).toEqual({ density: 'glyphs' });
  });
  it('is the detail and nothing else for the KP picture', () => {
    expect(exportOptions('kp-sublords', state({ kp: { density: 'labelled' } }))).toEqual({
      density: 'labelled',
    });
    expect(exportOptions('kp-sublords', state({ kp: null }))).toEqual({});
  });
  it('is addressed to the print view by the word of the picture and the table', () => {
    expect(
      printHref('abc', 'vedic', '2026-11-05', 'ashtakavarga', undefined, undefined, 'moon'),
    ).toMatch(/\?kind=vedic&as_of=2026-11-05&layout=ashtakavarga&table=moon$/);
    expect(
      printHref('abc', 'vedic', undefined, 'ashtakavarga', undefined, undefined, 'sav'),
    ).toMatch(/\?kind=vedic&layout=ashtakavarga$/);
    expect(printHref('abc', 'kp', '2026-11-05')).toMatch(/\?kind=kp&as_of=2026-11-05$/);
  });
});

describe('the (i) ids the two scenes carry (Beginner mode reads them from the scene)', () => {
  const avTerms = (
    table: Parameters<typeof vedicAshtakavargaScene>[3],
    density: 'glyphs' | 'labelled' = 'labelled',
  ) => {
    const input = vedicAshtakavargaOf(ashtakavargaPayload(), 'en');
    return sceneTerms(
      vedicAshtakavargaScene(input, 'en', density, table) as NonNullable<
        ReturnType<typeof vedicAshtakavargaScene>
      >,
    ).sort();
  };
  it("are the point on the count of a graha's or the Ascendant's table, the seven added on the table of that name, and the planet or the angle of the name of the table", () => {
    expect(avTerms('sav')).toEqual(['angle:ascendant', 'vedic:sarva']);
    expect(avTerms('saturn')).toEqual(['angle:ascendant', 'planet:saturn', 'vedic:bindu']);
    expect(avTerms('lagna')).toEqual(['angle:ascendant', 'vedic:bindu']);
    // The Ascendant's mark is drawn from "Names and numbers" up.
    expect(avTerms('sav', 'glyphs')).toEqual(['vedic:sarva']);
    expect(avTerms('moon', 'glyphs')).toEqual(['planet:moon', 'vedic:bindu']);
  });
  it('are the sub lord, the star lord and the cusp, and the planets by their own ids, and no cusp id without the place', () => {
    const terms = (p: ReturnType<typeof kpSublordsPayload>) => {
      const input = kpSublordsOf(p, 'en');
      return sceneTerms(
        kpSublordsScene(input, 'en', 'labelled') as NonNullable<ReturnType<typeof kpSublordsScene>>,
      ).sort();
    };
    const planets = [
      'planet:jupiter',
      'planet:mars',
      'planet:mercury',
      'planet:moon',
      'planet:saturn',
      'planet:sun',
      'planet:venus',
      'point:north-node',
      'point:south-node',
    ];
    expect(terms(kpSublordsPayload())).toEqual([
      'kp:cusp',
      'kp:star-lord',
      'kp:sub-lord',
      ...planets,
    ]);
    expect(terms(kpSublordsWithout('place_withheld'))).toEqual([
      'kp:star-lord',
      'kp:sub-lord',
      ...planets,
    ]);
  });
});
