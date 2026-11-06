// Hostile-input rules for chart-data packs (ADR-0042 L3/L4 applied to ADR-0052): reserved keys, size caps, ranges,
// duplicates, bad references; unknown star names are only warned about.
import { describe, expect, it } from 'vitest';
import { parseBaziData } from './chart-data-bazi.js';
import { parseZiweiData } from './chart-data-ziwei.js';

const row = [...'平庙旺旺得旺庙庙旺旺得旺'];
const z = (name: string, doc: unknown) => ({ [`./${name}.yaml`]: doc });
const sets = (stars: unknown[]) => z('auxiliary-stars', { sets: { s: { stars } } });
const ok = { star: '左辅', start: '辰', step: 'lunar_month' };

describe('parseZiweiData', () => {
  it('reads a minimal pack and keeps what is absent absent', () => {
    const r = parseZiweiData(sets([ok]));
    expect(r.problems).toEqual([]);
    expect(r.data?.auxiliary.s?.rules[0]).toMatchObject({
      star: '左辅',
      start: { kind: 'branch', palace: 2 },
      step: 'lunar_month',
      direction: 1,
      shift: 0,
    });
    expect(r.data?.brightness).toEqual({});
    expect(r.data?.schools).toEqual([]);
  });

  it.each([
    [
      'a reserved key',
      z('auxiliary-stars', JSON.parse('{"sets":{"s":{"stars":[],"__proto__":{"x":1}}}}')),
      'reserved key',
    ],
    [
      'a brightness row of 11 labels',
      z('brightness', { tables: { t: { stars: { 紫微: row.slice(1) } } } }),
      'brightness row',
    ],
    [
      'a label that is not 庙旺得利平不陷',
      z('brightness', { tables: { t: { stars: { 紫微: [...row.slice(1), '神'] } } } }),
      'brightness row',
    ],
    [
      'a star name with a bidi override',
      z('brightness', { tables: { t: { stars: { '紫‮微': row } } } }),
      'brightness row',
    ],
    [
      'a star name that would split a table cell',
      z('brightness', { tables: { t: { stars: { '紫|微': row } } } }),
      'brightness row',
    ],
    [
      'a star name of 21 characters',
      z('brightness', { tables: { t: { stars: { [`${'星'.repeat(21)}`]: row } } } }),
      'brightness row',
    ],
    [
      'a table id with capitals',
      z('brightness', { tables: { Bad: { stars: {} } } }),
      'not a valid id',
    ],
    [
      '61 tables',
      z('brightness', {
        tables: Object.fromEntries(Array.from({ length: 61 }, (_, i) => [`t${i}`, { stars: {} }])),
      }),
      'more than 60',
    ],
    [
      'a name that is a list',
      z('brightness', { tables: { t: { name: ['x'], stars: {} } } }),
      '`name`',
    ],
    ['a rule that is not a mapping', sets(['左辅']), 'must be a mapping'],
    ['a rule key the format lacks', sets([{ ...ok, speed: 2 }]), 'key the format does not know'],
    ['a start that is not a branch', sets([{ ...ok, start: '龙' }]), '`start`'],
    [
      'a table of the wrong length',
      sets([{ star: '天魁', start: { from: 'year_stem', table: ['丑', '子'] } }]),
      '`start`',
    ],
    [
      'a table from an unknown source',
      sets([{ star: '天魁', start: { from: 'moon_phase', table: Array(12).fill('子') } }]),
      '`start`',
    ],
    ['an unknown step source', sets([{ ...ok, step: 'moon_phase' }]), '`step`'],
    [
      'a direction other than forward or backward',
      sets([{ ...ok, direction: 'left' }]),
      '`direction`',
    ],
    ['a shift of 12', sets([{ ...ok, shift: 12 }]), '`shift`'],
    ['a fractional shift', sets([{ ...ok, shift: 0.5 }]), '`shift`'],
    ['two rules for one star', sets([ok, ok]), 'two rules'],
    [
      'a circle of rules',
      sets([
        { star: 'A星', start: { star: 'B星' } },
        { star: 'B星', start: { star: 'A星' } },
      ]),
      'circle',
    ],
    ['a rule that starts from itself', sets([{ star: 'A星', start: { star: 'A星' } }]), '`start`'],
    ['a star type the format lacks', sets([{ ...ok, type: 'sparkly' }]), '`type`'],
    [
      'a 四化 row with a repeated star',
      z('transformations', { tables: { t: { stems: { 甲: ['廉贞', '廉贞', '武曲', '太阳'] } } } }),
      '四化 row',
    ],
    [
      'a 四化 row for a stem that does not exist',
      z('transformations', { tables: { t: { stems: { 子: ['廉贞', '破军', '武曲', '太阳'] } } } }),
      '四化 row',
    ],
    [
      'a school naming a table the file lacks',
      {
        ...z('brightness', { tables: { t: { stars: {} } } }),
        ...z('schools', { schools: { s: { brightness: 'nope' } } }),
      },
      'does not define',
    ],
    [
      'a school naming a table of a file the pack lacks',
      z('schools', { schools: { s: { minor_stars: 'default' } } }),
      'no file',
    ],
    [
      'a default school that does not exist',
      z('schools', { default: 'nope', schools: { s: {} } }),
      '`default`',
    ],
    [
      'a convention with a wrong value',
      z('schools', { schools: { s: { conventions: { year_divide: 'sometimes' } } } }),
      'conventions.year_divide',
    ],
    [
      'a convention the format lacks',
      z('schools', { schools: { s: { conventions: { luck: 1 } } } }),
      'key the format does not know',
    ],
    ['no ziwei data file at all', z('readme', { a: 1 }), 'none of the ziwei data files'],
    ['a file that is a list', z('brightness', [1, 2]), 'must be a mapping'],
    [
      'two files with one name',
      { './a/brightness.yaml': { tables: {} }, './b/brightness.json': { tables: {} } },
      'Two data files',
    ],
  ])('refuses %s', (_label, files, message) => {
    const r = parseZiweiData(files as Record<string, unknown>);
    expect(r.data).toBeNull();
    expect(r.problems.map((p) => p.message).join('\n')).toContain(message);
  });

  it('refuses data of more than 200,000 values', () => {
    const big = { sets: { s: { stars: [ok], junk: Array.from({ length: 200_001 }, () => 1) } } };
    expect(parseZiweiData(z('auxiliary-stars', big)).problems[0]?.message).toContain('too large');
  });

  it('caps the number of issues it reports', () => {
    const bad = Array.from({ length: 500 }, (_, i) => ({ star: `星${i}`, start: 'x' }));
    expect(parseZiweiData(sets(bad)).problems.length).toBeLessThanOrEqual(40);
  });

  it('only warns about a star the built-in lists do not know', () => {
    const r = parseZiweiData(sets([ok, { star: '测试星', start: 'soul' }]));
    expect(r.data).not.toBeNull();
    expect(r.warnings.map((w) => w.message)).toEqual([expect.stringContaining('测试星')]);
  });

  it('gives the same hash whatever the key order, and a different one when a value changes', () => {
    const a = parseZiweiData(
      z('brightness', { tables: { t: { stars: { 紫微: row } } }, extra: 1 }),
    );
    const b = parseZiweiData(
      z('brightness', { extra: 1, tables: { t: { stars: { 紫微: [...row] } } } }),
    );
    const c = parseZiweiData(
      z('brightness', { tables: { t: { stars: { 紫微: [...row.slice(1), '陷'] } } }, extra: 1 }),
    );
    expect(a.data?.hash).toBe(b.data?.hash);
    expect(a.data?.hash).not.toBe(c.data?.hash);
  });
});

