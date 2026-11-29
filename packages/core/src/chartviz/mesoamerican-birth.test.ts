// The Mesoamerican birth picture (MM.D slice D-1, docs/handoffs/mm-diagrams-status.md 3.1, 5.1 and 5.5), pure scene tests. Phase 1 of the
// build: what needs a closed list that phase 2 edits (the `meso` terms of `terms.ts`, the `cycles` style family, the export strings, the
// outlined character set) is tested in phase 2. Fixtures: 2012-12-21 is 13.0.0.0.0 = 4 Ajaw 3 K'ank'in under 584283, position 160 (SPEC 12.9;
// published); 1992-10-24 is computed from the repository's own formula (`computed, not a published value`, status 5.2: position 77, 12 Kaban);
// the Dreamspell cells are the formula's (status 5.3), `computed, not a published value` too, with test names that are not the pack's.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { p2Findings } from '../guides/p2.js';
import type { MesoamericanPayload } from '../providers/mesoamerican.js';
import { thirteenDayGroup } from '../providers/mesoamerican-calendar.js';
import type { ProviderOptions } from '../providers/types.js';
import { stripPhones } from '../redaction/index.js';
import {
  type BirthDirection,
  buildMesoamericanBirthScene,
  type DreamspellInput,
  MESO_FRAME,
  MESOAMERICAN_BIRTH_TERMS,
  type MesoamericanBirthInput,
  mesoamericanBirthMarks,
  mesoamericanBirthNavigate,
  mesoamericanBirthOf,
  mesoamericanTextBox,
  tzolkinPosition,
} from './mesoamerican-birth.js';
import {
  MESOAMERICAN_BIRTH_STRINGS_EN as EN,
  MESOAMERICAN_BIRTH_STRINGS_ZH_TW,
  MESOAMERICAN_HEADER_EN,
  MESOAMERICAN_HEADER_ZH_CN,
  MESOAMERICAN_HEADER_ZH_TW,
  type MesoamericanBirthStrings,
  mesoamericanBirthWords,
  mesoamericanHeaderWords,
  MESOAMERICAN_BIRTH_STRINGS_ZH_CN as ZH,
} from './mesoamerican-birth-strings.js';
import {
  DREAM_NAMES,
  dreamspellOf,
  LEAP_DAY,
  loadMesoamericanOptions,
  mesoamericanPayloadOf,
} from './mesoamerican-birth-test-util.js';
import { createOutliner, outlineMissing } from './outlines/index.js';
import {
  type Density,
  makeScene,
  type Scene,
  type SceneNode,
  sceneKeys,
  TERM_ID,
  type TextNode,
  walkNodes,
} from './scene.js';
import { sceneToSvg } from './svg.js';
import { sceneTerms } from './terms.js';
import { expectClosedSvg } from './test-svg.js';
import { THEMES } from './tones.js';

const GOLDEN = join(import.meta.dirname, '../../../../fixtures/charts/golden');
const DENSITIES: readonly Density[] = ['glyphs', 'labelled', 'full'];
/** The 会 of the Chinese lint, written as an escape so that this file does not hold the character. */
const HUI = ['会', '會'];
const COMPUTED = 'computed, not a published value';
const LABEL = 'Dreamspell count (modern, 1990), not the traditional count';

let opts: ProviderOptions;
let spec: MesoamericanPayload;
let second: MesoamericanPayload;
beforeAll(async () => {
  opts = await loadMesoamericanOptions();
  spec = mesoamericanPayloadOf(opts, '2012-12-21');
  second = mesoamericanPayloadOf(opts, '1992-10-24');
});

const inputOf = (
  p: MesoamericanPayload,
  ds?: DreamspellInput | null,
  language = 'en',
): MesoamericanBirthInput => {
  const i = mesoamericanBirthOf(p, language);
  if (!i) throw new Error('no birth page');
  // The tests that draw a fixed cross pass it; with none given the chart has no count (the typed state), as before the payload held one.
  return { ...i, dreamspell: ds ?? null };
};
/** The input as the REAL payload gives it: the block of `payload.dreamspell`, with the names of `labels.dreamspell`. */
const realInputOf = (p: MesoamericanPayload, language = 'en'): MesoamericanBirthInput => {
  const i = mesoamericanBirthOf(p, language);
  if (!i) throw new Error('no birth page');
  return i;
};
const must = (s: Scene | null): Scene => {
  expect(s).not.toBeNull();
  return s as Scene;
};
const build = (
  i: MesoamericanBirthInput,
  o: { density?: Density; strings?: MesoamericanBirthStrings; label?: string } = {},
): Scene => must(buildMesoamericanBirthScene(i, { strings: EN, ...o }));
const all = (s: Scene): SceneNode[] => [...walkNodes(s.layers)];
const texts = (s: Scene): TextNode[] => all(s).filter((n): n is TextNode => n.type === 'text');
const node = (s: Scene, key: string): SceneNode => {
  const n = all(s).find((x) => x.key === key);
  if (!n) throw new Error(`no node ${key}`);
  return n;
};
const textOf = (s: Scene, key: string): string => (node(s, key) as TextNode).text;
const rectCount = (s: Scene, prefix: string) =>
  all(s).filter((n) => n.type === 'rect' && n.key.startsWith(`${prefix}.bar.`)).length;
const dotCount = (s: Scene, prefix: string) =>
  all(s).filter((n) => n.type === 'circle' && n.key.startsWith(`${prefix}.dot.`)).length;
const hasShell = (s: Scene, prefix: string) => all(s).some((n) => n.key === `${prefix}.shell`);

const SPEC_DS = dreamspellOf(207);
const SECOND_DS = dreamspellOf(129);

// ---- the position in the 260 count ----------------------------------------------------------------------------------------------------

describe('the position in the 260 count is 13 * (index - 1) + day of the thirteen-day group', () => {
  it('equals the Tzolk’in position of the day count n, for 2,000 consecutive days and the era dates', () => {
    const mod = (a: number, b: number) => ((a % b) + b) % b;
    for (let n = -1000; n < 1000; n++)
      expect(tzolkinPosition(thirteenDayGroup(n)), String(n)).toBe(mod(n + 159, 260) + 1);
    for (const n of [1_872_000, 1_864_637, 1_714_878, 2_011_000])
      expect(tzolkinPosition(thirteenDayGroup(n)), String(n)).toBe(mod(n + 159, 260) + 1);
  });

  it('is 160 at 13.0.0.0.0 (the SPEC 12.9 fixture, 4 Ajaw: published), 77 on 1992-10-24 (computed, not a published value) and in 1 to 260', () => {
    expect(tzolkinPosition({ index: 13, day: 4 })).toBe(160);
    expect(tzolkinPosition(spec.thirteen_day_group)).toBe(160);
    expect(tzolkinPosition(second.thirteen_day_group)).toBe(77);
    for (let index = 1; index <= 20; index++)
      for (let day = 1; day <= 13; day++)
        expect(tzolkinPosition({ index, day })).toBe(13 * (index - 1) + day);
    expect(tzolkinPosition({ index: 1, day: 1 })).toBe(1);
    expect(tzolkinPosition({ index: 20, day: 13 })).toBe(260);
  });
});

// ---- the adapter ---------------------------------------------------------------------------------------------------------------------------

