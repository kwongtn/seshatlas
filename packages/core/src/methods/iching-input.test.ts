import { describe, expect, it } from 'vitest';
import { describeCast } from './iching.js';
import {
  castFromHexagram,
  castFromTrigrams,
  castFromTyped,
  castFromValues,
} from './iching-input.js';
import { ichingData } from './test-data.js';

const data = ichingData();
const lines = (r: ReturnType<typeof castFromValues>) => (r.ok ? r.lines : r.field);
/** Primary, nuclear and relating hexagram numbers of typed lines, from the table fixture. */
const trio = (r: ReturnType<typeof castFromValues>) => {
  const f = r.ok ? describeCast(r.lines, data) : null;
  return f && [f.primary.number, f.nuclear.number, f.relating.number];
};

describe('castFromValues', () => {
  it('reads six values as a run of digits, with spaces or commas, full-width or in Chinese numerals', () => {
    const want = [7, 8, 9, 8, 6, 7];
    for (const text of ['789867', '7 8 9 8 6 7', '7,8，9、8;6 7', '７８９８６７', ' 七八九八六七 '])
      expect(lines(castFromValues(text))).toEqual(want);
  });

  it('refuses anything but six values from 6 to 9, and names the field', () => {
    for (const text of [
      '',
      '78986',
      '7898677',
      '789850',
      '78986x',
      '0x7898',
      '7.8986',
      '1 2 3 4 5 6',
    ])
      expect(castFromValues(text)).toEqual({ ok: false, field: 'values' });
  });
});

describe('castFromTrigrams: the Early Heaven numbers 乾一 兑二 离三 震四 巽五 坎六 艮七 坤八', () => {
  it('reads 1 to 8 as 乾 兑 离 震 巽 坎 艮 坤 (upper, lower, no moving line)', () => {
    // Pure hexagrams in King Wen order: 1 乾, 58 兑, 30 离, 51 震, 57 巽, 29 坎, 52 艮, 2 坤.
    const pure = [1, 58, 30, 51, 57, 29, 52, 2];
    for (let n = 1; n <= 8; n++) {
      const r = castFromTrigrams(String(n), String(n), '');
      expect(trio(r)?.[0]).toBe(pure[n - 1]);
      expect(r.ok && describeCast(r.lines, data)?.changing).toEqual([]);
    }
  });

  it('a number, a name (simplified or traditional), a pinyin key and a symbol mean the same trigram', () => {
    const want = lines(castFromTrigrams('2', '8', '3'));
    for (const [u, l] of [
      ['兑', '坤'],
      ['兌', '坤'],
      ['二', '八'],
      ['dui', 'Kun'],
      ['☱', '☷'],
      ['２', '８'],
    ])
      expect(lines(castFromTrigrams(u as string, l as string, '三'))).toEqual(want);
    expect(castFromTrigrams('离', '', '')).toEqual({ ok: false, field: 'lower' });
    expect(lines(castFromTrigrams('離', '巽', '2'))).toEqual(
      lines(castFromTrigrams('3', '5', '2')),
    );
  });

  it('writes a Meihua cast down: upper 离(3), lower 巽(5), moving line 2 is 鼎 (50) with 互卦 夬 (43) and 之卦 旅 (56)', () => {
    const r = castFromTrigrams('3', '5', '2');
    expect(lines(r)).toEqual([8, 9, 7, 7, 8, 7]);
    expect(trio(r)).toEqual([50, 43, 56]);
  });

  it('puts the moving line on a yin line as 6 and on a yang line as 9, counted from the bottom', () => {
    expect(lines(castFromTrigrams('2', '1', '1'))).toEqual([9, 7, 7, 7, 7, 8]);
    expect(lines(castFromTrigrams('8', '8', '6'))).toEqual([8, 8, 8, 8, 8, 6]);
    expect(lines(castFromTrigrams('1', '1', '1'))).toEqual([9, 7, 7, 7, 7, 7]);
  });

  it('reports the field it could not read; the number is never reduced with a remainder', () => {
    expect(castFromTrigrams('9', '1', '2')).toEqual({ ok: false, field: 'upper' });
    expect(castFromTrigrams('0', '1', '2')).toEqual({ ok: false, field: 'upper' });
    expect(castFromTrigrams('1', '乾坤', '2')).toEqual({ ok: false, field: 'lower' });
    for (const moving of ['7', '0', '2 3', 'x', '1.5'])
      expect(castFromTrigrams('1', '1', moving)).toEqual({ ok: false, field: 'moving' });
  });
});

