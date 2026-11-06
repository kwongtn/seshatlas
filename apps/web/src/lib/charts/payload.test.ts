import { describe, expect, it } from 'vitest';
import { neighbour, PALACE_CELL, palacesFromSoul, ziweiPayload, ziweiText } from './payload.js';
import { chartsFixture } from './test-fixtures.js';

describe('the palace grid', () => {
  it('puts the twelve palaces on the border of the 4x4 grid, once each', () => {
    const cells = PALACE_CELL.map(([r, c]) => `${r},${c}`);
    expect(new Set(cells).size).toBe(12);
    for (const [r, c] of PALACE_CELL) expect(r === 1 || r === 4 || c === 1 || c === 4).toBe(true);
  });

  it('moves over the border the way the palaces sit, skipping the centre and stopping at the edge', () => {
    // 寅 (0) is bottom left: up is 卯 (1), right is 丑 (11), left and down stay.
    expect(neighbour(0, -1, 0)).toBe(1);
    expect(neighbour(0, 0, 1)).toBe(11);
    expect(neighbour(0, 0, -1)).toBe(0);
    expect(neighbour(0, 1, 0)).toBe(0);
    // 辰 (2) is on the left edge, row 2: right crosses the centre to 酉 (7).
    expect(neighbour(2, 0, 1)).toBe(7);
    // 午 (4) is on the top edge, column 2: down crosses the centre to 子 (10) on the bottom edge.
    expect(neighbour(4, 1, 0)).toBe(11);
  });

  it('lists the palaces from the 命宫 and picks the star text of the payload language', async () => {
    const zh = ziweiPayload((await chartsFixture('zh-CN'))[0]?.payload);
    if (!zh) throw new Error('no ziwei payload');
    const rows = palacesFromSoul(zh);
    expect(rows).toHaveLength(12);
    expect(rows[0]?.name).toBe('命宫');
    const tx = ziweiText(zh);
    const majors = rows.flatMap((r) => r.majorStars);
    expect(tx.names(majors).includes('、')).toBe(true);
    expect(tx.periodMutagens(zh.horoscope.yearly)).toMatch(/化禄.*化权.*化科.*化忌/);
    const en = ziweiPayload((await chartsFixture('en'))[0]?.payload);
    expect(en && ziweiText(en).periodMutagens(en.horoscope.yearly)).toMatch(/\(A\).*\(D\)/);
  });

  it('rejects a payload that is not a chart', () => {
    expect(ziweiPayload({})).toBeNull();
    expect(ziweiPayload(null)).toBeNull();
  });
});
