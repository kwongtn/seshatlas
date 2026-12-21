import { describe, expect, it } from 'vitest';
import { describeCast } from './iching.js';
import { castFromHexagram, castFromTrigrams, castFromValues } from './iching-input.js';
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