describe('castFromHexagram', () => {
  it('reads a King Wen number and its changing lines', () => {
    expect(lines(castFromHexagram('1', ''))).toEqual([7, 7, 7, 7, 7, 7]);
    expect(lines(castFromHexagram('2', '1 6'))).toEqual([6, 8, 8, 8, 8, 6]);
    expect(lines(castFromHexagram('１１', '２５'))).toEqual([7, 9, 7, 8, 6, 8]);
  });

  it('11 (泰) with changing lines 2 and 5 changes to 63 (既济)', () => {
    const r = castFromHexagram('11', '2,5');
    const f = r.ok ? describeCast(r.lines, data) : null;
    expect([f?.primary.number, f?.changing, f?.relating.number]).toEqual([11, [2, 5], 63]);
  });

  it('refuses a number outside 1 to 64, a line outside 1 to 6 and a line named twice', () => {
    for (const n of ['', '0', '65', '1.5', 'x', '0x10'])
      expect(castFromHexagram(n, '')).toEqual({ ok: false, field: 'hexagram' });
    for (const c of ['7', '0', '2 2', 'x'])
      expect(castFromHexagram('1', c)).toEqual({ ok: false, field: 'changing' });
  });
});

describe('castFromTyped: one field, the shape told by its structure', () => {
  const shape = (text: string) => {
    const r = castFromTyped(text);
    return r && (r.ok ? [r.kind, r.lines.join('')] : [r.kind, r.field]);
  };

  it('reads nothing when nothing is typed', () => {
    expect(castFromTyped('')).toBeNull();
    expect(castFromTyped(' ,, ')).toBeNull();
  });

  it('six digits in any grouping are six values', () => {
    for (const text of [
      '789867',
      '7 8 9 8 6 7',
      '78,98,67',
      '789 867',
      '７８９８６７',
      '七八九八六七',
    ])
      expect(shape(text)).toEqual(['values', '789867']);
  });

  it('three words are the upper trigram, the lower trigram and the moving line', () => {
    // 鼎: upper 离 3, lower 巽 5, moving line 2 (Meihua), as numbers, names or a mix
    for (const text of ['3 5 2', '3,5,2', '3, 5, 2', '离 巽 2', 'li xun 2', '☲ 5 二'])
      expect(shape(text)).toEqual(['trigrams', '897787']);
  });

  it('a number first is a hexagram and its changing lines, separated or not', () => {
    for (const text of ['11 25', '11 2 5', '11,2,5', '11, 25']) {
      const r = castFromTyped(text);
      expect(r).toMatchObject({ ok: true, kind: 'hexagram', parts: [11, 2, 5] });
    }
    expect(castFromTyped('11')).toMatchObject({ ok: true, kind: 'hexagram', parts: [11] });
    expect(shape('11')).toEqual(['hexagram', '777888']);
  });

  it('says what it read, to be checked', () => {
    expect(castFromTyped('离 巽 2')).toMatchObject({ kind: 'trigrams', parts: [3, 5, 2] });
    expect(castFromTyped('789867')).toMatchObject({ kind: 'values', parts: [7, 8, 9, 8, 6, 7] });
  });

  it('the shape is told by the structure, not by what reads', () => {
    // six digits grouped unevenly and not 6 to 9: a hexagram with changing lines 3 4 5 6
    expect(castFromTyped('12 3456')).toMatchObject({
      ok: true,
      kind: 'hexagram',
      parts: [12, 3, 4, 5, 6],
    });
    // a first word of two digits cannot be a trigram
    expect(castFromTyped('11 2 5')).toMatchObject({ ok: true, kind: 'hexagram' });
    // three single digits are a trigram pair and a moving line, even when that cannot be read
    expect(castFromTyped('3 5 2')).toMatchObject({ ok: true, kind: 'trigrams' });
    expect(shape('9 5 2')).toEqual(['trigrams', 'upper']);
    // six digits bare or one by one are six values, even when they are not 6 to 9
    expect(shape('123456')).toEqual(['values', 'values']);
    expect(shape('1 2 3 4 5 6')).toEqual(['values', 'values']);
  });

  it('names the shape it looked like and the field that cannot be read', () => {
    expect(shape('789850')).toEqual(['values', 'values']);
    expect(shape('3 5 7')).toEqual(['trigrams', 'moving']);
    expect(shape('3 5 0')).toEqual(['trigrams', 'moving']);
    expect(shape('65')).toEqual(['hexagram', 'hexagram']);
    expect(shape('7898')).toEqual(['hexagram', 'hexagram']);
    expect(shape('11 7')).toEqual(['hexagram', 'changing']);
    expect(shape('11 22')).toEqual(['hexagram', 'changing']);
    expect(shape('hello')).toEqual([null, 'shape']);
    expect(shape('1 2 3 4 5 6 7')).toEqual(['hexagram', 'changing']);
    expect(shape('16 5678')).toEqual(['hexagram', 'changing']);
  });

  it('never reduces a number: 9 is not a trigram, 0x5 is not 5', () => {
    expect(castFromTyped('9 1 1')?.ok).toBe(false);
    expect(castFromTyped('0x5 1 1')?.ok).toBe(false);
  });
});
