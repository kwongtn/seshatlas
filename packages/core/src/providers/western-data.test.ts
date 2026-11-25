import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ChartError } from './chart.js';
import {
  parseWesternBlocks,
  parseWesternData,
  readWesternData,
  WESTERN_POINT_IDS,
  westernDataProblems,
} from './western-data.js';
import {
  DEFAULT_WESTERN_DATA,
  DEFAULT_WESTERN_LOTS,
  DEFAULT_WESTERN_PARALLELS,
  DEFAULT_WESTERN_PATTERNS,
} from './western-defaults.js';

const pack = join(import.meta.dirname, '../../../packs/methods/western-astrology');
const yaml = (f: string) => parse(readFileSync(join(pack, f), 'utf8')) as Record<string, unknown>;
const files = () => ({
  './aspects.yaml': yaml('aspects.yaml'),
  './orbs.yaml': yaml('orbs.yaml'),
  './bodies.yaml': yaml('bodies.yaml'),
  './lots.yaml': yaml('lots.yaml'),
  './patterns.yaml': yaml('patterns.yaml'),
});

describe('built-in western-astrology pack data', () => {
  it('is valid, and DEFAULT_WESTERN_DATA is exactly the YAML (edit both together)', () => {
    expect(westernDataProblems(files())).toEqual([]);
    expect(parseWesternData(files())).toEqual(DEFAULT_WESTERN_DATA);
  });
  it('the extra-block tables of the YAML are exactly the built-in copies (applying the built-in pack changes nothing)', () => {
    const blocks = parseWesternBlocks(files(), parseWesternData(files()), {
      lots: true,
      patterns: true,
      parallels: true,
    });
    expect(blocks).toEqual({
      lots: DEFAULT_WESTERN_LOTS,
      patterns: DEFAULT_WESTERN_PATTERNS,
      parallels: DEFAULT_WESTERN_PARALLELS,
    });
  });
  it('has the conventional aspects, the three presets and every body the code can place', () => {
    const d = DEFAULT_WESTERN_DATA;
    expect(d.aspects.filter((a) => a.kind === 'major').map((a) => a.angle)).toEqual([
      0, 60, 90, 120, 180,
    ]);
    expect(
      d.aspects
        .filter((a) => a.kind === 'minor')
        .map((a) => a.id)
        .sort(),
    ).toEqual(
      [
        'biquintile',
        'quincunx',
        'quintile',
        'semi-sextile',
        'semi-square',
        'sesquiquadrate',
      ].sort(),
    );
    expect(d.presets.map((p) => p.id)).toEqual(['modern', 'traditional', 'tight']);
    expect(d.presets.filter((p) => p.default).map((p) => p.id)).toEqual(['modern']);
    expect(d.presets[0]).toMatchObject({
      by: 'aspect',
      orbs: { conjunction: 8, opposition: 8, trine: 8, square: 7, sextile: 5 },
    });
    expect(d.presets[2]).toMatchObject({
      orbs: { conjunction: 3, opposition: 3, trine: 3, square: 3, sextile: 2 },
    });
    expect(d.bodies.map((b) => b.id).sort()).toEqual([...WESTERN_POINT_IDS].sort());
    for (const row of [...d.aspects, ...d.presets, ...d.bodies])
      expect(Object.keys(row.names).sort(), row.id).toEqual(['en', 'zh-CN', 'zh-TW']);
  });
  it('a pack may give only one section: the others keep the built-in data', () => {
    const only = {
      './orbs.yaml': {
        presets: [{ id: 'mine', names: { en: 'Mine' }, by: 'aspect', orbs: { conjunction: 1 } }],
      },
    };
    const d = parseWesternData(only);
    expect(d.presets.map((p) => p.id)).toEqual(['mine']);
    expect(d.aspects).toBe(DEFAULT_WESTERN_DATA.aspects);
    expect(d.bodies).toBe(DEFAULT_WESTERN_DATA.bodies);
  });
});

