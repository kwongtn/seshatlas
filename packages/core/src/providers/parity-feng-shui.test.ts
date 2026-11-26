// The provider's annual and monthly stars against the calendar library, as a second path (computed, not a published value; library
// numbers only). The file is named apart from the provider files: the guard of `feng-shui.test.ts` scans every `feng-shui*.ts` for the
// library's nine-star classes and their luck fields, and this test reads one number from them and nothing else.
import { Solar } from 'lunar-typescript';
import { beforeAll, describe, expect, it } from 'vitest';
import { fengShuiFacts } from './feng-shui.js';
import {
  type FengShuiPack,
  loadFengShuiPack,
  optionsOf,
  propertyInput,
} from './feng-shui-test-util.js';

const NUM: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};
const JIE = [
  '小寒',
  '立春',
  '惊蛰',
  '清明',
  '立夏',
  '芒种',
  '小暑',
  '立秋',
  '白露',
  '寒露',
  '立冬',
  '大雪',
];
const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const addDays = (y: number, m: number, d: number, k: number) => {
  const t = new Date(Date.UTC(y, m - 1, d + k));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};

let pack: FengShuiPack;
beforeAll(async () => {
  pack = await loadFengShuiPack();
});
const annualOf = (target: string) => {
  const p = fengShuiFacts(
    propertyInput({ facing_degrees: 165, period: 9 }),
    optionsOf(pack, { target }),
  );
  if (p.annual.status !== 'ok') throw new Error(target);
  return p.annual;
};
const lunarAt = (y: number, m: number, d: number) => Solar.fromYmdHms(y, m, d, 12, 0, 0).getLunar();

describe('the annual star of a typed year equals the library for 1900 to 2100 (computed, not a published value)', () => {
  it('gives the same centre star for every year', () => {
    for (let y = 1900; y <= 2100; y++)
      expect(annualOf(String(y)).centre_star, `${y}`).toBe(
        NUM[lunarAt(y, 7, 1).getYearNineStar(2).getNumber()],
      );
  });
});

describe('the year and the month of a typed date equal the library at day level, on and around every 節 (computed, not a published value)', () => {
  it('gives the same 立春 year, annual star and monthly star on the day before, the day and the day after each of the twelve 節 of every third year', () => {
    let n = 0;
    for (let y = 1901; y <= 2099; y += 3) {
      const table = lunarAt(y, 7, 1).getJieQiTable();
      for (const jie of JIE) {
        const s = table[jie];
        if (!s) throw new Error(`${y} ${jie}`);
        for (const k of [-1, 0, 1]) {
          const at = addDays(s.getYear(), s.getMonth(), s.getDay(), k);
          const lib = lunarAt(at.y, at.m, at.d);
          const a = annualOf(ymd(at.y, at.m, at.d));
          expect(a.centre_star, `${at.y}-${at.m}-${at.d} annual`).toBe(
            NUM[lib.getYearNineStar(2).getNumber()],
          );
          expect(a.month?.centre_star, `${at.y}-${at.m}-${at.d} month`).toBe(
            NUM[lib.getMonthNineStar(2).getNumber()],
          );
          n++;
        }
      }
    }
    expect(n).toBe(67 * 12 * 3);
  });
});