describe('the adapter from the payload', () => {
  it('reads the SPEC fixture 13.0.0.0.0 (published): 4 Ajaw 3 K’ank’in, group 13, Lord G9, year bearer 1 Kaban', () => {
    const i = inputOf(spec);
    expect(i.longCount).toEqual({ baktun: 13, katun: 0, tun: 0, winal: 0, kin: 0 });
    expect(i.tzolkin).toEqual({ number: 4, sign: 'Ajaw' });
    expect(i.haab).toEqual({ day: 3, month: "K'ank'in" });
    expect(i.calendarRound).toEqual({ tzolkin: i.tzolkin, haab: i.haab });
    expect(i.group).toEqual({ index: 13, day: 4, firstSign: 'Kaban' });
    expect(i.lord).toBe(9);
    expect(i.yearBearer).toEqual({ number: 1, sign: 'Kaban' });
    expect(i.aztec).toEqual({ number: 4, sign: 'Xochitl', groupIndex: 13, alignment: 'caso' });
    expect(i.correlation).toBe(584283);
    expect(i.dreamspell).toBeNull();
  });

  it(`reads a second date, 1992-10-24 (${COMPUTED}): 12.18.19.9.17, 12 Kaban, position 77`, () => {
    const i = inputOf(second);
    expect(i.longCount).toEqual({ baktun: 12, katun: 18, tun: 19, winal: 9, kin: 17 });
    expect(i.tzolkin).toEqual({ number: 12, sign: 'Kaban' });
    expect(tzolkinPosition(i.group)).toBe(77);
    expect(i.tzolkin.number).toBe(i.group.day);
  });

  it('passes the Dreamspell block through untouched, and a missing one is null (the later slice only wires the payload)', () => {
    expect(inputOf(spec, SPEC_DS).dreamspell).toBe(SPEC_DS);
    expect(inputOf(spec, null).dreamspell).toBeNull();
    expect(inputOf(spec, undefined).dreamspell).toBeNull();
  });

  it('picks a name by the language of the file from the payload’s own labels, a plain string as it is, a missing label as its key', () => {
    const p = structuredClone(spec);
    p.labels.maya.ajaw = { name: { en: 'Ajaw', 'zh-CN': '阿豪', zh: '阿豪' } };
    p.labels.haab = {};
    expect(inputOf(p, null, 'en').tzolkin.sign).toBe('Ajaw');
    expect(inputOf(p, null, 'zh-CN').tzolkin.sign).toBe('阿豪');
    expect(inputOf(p, null, 'zh-TW').tzolkin.sign).toBe('阿豪');
    expect(inputOf(p).haab.month).toBe('kankin');
    // A key the labels do not name is drawn as the key; a name never comes from the prototype chain.
    const q = structuredClone(spec);
    q.tzolkin = { number: 4, sign: 'constructor' };
    expect(inputOf(q).tzolkin.sign).toBe('constructor');
  });

  it('is null for something that is not a Mesoamerican payload', () => {
    expect(mesoamericanBirthOf({} as MesoamericanPayload)).toBeNull();
    expect(mesoamericanBirthOf(undefined as unknown as MesoamericanPayload)).toBeNull();
  });
});

// ---- the adapter reads the REAL payload block (SPEC 12.9 after R-3a4; ADR-0133) -----------------------------------------------------------------

describe('the adapter reads payload.dreamspell and labels.dreamspell', () => {
  it(`reads the kin, the four positions and the names of 2012-12-21 (kin 207 is the status's worked example; the four cells are ${COMPUTED})`, () => {
    const d = realInputOf(spec).dreamspell;
    expect(d?.kin).toBe(207);
    expect(d?.seal).toBe('blue-hand');
    expect(d?.tone).toBe(12);
    expect(d?.positions).toEqual(spec.dreamspell?.positions);
    expect(d?.names?.seal?.['blue-hand']).toBe('Blue Hand');
    expect(d?.names?.tone?.['12']).toBe('Crystal');
    // The default school shows plain words: no traditional name travels.
    expect(d?.names?.position).toBeUndefined();
    const s = build(realInputOf(spec));
    expect(texts(s).some((t) => t.text === 'kin 207')).toBe(true);
    expect(s.desc).toContain('Centre: kin 207, tone 12, Blue Hand');
  });

  it('is the cross the pack computes for every one of 365 days, with a seal name for each cell (no key is ever drawn as its key)', () => {
    for (const date of days365()) {
      const i = realInputOf(mesoamericanPayloadOf(opts, date));
      const d = i.dreamspell;
      if (d === null || d.kin === null) continue;
      const cells = [{ kin: d.kin, seal: d.seal as string }, ...Object.values(d.positions ?? {})];
      for (const c of cells) expect(d.names?.seal?.[c.seal], `${date} ${c.seal}`).toMatch(/\s/);
      expect(buildMesoamericanBirthScene(i, { strings: EN }), date).not.toBeNull();
    }
  });

  it('puts the traditional position names where the school shows them, in the five places of the cross, and the plain words otherwise', () => {
    const p = mesoamericanPayloadOf(opts, '2012-12-21', { school: 'traditional-names' });
    const d = realInputOf(p).dreamspell;
    expect(d?.names?.position).toEqual({
      centre: 'Destiny',
      top: 'Guide',
      right: 'Analog',
      left: 'Antipode',
      bottom: 'Occult',
    });
    const s = build(realInputOf(p));
    expect(textOf(s, 'meso.b.top.caption')).toBe('Guide');
    expect(textOf(s, 'meso.b.centre.caption')).toBe('Destiny');
    expect(s.desc).toContain('Destiny: kin 207');
    const plain = build(realInputOf(spec));
    expect(textOf(plain, 'meso.b.top.caption')).toBe('Top');
  });

  it('is the typed state "leap day" for 29 February, and never a neighbour’s kin', () => {
    const p = mesoamericanPayloadOf(opts, '2000-02-29');
    expect(realInputOf(p).dreamspell).toEqual({ kin: null, reason: 'leap_day' });
    expect(texts(build(realInputOf(p))).some((t) => t.text === EN.leapDay)).toBe(true);
  });

  it('is the typed state "not in this chart" for a payload without the key (an old snapshot) and for the reason not_in_pack', () => {
    const old = structuredClone(spec);
    delete old.dreamspell;
    expect(realInputOf(old).dreamspell).toBeNull();
    const none = structuredClone(spec);
    none.dreamspell = {
      count: 'dreamspell',
      kin: null,
      seal: null,
      tone: null,
      positions: null,
      conventions: null,
      reason: 'not_in_pack',
    };
    expect(realInputOf(none).dreamspell).toBeNull();
    expect(texts(build(realInputOf(none))).some((t) => t.text === EN.notInChart)).toBe(true);
  });

  it('picks the seal and tone names in the language of the file (a Chinese name when the pack holds one, else the English one)', () => {
    const p = structuredClone(spec);
    const seals = p.labels.dreamspell?.seals;
    if (!seals?.['blue-hand']) throw new Error('no seal label');
    seals['blue-hand'] = { name: { en: 'Blue Hand', 'zh-CN': '蓝手' } };
    expect(realInputOf(p, 'zh-CN').dreamspell?.names?.seal?.['blue-hand']).toBe('蓝手');
    expect(realInputOf(p, 'zh-TW').dreamspell?.names?.seal?.['blue-hand']).toBe('蓝手');
    expect(realInputOf(p, 'en').dreamspell?.names?.seal?.['blue-hand']).toBe('Blue Hand');
  });
});

// ---- the scene: the SPEC fixture and a second date ---------------------------------------------------------------------------------------