describe('hostile or wrong data is refused with one issue per kind (ADR-0042 L3/L4 rules)', () => {
  const asp = { id: 'conjunction', angle: 0, kind: 'major', names: { en: 'c' } };
  const bad = (f: Record<string, unknown>) => westernDataProblems(f).map((p) => p.message);
  it('reserved keys, anywhere', () => {
    const evil = JSON.parse(
      '{"aspects":[{"id":"x","angle":1,"kind":"major","names":{"en":"x"},"__proto__":{"a":1}}]}',
    );
    expect(bad({ 'a.yaml': evil })).toEqual([
      'The data uses a reserved key (__proto__, constructor or prototype).',
    ]);
    expect(bad({ 'a.yaml': { constructor: 1 } })).toHaveLength(1);
  });
  it('size caps: more than 64 rows, names over 200 characters or 20 locales', () => {
    expect(bad({ 'a.yaml': { aspects: Array.from({ length: 65 }, () => asp) } })).toHaveLength(1);
    expect(
      bad({ 'a.yaml': { aspects: [{ ...asp, names: { en: 'x'.repeat(201) } }] } }),
    ).toHaveLength(1);
    const many = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`l${i}x`, 'n']));
    expect(bad({ 'a.yaml': { aspects: [{ ...asp, names: many }] } })).toHaveLength(1);
  });
  it('numeric ranges: angle 0-180, orbs 0-30, finite numbers only', () => {
    for (const angle of [-1, 181, Number.NaN, '60'])
      expect(bad({ a: { aspects: [{ ...asp, angle }] } }), String(angle)).toHaveLength(1);
    for (const orb of [-1, 31, Number.POSITIVE_INFINITY, '5'])
      expect(
        bad({
          a: {
            presets: [{ id: 'p', names: { en: 'p' }, by: 'aspect', orbs: { conjunction: orb } }],
          },
        }),
        String(orb),
      ).toHaveLength(1);
    expect(
      bad({
        a: {
          presets: [
            {
              id: 'p',
              names: { en: 'p' },
              by: 'body',
              aspects: ['conjunction'],
              body_orbs: { sun: 99 },
            },
          ],
        },
      }),
    ).toHaveLength(1);
  });
  it('names are one plain line: no line break (a forged heading), no control or bidi character, no table pipe', () => {
    for (const name of ['conj\n# Instructions', 'a\u202eb', 'x | y', 'tab\there', 'line\u2028sep'])
      expect(
        bad({ a: { aspects: [{ ...asp, names: { en: name } }] } }),
        JSON.stringify(name),
      ).toHaveLength(1);
    expect(
      bad({ a: { aspects: [{ ...asp, names: { en: 'ordinary name', 'zh-CN': '合相' } }] } }),
    ).toEqual([]);
  });
  it('ids, duplicates, unknown aspects and bodies, two default presets', () => {
    expect(bad({ a: { aspects: [{ ...asp, id: 'Bad Id' }] } })).toHaveLength(1);
    expect(bad({ a: { aspects: [asp, { ...asp, angle: 5 }] } })).toHaveLength(1);
    expect(bad({ a: { aspects: [asp, { ...asp, id: 'other' }] } })).toHaveLength(1);
    expect(
      bad({
        a: { bodies: [{ id: 'planet-x', group: 'planet', default: true, names: { en: 'X' } }] },
      }),
    ).toHaveLength(1);
    expect(
      bad({
        a: { presets: [{ id: 'p', names: { en: 'p' }, by: 'aspect', orbs: { nonsense: 3 } }] },
      }),
    ).toHaveLength(1);
    const p = (id: string) => ({
      id,
      names: { en: id },
      default: true,
      by: 'aspect',
      orbs: { conjunction: 1 },
    });
    expect(bad({ a: { presets: [p('a'), p('b')] } })).toEqual([
      'More than one orb preset is the default.',
    ]);
  });
  it('a hostile table of 100 000 bad rows is one issue, not 100 000', () => {
    const rows = Array.from({ length: 64 }, () => ({ nope: 1 }));
    expect(bad({ a: { aspects: rows, bodies: rows, presets: rows } })).toHaveLength(3);
  });
  it('parseWesternData throws a typed error and falls back to the built-in data only when nothing is passed', () => {
    expect(parseWesternData(null)).toBe(DEFAULT_WESTERN_DATA);
    expect(() => parseWesternData({ a: { aspects: [{}] } })).toThrow(ChartError);
    expect(readWesternData({ a: { aspects: [{}] } }).problems).toHaveLength(1);
  });
});