describe('parseBaziData', () => {
  const t = (file: string, key: string, body: unknown) =>
    z(file, { tables: { t: { [key]: body } } });
  it('reads a partial pack', () => {
    const r = parseBaziData(t('ten-gods', 'names', { 七杀: '偏官' }));
    expect(r.problems).toEqual([]);
    expect(r.data?.ten_gods.t?.names).toEqual({ 七杀: '偏官' });
  });
  it.each([
    ['a ten god name the library lacks', t('ten-gods', 'names', { 神: 'x' }), 'ten god names'],
    [
      'a ten god shown as a long text',
      t('ten-gods', 'names', { 七杀: 'x'.repeat(11) }),
      'ten god names',
    ],
    [
      'hidden stems for a branch that does not exist',
      t('hidden-stems', 'branches', { 龙: ['甲'] }),
      'branches',
    ],
    [
      'four hidden stems',
      t('hidden-stems', 'branches', { 子: ['甲', '乙', '丙', '丁'] }),
      'branches',
    ],
    ['a repeated hidden stem', t('hidden-stems', 'branches', { 子: ['甲', '甲'] }), 'branches'],
    [
      'a 纳音 for a 干支 that does not exist (甲丑)',
      t('nayin', 'ganzhi', { 甲丑: '海中金' }),
      '干支',
    ],
    [
      'twelve stages with 11 entries',
      t('twelve-stages', 'stems', { 甲: Array(11).fill('长生') }),
      'stems',
    ],
    [
      'a school naming a missing table',
      z('schools', { schools: { s: { nayin: 'nope' } } }),
      'no file',
    ],
    [
      'a convention with a wrong value',
      z('schools', { schools: { s: { conventions: { yun_method: 'fast' } } } }),
      'conventions.yun_method',
    ],
    [
      'a reserved key',
      JSON.parse('{"./nayin.yaml":{"tables":{"t":{"ganzhi":{},"constructor":1}}}}'),
      'reserved key',
    ],
  ])('refuses %s', (_label, files, message) => {
    const r = parseBaziData(files as Record<string, unknown>);
    expect(r.data).toBeNull();
    expect(r.problems.map((p) => p.message).join('\n')).toContain(message);
  });
});