describe('panel A for the SPEC fixture 13.0.0.0.0 = 4 Ajaw = position 160 (published)', () => {
  const scene = () => build(inputOf(spec, SPEC_DS));

  it('draws the Long Count as five columns of bar-and-dot numerals: 13 is two bars and three dots, the zeros are shells', () => {
    const s = scene();
    expect(rectCount(s, 'meso.a.lc.baktun.numeral')).toBe(2);
    expect(dotCount(s, 'meso.a.lc.baktun.numeral')).toBe(3);
    for (const col of ['katun', 'tun', 'winal', 'day']) {
      expect(hasShell(s, `meso.a.lc.${col}.numeral`), col).toBe(true);
      expect(rectCount(s, `meso.a.lc.${col}.numeral`), col).toBe(0);
    }
    // The digit under each numeral and the dots between the columns, one text each (never one run of digits and dots).
    expect(
      ['baktun', 'katun', 'tun', 'winal', 'day'].map((c) => textOf(s, `meso.a.lc.${c}.n`)),
    ).toEqual(['13', '0', '0', '0', '0']);
    expect([1, 2, 3, 4].map((i) => textOf(s, `meso.a.lc.sep.${i}`))).toEqual(['.', '.', '.', '.']);
  });

  it('draws the Tzolk’in cartouche: four dots, the number 4, Ajaw and the text "position 160 of 260"', () => {
    const s = scene();
    expect(dotCount(s, 'meso.a.tzolkin.numeral')).toBe(4);
    expect(rectCount(s, 'meso.a.tzolkin.numeral')).toBe(0);
    expect(textOf(s, 'meso.a.tzolkin.day.n')).toBe('4');
    expect(textOf(s, 'meso.a.tzolkin.day.name')).toBe('Ajaw');
    expect(textOf(s, 'meso.a.tzolkin.position')).toBe('position 160 of 260');
    expect(node(s, 'meso.a.tzolkin').data).toEqual({ number: 4, position: 160 });
  });

  it('draws the Haab day and month, the Calendar Round pair, the year bearer and the Aztec day', () => {
    const s = scene();
    expect(dotCount(s, 'meso.a.haab.numeral')).toBe(3);
    expect(textOf(s, 'meso.a.haab.day.n')).toBe('3');
    expect(textOf(s, 'meso.a.haab.day.name')).toBe("K'ank'in");
    expect([
      textOf(s, 'meso.a.round.tzolkin.n'),
      textOf(s, 'meso.a.round.tzolkin.name'),
      textOf(s, 'meso.a.round.haab.n'),
      textOf(s, 'meso.a.round.haab.name'),
    ]).toEqual(['4', 'Ajaw', '3', "K'ank'in"]);
    expect([textOf(s, 'meso.a.bearer.day.n'), textOf(s, 'meso.a.bearer.day.name')]).toEqual([
      '1',
      'Kaban',
    ]);
    expect(dotCount(s, 'meso.a.bearer.numeral')).toBe(1);
    expect([
      textOf(s, 'meso.a.aztec.day.n'),
      textOf(s, 'meso.a.aztec.day.name'),
      textOf(s, 'meso.a.aztec.group'),
      textOf(s, 'meso.a.aztec.alignment'),
    ]).toEqual(['4', 'Xochitl', 'group 13 of 20', 'alignment caso']);
  });

  it('draws the thirteen-day strip 1 to 13 with the birth day (4) marked by an inverted cell, and names only the birth day and the first sign', () => {
    const s = scene();
    for (let d = 1; d <= 13; d++) {
      expect(textOf(s, `meso.a.group.d${d}.n`)).toBe(String(d));
      const cell = node(s, `meso.a.group.d${d}`);
      expect(cell.type === 'rect' && cell.fill, `cell ${d}`).toBe(d === 4 ? 'ink' : 'face');
      expect(cell.type === 'rect' && cell.width, `cell ${d}`).toBe(d === 4 ? 2.5 : 1);
    }
    expect(textOf(s, 'meso.a.group.index')).toBe('group 13 of 20');
    expect([textOf(s, 'meso.a.group.first.n'), textOf(s, 'meso.a.group.first.name')]).toEqual([
      '1',
      'Kaban',
    ]);
    expect([textOf(s, 'meso.a.group.birth.n'), textOf(s, 'meso.a.group.birth.name')]).toEqual([
      '4',
      'Ajaw',
    ]);
    // Exactly two sign names in the strip: nothing else of the 13 days is named.
    const names = texts(s).filter((t) => t.key.startsWith('meso.a.group.') && t.role === 'name');
    expect(names.map((t) => t.text).sort()).toEqual(['Ajaw', 'Kaban']);
  });

  it('draws the Lords of the Night ring G1 to G9 with G9 inverted, and the name G9 at its centre', () => {
    const s = scene();
    for (let k = 1; k <= 9; k++) {
      const c = node(s, `meso.a.lord.g${k}`);
      expect(c.type === 'circle' && c.fill, `G${k}`).toBe(k === 9 ? 'ink' : 'face');
      expect(textOf(s, `meso.a.lord.g${k}.n`)).toBe(`G${k}`);
    }
    expect(textOf(s, 'meso.a.lord.name')).toBe('G9');
    expect(node(s, 'meso.a.lord').data).toEqual({ g: 9 });
  });

  it('names no lord: the ring says only G and a number (SPEC 12.9 stores no lord names)', () => {
    const s = scene();
    for (const t of texts(s).filter((x) => x.key.startsWith('meso.a.lord.')))
      expect(t.text, t.key).toMatch(/^G[1-9]$|^Lord of the Night$/);
  });
});

describe(`panel A for a second date, 1992-10-24 (${COMPUTED}): 12.18.19.9.17, 12 Kaban, position 77`, () => {
  const scene = () => build(inputOf(second, SECOND_DS));
  it('draws every Long Count column with the bars and dots of its value', () => {
    const s = scene();
    const cols = [
      ['baktun', 12],
      ['katun', 18],
      ['tun', 19],
      ['winal', 9],
      ['day', 17],
    ] as const;
    for (const [c, v] of cols) {
      expect(rectCount(s, `meso.a.lc.${c}.numeral`), `${c} bars`).toBe(Math.floor(v / 5));
      expect(dotCount(s, `meso.a.lc.${c}.numeral`), `${c} dots`).toBe(v % 5);
      expect(textOf(s, `meso.a.lc.${c}.n`)).toBe(String(v));
    }
  });
  it('draws 12 Kaban, position 77 of 260, the Haab day 0 as a shell, and the birth cell 12 of the strip', () => {
    const s = scene();
    expect(textOf(s, 'meso.a.tzolkin.position')).toBe('position 77 of 260');
    expect([textOf(s, 'meso.a.tzolkin.day.n'), textOf(s, 'meso.a.tzolkin.day.name')]).toEqual([
      '12',
      'Kaban',
    ]);
    expect(hasShell(s, 'meso.a.haab.numeral')).toBe(true);
    const cell = node(s, 'meso.a.group.d12');
    expect(cell.type === 'rect' && cell.fill).toBe('ink');
  });
  it('is the case of the phone trap: the Long Count has nine digits, and no text node holds them as one run', () => {
    const s = scene();
    for (const t of texts(s)) expect(stripPhones(t.text), t.key).toBe(t.text);
    expect(s.desc).not.toMatch(/12\.18\.19\.9\.17/);
    expect(stripPhones(s.desc)).toBe(s.desc);
  });
});

describe('a Long Count column beyond 19 is drawn as its digits only (a numeral is never guessed)', () => {
  it('has no numeral for 20 and still draws the digit', () => {
    const i = inputOf(spec);
    i.longCount = { ...i.longCount, baktun: 20 };
    const s = build(i);
    expect(textOf(s, 'meso.a.lc.baktun.n')).toBe('20');
    expect(all(s).some((n) => n.key.startsWith('meso.a.lc.baktun.numeral'))).toBe(false);
  });
});

// ---- panel B -------------------------------------------------------------------------------------------------------------------------------

describe('panel B, the Dreamspell cross', () => {
  it('draws a centre and four cells by plain position words, each with the kin, the tone numeral and the seal name (kin 207: computed, not a published value)', () => {
    const s = build(inputOf(spec, SPEC_DS));
    const want = {
      centre: [207, 'Blue Hand', 12],
      top: [259, 'Blue Storm', 12],
      left: [77, 'Red Earth', 12],
      right: [12, 'Yellow Human', 12],
      bottom: [54, 'White Wizard', 2],
    } as const;
    for (const [pos, [kin, seal, tone]] of Object.entries(want)) {
      const key = `meso.b.${pos}`;
      expect(textOf(s, `${key}.kin`), pos).toBe(`kin ${kin}`);
      expect(textOf(s, `${key}.caption`), pos).toBe(pos[0]?.toUpperCase() + pos.slice(1));
      expect(
        (node(s, `${key}.seal`) as { children: TextNode[] }).children.map((c) => c.text).join(' '),
        pos,
      ).toBe(seal);
      expect(textOf(s, `${key}.tone.n`), pos).toBe(String(tone));
      expect(rectCount(s, `${key}.tone`) * 5 + dotCount(s, `${key}.tone`), pos).toBe(tone);
    }
  });

  it('puts the Guide above, the Antipode left, the Analog right and the Occult below, centred on the centre cell', () => {
    const marks = mesoamericanBirthMarks(build(inputOf(spec, SPEC_DS)));
    const box = (k: string) => (marks.find((m) => m.key === k) as (typeof marks)[number]).box;
    const c = box('meso.b.centre');
    expect(box('meso.b.top').x).toBe(c.x);
    expect(box('meso.b.top').y + box('meso.b.top').h).toBeLessThan(c.y);
    expect(box('meso.b.bottom').x).toBe(c.x);
    expect(box('meso.b.bottom').y).toBeGreaterThan(c.y + c.h);
    expect(box('meso.b.left').y).toBe(c.y);
    expect(box('meso.b.left').x + box('meso.b.left').w).toBeLessThan(c.x);
    expect(box('meso.b.right').y).toBe(c.y);
    expect(box('meso.b.right').x).toBeGreaterThan(c.x + c.w);
    expect(c.x + c.w / 2).toBe(MESO_FRAME.left + MESO_FRAME.panelW / 2);
  });

  it('carries the label as a drawn text node, in the title and in the description, at every density and in every state', () => {
    for (const ds of [SPEC_DS, LEAP_DAY, null])
      for (const density of DENSITIES) {
        const s = build(inputOf(spec, ds), { density });
        expect(textOf(s, 'meso.b.label.0'), `${density}`).toBe(LABEL);
        expect(s.title).toContain(LABEL);
        expect(s.desc).toContain(LABEL);
        expect(s.title.startsWith('Mesoamerican birth day')).toBe(true);
      }
  });

  it('is a typed state when the chart has no Dreamspell block: a frame with "The Dreamspell count is not in this chart"', () => {
    for (const ds of [null, undefined]) {
      const s = build(inputOf(spec, ds));
      expect(textOf(s, 'meso.b.state.text')).toBe('The Dreamspell count is not in this chart');
      expect(all(s).some((n) => n.key.startsWith('meso.b.centre'))).toBe(false);
      expect(
        mesoamericanBirthMarks(s)
          .map((m) => m.key)
          .slice(-1),
      ).toEqual(['meso.b.state']);
      expect(s.desc).toContain('The Dreamspell count is not in this chart');
    }
  });

  it('is a typed state on 29 February: no kin, never the neighbour’s', () => {
    const s = build(inputOf(spec, LEAP_DAY));
    expect(textOf(s, 'meso.b.state.text')).toBe('No Dreamspell kin on 29 February');
    expect(all(s).some((n) => n.key.startsWith('meso.b.centre'))).toBe(false);
    expect(texts(s).some((t) => /^kin \d/.test(t.text))).toBe(false);
  });

  it('draws only the centre when the four related kins are absent', () => {
    const s = build(inputOf(spec, { ...SPEC_DS, positions: null }));
    expect(
      mesoamericanBirthMarks(s)
        .filter((m) => m.key.startsWith('meso.b.'))
        .map((m) => m.key),
    ).toEqual(['meso.b.centre']);
  });

  it('draws a seal key as it is when the names are not passed in, and wraps a long name inside its cell', () => {
    const { names: _names, ...noNames } = SPEC_DS;
    const s = build(inputOf(spec, noNames));
    expect(
      (node(s, 'meso.b.centre.seal') as { children: TextNode[] }).children.map((c) => c.text),
    ).toEqual(['blue-hand']);
    const long = build(
      inputOf(spec, {
        ...SPEC_DS,
        names: { seal: { 'blue-hand': 'Yellow Cosmic Warrior of Many Worlds' } },
      }),
    );
    const kids = (node(long, 'meso.b.centre.seal') as { children: TextNode[] }).children;
    expect(kids.length).toBeGreaterThan(1);
    const frame = mesoamericanBirthMarks(long).find((m) => m.key === 'meso.b.centre')?.box;
    for (const k of kids)
      expect(mesoamericanTextBox(k).x1).toBeLessThanOrEqual((frame?.x ?? 0) + (frame?.w ?? 0));
  });

  it('refuses a cross it cannot draw (a kin or tone outside its range, a cell with no seal): null, never a guess', () => {
    for (const bad of [
      { ...SPEC_DS, kin: 0 },
      { ...SPEC_DS, kin: 261 },
      { ...SPEC_DS, tone: 14 },
      { ...SPEC_DS, seal: '' },
      { ...SPEC_DS, kin: 1.5 },
      {
        ...SPEC_DS,
        positions: {
          ...(SPEC_DS.positions as NonNullable<DreamspellInput['positions']>),
          guide: { kin: 300, seal: 'x', tone: 1 },
        },
      },
    ])
      expect(buildMesoamericanBirthScene(inputOf(spec, bad), { strings: EN })).toBeNull();
  });

  it('refuses a birth page it cannot draw (a number outside its range): null', () => {
    for (const change of [
      (i: MesoamericanBirthInput) => {
        i.tzolkin.number = 14;
      },
      (i: MesoamericanBirthInput) => {
        i.haab.day = 20;
      },
      (i: MesoamericanBirthInput) => {
        i.group.index = 21;
      },
      (i: MesoamericanBirthInput) => {
        i.lord = 10;
      },
      (i: MesoamericanBirthInput) => {
        i.longCount.winal = -1;
      },
      (i: MesoamericanBirthInput) => {
        i.correlation = Number.NaN;
      },
    ]) {
      const i = inputOf(spec);
      change(i);
      expect(buildMesoamericanBirthScene(i, { strings: EN })).toBeNull();
    }
  });
});

// ---- the three densities ------------------------------------------------------------------------------------------------------------------------

describe('the three densities', () => {
  const i = () => inputOf(spec, SPEC_DS);

  it('is `labelled` by default', () => {
    const s = must(buildMesoamericanBirthScene(i(), { strings: EN }));
    expect(s.density).toBe('labelled');
    expect(textOf(s, 'meso.a.caption')).toBe('Traditional count');
  });

  it('`glyphs` draws numerals and numbers only (and the label of panel B): no day, month or seal name, no caption', () => {
    const s = build(i(), { density: 'glyphs' });
    for (const t of texts(s).filter((x) => !x.key.startsWith('meso.b.label.')))
      expect(t.text, t.key).toMatch(/^[\d.]+$/);
    expect(textOf(s, 'meso.a.tzolkin.position')).toBe('160');
    expect(textOf(s, 'meso.b.centre.kin')).toBe('207');
    expect(all(s).some((n) => n.key.endsWith('.caption'))).toBe(false);
    // The numerals are all still there.
    expect(dotCount(s, 'meso.a.tzolkin.numeral')).toBe(4);
    expect(mesoamericanBirthMarks(s).length).toBe(mesoamericanBirthMarks(build(i())).length);
  });

  it('`labelled` names the signs, the month, the position words and the seals, but not the correlation', () => {
    const s = build(i(), { density: 'labelled' });
    expect(texts(s).map((t) => t.text)).toEqual(
      expect.arrayContaining([
        'Ajaw',
        "K'ank'in",
        'Kaban',
        'Xochitl',
        'Long Count',
        'Centre',
        'Top',
        'Blue Hand',
      ]),
    );
    expect(all(s).some((n) => n.key === 'meso.a.correlation')).toBe(false);
  });

  it('`full` adds the correlation constant and the day counts (the Long Count in days, 1,872,000 at 13.0.0.0.0), and the tone names', () => {
    const s = build(i(), { density: 'full' });
    expect(textOf(s, 'meso.a.correlation.n')).toBe('584283');
    expect(textOf(s, 'meso.a.correlation.days')).toBe('1872000');
    expect(node(s, 'meso.a.correlation').data).toEqual({ correlation: 584283, days: 1872000 });
    expect(textOf(s, 'meso.b.centre.tone.name')).toBe('Crystal');
    const second2 = build(inputOf(second, SECOND_DS), { density: 'full' });
    expect(textOf(second2, 'meso.a.correlation.days')).toBe('1864637');
  });

  it('puts the correlation of the payload in the description at every density (the picture says it from `full`)', () => {
    const other = mesoamericanPayloadOf(opts, '2012-12-21', { correlation: 584285 });
    for (const density of DENSITIES) {
      expect(build(i(), { density }).desc).toContain('Correlation 584283');
      expect(build(inputOf(other, SPEC_DS), { density }).desc).toContain('Correlation 584285');
    }
  });

  it('grows in height with its panels: the typed state is shorter than the cross, `full` taller than `labelled`', () => {
    const cross = build(i());
    const typed = build(inputOf(spec, null));
    expect(cross.width).toBe(640);
    expect(typed.height).toBeLessThan(cross.height);
    expect(build(i(), { density: 'full' }).height).toBeGreaterThan(cross.height);
    expect(cross.viewBox).toBe(`0 0 640 ${cross.height}`);
  });
});

// ---- marks, terms, keys, navigation --------------------------------------------------------------------------------------------------------

describe('marks, terms and keys', () => {
  const A = ['baktun', 'katun', 'tun', 'winal', 'day']
    .map((c) => `meso.a.lc.${c}`)
    .concat([
      'meso.a.tzolkin',
      'meso.a.haab',
      'meso.a.round',
      'meso.a.group',
      'meso.a.lord',
      'meso.a.bearer',
      'meso.a.aztec',
    ]);
  const B = ['centre', 'top', 'left', 'right', 'bottom'].map((p) => `meso.b.${p}`);
  const TERMS: Record<string, string> = {
    'meso.a.lc.baktun': 'baktun',
    'meso.a.lc.katun': 'katun',
    'meso.a.lc.tun': 'tun',
    'meso.a.lc.winal': 'winal',
    'meso.a.lc.day': 'long-count-day',
    'meso.a.tzolkin': 'tzolkin',
    'meso.a.haab': 'haab',
    'meso.a.round': 'calendar-round',
    'meso.a.group': 'thirteen-day-group',
    'meso.a.lord': 'lord-of-night',
    'meso.a.bearer': 'year-bearer',
    'meso.a.aztec': 'aztec-day',
    'meso.a.correlation': 'correlation',
    'meso.b.centre': 'kin',
    'meso.b.state': 'dreamspell',
  };

  it('has one mark per panel cell in reading order: the Long Count columns, the cartouches, the strip, the ring, then the cross from its centre', () => {
    const s = build(inputOf(spec, SPEC_DS));
    expect(mesoamericanBirthMarks(s).map((m) => m.key)).toEqual([...A, ...B]);
    const full = build(inputOf(spec, SPEC_DS), { density: 'full' });
    expect(mesoamericanBirthMarks(full).map((m) => m.key)).toEqual([
      ...A,
      'meso.a.correlation',
      ...B,
    ]);
    expect(mesoamericanBirthMarks(build(inputOf(spec, null))).map((m) => m.key)).toEqual([
      ...A,
      'meso.b.state',
    ]);
  });

  it('gives every mark a term of the list of status 3.1 (namespace meso), a label that is names and numbers, a frame rect and a box in the scene', () => {
    const s = build(inputOf(spec, SPEC_DS), { density: 'full' });
    for (const m of mesoamericanBirthMarks(s)) {
      if (TERMS[m.key]) expect(m.term, m.key).toBe(`meso:${TERMS[m.key]}`);
      expect(m.term, m.key).toMatch(/^meso:/);
      expect(m.label.length, m.key).toBeGreaterThan(0);
      expect(node(s, `${m.key}.frame`).type).toBe('rect');
      expect(m.box.x).toBeGreaterThanOrEqual(0);
      expect(m.box.y).toBeGreaterThanOrEqual(0);
      expect(m.box.x + m.box.w).toBeLessThanOrEqual(s.width);
      expect(m.box.y + m.box.h).toBeLessThanOrEqual(s.height);
    }
  });

  it('keeps the term ids to the 19 of the list, each a valid term id, and carries all 19 across the variants of the picture', () => {
    const seen = new Set<string>();
    for (const ds of [SPEC_DS, LEAP_DAY, null])
      for (const density of DENSITIES)
        for (const t of sceneTerms(build(inputOf(spec, ds), { density }))) seen.add(t);
    for (const t of seen) {
      expect(t).toMatch(TERM_ID);
      expect(t.startsWith('meso:')).toBe(true);
      expect(MESOAMERICAN_BIRTH_TERMS as readonly string[]).toContain(t.slice('meso:'.length));
    }
    expect([...seen].sort()).toEqual(MESOAMERICAN_BIRTH_TERMS.map((n) => `meso:${n}`).sort());
    expect(MESOAMERICAN_BIRTH_TERMS).toHaveLength(19);
    // Phase 2 note: `terms.ts` does not know the `meso` ids yet (`isChartTerm` is false until the registry writer adds them).
  });

  it('has unique node keys and unique mark keys, and no mark key is the start of another (a mark lights what continues its key)', () => {
    for (const ds of [SPEC_DS, LEAP_DAY, null])
      for (const density of DENSITIES) {
        const s = build(inputOf(second, ds), { density });
        const keys = sceneKeys(s);
        expect(new Set(keys).size).toBe(keys.length);
        const marks = mesoamericanBirthMarks(s).map((m) => m.key);
        expect(new Set(marks).size).toBe(marks.length);
        for (const a of marks)
          for (const b of marks)
            if (a !== b) expect(b.startsWith(`${a}.`), `${a} ${b}`).toBe(false);
      }
  });

  it('links a cell and what is drawn in it both ways, so the cell lights as one', () => {
    const s = build(inputOf(spec, SPEC_DS));
    const cell = node(s, 'meso.a.tzolkin');
    expect(cell.links).toEqual(
      expect.arrayContaining([
        'meso.a.tzolkin.position',
        'meso.a.tzolkin.day.n',
        'meso.a.tzolkin.numeral',
      ]),
    );
    expect(node(s, 'meso.a.tzolkin.position').links).toEqual(['meso.a.tzolkin']);
  });

  it('puts the traditional numerals under `bar-dot-numeral`, the Dreamspell tone numeral under `tone` and the seal name under `seal`', () => {
    const s = build(inputOf(spec, SPEC_DS));
    expect(node(s, 'meso.a.tzolkin.numeral').term).toBe('meso:bar-dot-numeral');
    expect(node(s, 'meso.b.centre.tone').term).toBe('meso:tone');
    expect(node(s, 'meso.b.centre.seal').term).toBe('meso:seal');
    expect(node(s, 'meso.b.label.0').term).toBe('meso:dreamspell');
    expect(node(s, 'meso.a.lc.caption').term).toBe('meso:long-count');
  });
});

describe('keyboard navigation', () => {
  const scene = () => build(inputOf(spec, SPEC_DS), { density: 'full' });
  const nav = () => mesoamericanBirthNavigate(mesoamericanBirthMarks(scene()));

  it('goes along the Long Count with the arrows, down from the Tzolk’in to the Calendar Round and up again', () => {
    const go = nav();
    expect(go('meso.a.lc.baktun', 'Right')).toBe('meso.a.lc.katun');
    expect(go('meso.a.lc.winal', 'Right')).toBe('meso.a.lc.day');
    expect(go('meso.a.lc.day', 'Right')).toBe('meso.a.tzolkin');
    expect(go('meso.a.tzolkin', 'Left')).toBe('meso.a.lc.day');
    expect(go('meso.a.tzolkin', 'Down')).toBe('meso.a.round');
    expect(go('meso.a.round', 'Up')).toBe('meso.a.tzolkin');
    expect(go('meso.a.round', 'Left')).toBe('meso.a.haab');
    expect(go('meso.a.haab', 'Down')).toBe('meso.a.group');
    expect(go('meso.a.group', 'Down')).toBe('meso.a.bearer');
  });

  it('crosses the cross: the centre to its four cells and back, and stays at an edge', () => {
    const go = nav();
    expect(go('meso.b.centre', 'Up')).toBe('meso.b.top');
    expect(go('meso.b.centre', 'Down')).toBe('meso.b.bottom');
    expect(go('meso.b.centre', 'Left')).toBe('meso.b.left');
    expect(go('meso.b.centre', 'Right')).toBe('meso.b.right');
    expect(go('meso.b.top', 'Down')).toBe('meso.b.centre');
    expect(go('meso.b.right', 'Left')).toBe('meso.b.centre');
    expect(go('meso.b.bottom', 'Down')).toBe('meso.b.bottom');
    expect(go('meso.b.left', 'Left')).toBe('meso.b.left');
    expect(go('meso.a.lc.baktun', 'Up')).toBe('meso.a.lc.baktun');
  });

  it('goes from panel A to panel B and back, Home to the first cell and End to the last', () => {
    const go = nav();
    expect(go('meso.a.correlation', 'Down')).toBe('meso.b.top');
    expect(go('meso.b.top', 'Up')).toBe('meso.a.correlation');
    expect(go('meso.b.centre', 'Home')).toBe('meso.a.lc.baktun');
    expect(go('meso.a.lc.baktun', 'End')).toBe('meso.b.bottom');
  });

  it('stays on a key it does not know, and reaches every cell from the first by arrows, in every variant', () => {
    for (const ds of [SPEC_DS, LEAP_DAY, null])
      for (const density of DENSITIES) {
        const marks = mesoamericanBirthMarks(build(inputOf(spec, ds), { density }));
        const go = mesoamericanBirthNavigate(marks);
        expect(go('nope', 'Down')).toBe('nope');
        const seen = new Set<string>([(marks[0] as (typeof marks)[number]).key]);
        const todo = [...seen];
        while (todo.length) {
          const at = todo.pop() as string;
          for (const d of ['Left', 'Right', 'Up', 'Down'] as BirthDirection[]) {
            const to = go(at, d);
            if (!seen.has(to)) {
              seen.add(to);
              todo.push(to);
            }
          }
        }
        expect([...seen].sort(), `${density}`).toEqual(marks.map((m) => m.key).sort());
      }
  });
});

// ---- layout: every text inside its cell, no two texts of a cell overlapping --------------------------------------------------------------------

describe('layout', () => {
  const inside = (s: Scene, label: string) => {
    const marks = mesoamericanBirthMarks(s);
    for (const t of texts(s)) {
      const m = marks.find((x) => t.key.startsWith(`${x.key}.`));
      if (!m) continue;
      const b = mesoamericanTextBox(t);
      expect(b.x0, `${label} ${t.key}`).toBeGreaterThanOrEqual(m.box.x + 2);
      expect(b.x1, `${label} ${t.key}`).toBeLessThanOrEqual(m.box.x + m.box.w - 2);
      expect(b.y0, `${label} ${t.key}`).toBeGreaterThanOrEqual(m.box.y);
      expect(b.y1, `${label} ${t.key}`).toBeLessThanOrEqual(m.box.y + m.box.h);
    }
    for (const m of marks) {
      const own = texts(s)
        .filter((t) => t.key.startsWith(`${m.key}.`))
        .map((t) => ({ t, b: mesoamericanTextBox(t) }));
      for (const [i, a] of own.entries())
        for (const c of own.slice(i + 1)) {
          const apart =
            a.b.x1 <= c.b.x0 + 0.5 ||
            c.b.x1 <= a.b.x0 + 0.5 ||
            a.b.y1 <= c.b.y0 + 0.5 ||
            c.b.y1 <= a.b.y0 + 0.5;
          expect(apart, `${label} ${a.t.key} (${a.t.text}) overlaps ${c.t.key} (${c.t.text})`).toBe(
            true,
          );
        }
    }
  };
  const days = (from: string, n: number): string[] => {
    const [y, m, d] = from.split('-').map(Number) as [number, number, number];
    return Array.from({ length: n }, (_, k) =>
      new Date(Date.UTC(y, m - 1, d + k)).toISOString().slice(0, 10),
    );
  };

  it('keeps every text of panel A inside its cell and clear of the others, for all 365 days of a Haab year (every sign, period, lord and Aztec sign among them)', () => {
    for (const date of days('2012-12-21', 365)) {
      const p = mesoamericanPayloadOf(opts, date);
      inside(build(inputOf(p, null), { density: 'full' }), date);
    }
  });

  it('keeps every text of the cross inside its cell for all 260 kin (the long seal names wrap)', () => {
    for (let kin = 1; kin <= 260; kin++)
      inside(build(inputOf(spec, dreamspellOf(kin)), { density: 'full' }), `kin ${kin}`);
  });

  it('keeps every text of a zh-CN picture inside its cell too', () => {
    inside(build(inputOf(spec, SPEC_DS), { strings: ZH, density: 'full' }), 'zh-CN');
  });

  it('puts the strip names at its two ends: when the birth day is 1 the first sign is not named twice', () => {
    for (const date of days('2012-12-21', 260)) {
      const p = mesoamericanPayloadOf(opts, date);
      if (p.thirteen_day_group.day !== 1) continue;
      const s = build(inputOf(p, null));
      expect(all(s).some((n) => n.key === 'meso.a.group.first.name')).toBe(false);
      expect(textOf(s, 'meso.a.group.birth.name')).toBe(inputOf(p).tzolkin.sign);
      return;
    }
    throw new Error('no day 1 in 260 days');
  });
});

// ---- the words ----------------------------------------------------------------------------------------------------------------------------------

describe('the strings', () => {
  const flat = (v: unknown): string[] =>
    typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];

  it('have the same keys in English and Simplified Chinese, so no word is missing in one', () => {
    expect(Object.keys(ZH).sort()).toEqual(Object.keys(EN).sort());
    expect(mesoamericanBirthWords('en')).toBe(EN);
    expect(mesoamericanBirthWords('zh-CN')).toBe(ZH);
    for (const k of ['positionOf', 'groupOf', 'kin', 'tone', 'lordName', 'alignment'] as const)
      expect(ZH[k].match(/\{(n|id)\}/g), k).toEqual(EN[k].match(/\{(n|id)\}/g));
  });

  it('say position n of 260 for the traditional count and never "kin" there, and keep the owner’s label as written', () => {
    expect(EN.positionOf).toBe('position {n} of 260');
    expect(EN.dreamLabel).toBe(LABEL);
    expect(EN.day).toBe('day');
    for (const k of [
      'positionOf',
      'longCount',
      'day',
      'tzolkin',
      'haab',
      'calendarRound',
      'group',
      'groupOf',
      'lord',
      'yearBearer',
      'aztec',
      'traditional',
    ] as const)
      expect(EN[k].toLowerCase(), k).not.toContain('kin');
    expect(EN.kin).toBe('kin {n}');
  });

  it('hold no 会 in Simplified Chinese', () => {
    for (const s of flat(ZH)) for (const c of HUI) expect(s.includes(c), s).toBe(false);
  });

  it('say nothing of what a day, a lord, a position or a count means (the P2 word scan of the guides, every string)', () => {
    for (const [l, W] of [
      ['en', EN],
      ['zh-CN', ZH],
    ] as const)
      for (const s of flat(W)) expect(p2Findings(s, l), `${l}: ${s}`).toEqual([]);
  });

  it('draw every English character inside the outlined set, names of the pack included (so an English file can be outlined now)', () => {
    expect(flat(EN).flatMap((s) => outlineMissing(s, 'sc'))).toEqual([]);
    const names = new Set<string>();
    for (const date of days365()) {
      const p = mesoamericanPayloadOf(opts, date);
      const i = inputOf(p);
      for (const n of [
        i.tzolkin.sign,
        i.haab.month,
        i.group.firstSign,
        i.yearBearer.sign,
        i.aztec.sign,
        i.aztec.alignment,
      ])
        names.add(n);
    }
    expect(names.size).toBeGreaterThan(30);
    for (const n of names) expect(outlineMissing(n, 'sc'), n).toEqual([]);
    for (const n of [...Object.values(DREAM_NAMES.seal), ...Object.values(DREAM_NAMES.tone)])
      expect(outlineMissing(n, 'sc'), n).toEqual([]);
  });

  // The outlined set holds every character of the strings (`chart:outlines` scans `mesoamerican-default` and `feng-shui-default` since
  // MM.D core phase 2), so a zh-CN, a zh-TW and an English file can be outlined.
  it('draw every Simplified and Traditional Chinese character inside the outlined set, so a zh-CN and a zh-TW file can be outlined', () => {
    expect(flat(ZH).flatMap((s) => outlineMissing(s, 'sc'))).toEqual([]);
    expect(flat(MESOAMERICAN_BIRTH_STRINGS_ZH_TW).flatMap((s) => outlineMissing(s, 'tc'))).toEqual(
      [],
    );
    expect(flat(MESOAMERICAN_HEADER_ZH_CN).flatMap((s) => outlineMissing(s, 'sc'))).toEqual([]);
    expect(flat(MESOAMERICAN_HEADER_ZH_TW).flatMap((s) => outlineMissing(s, 'tc'))).toEqual([]);
  });

  it('are the same table in Traditional Chinese by the converter of export-strings.ts, and name the Dreamspell label in the header', () => {
    expect(mesoamericanBirthWords('zh-TW')).toBe(MESOAMERICAN_BIRTH_STRINGS_ZH_TW);
    // The calendar names are written as the web catalog writes them (曆, and 克 in 阿茲特克), not as the converter does (歷, 剋).
    expect(MESOAMERICAN_BIRTH_STRINGS_ZH_TW).toMatchObject({
      tzolkin: '卓爾金曆',
      haab: '哈布曆',
      longCount: '長計曆',
      calendarRound: '曆輪',
      aztec: '阿茲特克日',
      traditional: '傳統曆法',
    });
    expect(MESOAMERICAN_HEADER_EN.dreamspell).toBe(LABEL);
    expect(mesoamericanHeaderWords('zh-CN').dreamspell).toBe(ZH.dreamLabel);
    expect(Object.keys(mesoamericanBirthWords('zh-TW')).sort()).toEqual(Object.keys(EN).sort());
  });

  it('keep the outline data out of the builder: it imports no outlines module and no node module', () => {
    for (const f of ['mesoamerican-birth.ts', 'mesoamerican-birth-strings.ts', 'maya-numerals.ts'])
      expect(readFileSync(join(import.meta.dirname, f), 'utf8')).not.toMatch(
        /from\s+'(\.\/outlines|node:)/,
      );
  });
});
const days365 = (): string[] =>
  Array.from({ length: 365 }, (_, k) =>
    new Date(Date.UTC(2012, 11, 21 + k)).toISOString().slice(0, 10),
  );

// ---- the phone trap and the description --------------------------------------------------------------------------------------------------------

describe('the redaction trap: no text, label or description holds a run of digits with separators', () => {
  it('passes through the redactor unchanged: every text node, label and tooltip, the title and the description, both dates, three densities, two languages', () => {
    const runs = /\d(?:[ .\-()]{0,2}\d){7,}/;
    for (const p of [spec, second])
      for (const ds of [dreamspellOf(207), dreamspellOf(129), LEAP_DAY, null])
        for (const density of DENSITIES)
          for (const [strings, language] of [
            [EN, 'en'],
            [ZH, 'zh-CN'],
          ] as const) {
            const s = build(inputOf(p, ds, language), { density, strings, label: 'Person 5D6E7A' });
            const where = `${density} ${language}`;
            const lines = [
              s.title,
              s.desc,
              ...all(s).flatMap((n) => [n.label, n.title, n.type === 'text' ? n.text : undefined]),
            ];
            for (const line of lines)
              if (line !== undefined) {
                expect(stripPhones(line), `${where}: ${line}`).toBe(line);
                expect(runs.test(line), `${where}: ${line}`).toBe(false);
              }
          }
  });

  it('describes the picture by names and numbers: the Long Count as named parts, the position, the correlation and the label, never the dotted string', () => {
    const s = build(inputOf(spec, SPEC_DS));
    expect(s.desc).toContain('Long Count baktun 13, katun 0, tun 0, winal 0, day 0');
    expect(s.desc).toContain("Tzolk'in 4 Ajaw, position 160 of 260");
    expect(s.desc).toContain('Lord of the Night G9');
    expect(s.desc).toContain('Centre: kin 207, tone 12, Blue Hand');
    expect(s.desc).toContain('Correlation 584283');
    expect(s.desc).not.toMatch(/\d\.\d/);
  });

  it('puts the redacted label in the title, after the name and before the Dreamspell label', () => {
    const s = build(inputOf(spec, SPEC_DS), { label: 'Person 5D6E7A' });
    expect(s.title).toBe(`Mesoamerican birth day: Person 5D6E7A. ${LABEL}`);
  });
});

// ---- determinism, validity and the files ----------------------------------------------------------------------------------------------------

describe('the builder is deterministic and the files are closed SVG', () => {
  it('builds the same scene twice, byte for byte, in every theme, density and state', () => {
    for (const ds of [SPEC_DS, LEAP_DAY, null])
      for (const density of DENSITIES) {
        const a = build(inputOf(spec, ds), { density });
        const b = build(inputOf(spec, ds), { density });
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        expect(a.id).toBe(b.id);
        for (const theme of THEMES) {
          const svg = sceneToSvg(a, { mode: 'file', theme });
          expect(sceneToSvg(b, { mode: 'file', theme })).toBe(svg);
          expectClosedSvg(svg, `0 0 ${a.width} ${a.height}`, `${theme} ${density}`);
        }
      }
  });

  it('passes the scene validator of the serializer: every path in the grammar, every number finite and rounded, text a plain string', () => {
    for (const ds of [SPEC_DS, null])
      for (const density of DENSITIES)
        expect(() =>
          sceneToSvg(build(inputOf(second, ds), { density }), { mode: 'file', theme: 'light' }),
        ).not.toThrow();
    // `makeScene` itself refuses a duplicate key: a scene is never made twice over.
    expect(() =>
      makeScene({
        width: 10,
        height: 10,
        title: 't',
        desc: 'd',
        density: 'labelled',
        layers: [
          {
            name: 'grid',
            nodes: [
              { type: 'rect', key: 'a', x: 0, y: 0, w: 1, h: 1, tone: 'ink' },
              { type: 'rect', key: 'a', x: 0, y: 0, w: 1, h: 1, tone: 'ink' },
            ],
          },
        ],
      }),
    ).toThrow();
  });

  it('uses neutral tones only: ink, muted, faint, line, line.strong, paper, face (no hue, no new tone, no new layer, no new node type)', () => {
    const NEUTRAL = new Set(['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face']);
    for (const density of DENSITIES) {
      const s = build(inputOf(spec, SPEC_DS), { density });
      expect(s.layers.map((l) => l.name)).toEqual(['background', 'grid', 'cycles']);
      for (const n of all(s)) {
        expect(['g', 'path', 'line', 'circle', 'rect', 'text']).toContain(n.type);
        if (n.type !== 'g') expect(NEUTRAL.has(n.tone), `${n.key} ${n.tone}`).toBe(true);
        if ('fill' in n && n.fill) expect(NEUTRAL.has(n.fill), `${n.key} fill`).toBe(true);
        if (n.type === 'text') expect(n.halo).toBeUndefined();
      }
    }
  });

  it('draws a mark by a stroke, a word or an inverted cell, never by hue: the birth cells carry the same neutral tones as the others', () => {
    const s = build(inputOf(spec, SPEC_DS));
    const birth = node(s, 'meso.a.group.d4');
    const other = node(s, 'meso.a.group.d5');
    expect(birth.type === 'rect' && birth.fill).toBe('ink');
    expect(other.type === 'rect' && other.fill).toBe('face');
    expect(textOf(s, 'meso.a.group.birth.name')).toBe('Ajaw');
  });
});

// ---- the golden files ------------------------------------------------------------------------------------------------------------------------------

describe('golden files', () => {
  const spec1 = () => inputOf(spec, SPEC_DS);
  const cases: [
    name: string,
    made: string,
    theme: 'light' | 'dark' | 'print',
    make: () => Scene,
  ][] = [
    ...THEMES.map(
      (theme) =>
        [
          'mesoamerican-birth',
          `13.0.0.0.0 = 4 Ajaw, position 160, published (SPEC 12.9); the Dreamspell cells are ${COMPUTED}`,
          theme,
          () => build(spec1()),
        ] as [string, string, 'light' | 'dark' | 'print', () => Scene],
    ),
    [
      'mesoamerican-birth-glyphs',
      `the same date, numerals and numbers only; ${COMPUTED}`,
      'light',
      () => build(spec1(), { density: 'glyphs' }),
    ],
    [
      'mesoamerican-birth-full',
      `the same date with the correlation and the day count; ${COMPUTED}`,
      'light',
      () => build(spec1(), { density: 'full' }),
    ],
    [
      'mesoamerican-birth-second-date',
      `1992-10-24, 12.18.19.9.17, 12 Kaban, position 77; ${COMPUTED}`,
      'light',
      () => build(inputOf(second, SECOND_DS)),
    ],
    [
      'mesoamerican-birth-no-dreamspell',
      'a payload with no Dreamspell block: the typed state of panel B',
      'light',
      () => build(inputOf(spec, null)),
    ],
    [
      'mesoamerican-birth-leap-day',
      `2000-02-29 has no Dreamspell kin: the typed state of panel B over its own panel A; ${COMPUTED}`,
      'light',
      () => build(inputOf(mesoamericanPayloadOf(opts, '2000-02-29'), LEAP_DAY)),
    ],
  ];
  for (const [name, made, theme, make] of cases)
    it(`${name} in the ${theme} theme (${made}) is the golden file, byte for byte, twice`, async () => {
      const svg = sceneToSvg(make(), { mode: 'file', theme });
      await expect(svg).toMatchFileSnapshot(join(GOLDEN, `${name}.${theme}.svg`));
      expect(sceneToSvg(make(), { mode: 'file', theme })).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, name);
    });

  it(`mesoamerican-birth-en outlined in the light theme, at the density full (${COMPUTED}) is the golden file, byte for byte, twice (the Chinese files follow)`, async () => {
    const out = (s: Scene) =>
      sceneToSvg(s, {
        mode: 'file',
        theme: 'light',
        textMode: 'outlines',
        outliner: createOutliner('sc'),
      });
    const make = () => build(spec1(), { density: 'full' });
    const svg = out(make());
    await expect(svg).toMatchFileSnapshot(join(GOLDEN, 'mesoamerican-birth-en.light.outlined.svg'));
    expect(out(make())).toBe(svg);
    const s = make();
    expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, 'outlined', true);
  });

  // The Chinese files, made from the REAL payload (labels and Dreamspell block as the provider gives them): the Simplified set draws zh-CN,
  // the Traditional one zh-TW. The Dreamspell seal and tone names stay English in every language (the pack holds `en` only, status 6.15).
  for (const [language, variant] of [
    ['zh-CN', 'sc'],
    ['zh-TW', 'tc'],
  ] as const)
    it(`mesoamerican-birth-${language} outlined in the light theme, at the density full (the real payload of 13.0.0.0.0; the Dreamspell cells are ${COMPUTED}) is the golden file, byte for byte, twice`, async () => {
      const out = (s: Scene) =>
        sceneToSvg(s, {
          mode: 'file',
          theme: 'light',
          textMode: 'outlines',
          outliner: createOutliner(variant),
        });
      const make = () =>
        build(realInputOf(spec, language), {
          density: 'full',
          strings: mesoamericanBirthWords(language),
        });
      const svg = out(make());
      await expect(svg).toMatchFileSnapshot(
        join(GOLDEN, `mesoamerican-birth-${language}.light.outlined.svg`),
      );
      expect(out(make())).toBe(svg);
      const s = make();
      expectClosedSvg(svg, `0 0 ${s.width} ${s.height}`, 'outlined', true);
      expect(svg).not.toContain('<text');
    });
});
