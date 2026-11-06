// The ring's maths is tested in core (packages/core/src/chartviz/bazi-sky.test.ts); this checks that the screen's import
// path still reaches it, and that the screen's own layout helpers still fit it.
import { describe, expect, it } from 'vitest';
import { baziSkyRows, locate, MONTH_BRANCHES, SKY_BODIES, skyAngle, skyOf } from './bazi-sky.js';
import { layoutBodies, polar } from './wheel.js';

describe('bazi-sky re-export', () => {
  it('reaches the core geometry through the web path', () => {
    expect(skyAngle(90)).toBe(90);
    expect(locate(315)).toMatchObject({ branch: '寅', termName: '立春' });
    expect(MONTH_BRANCHES).toHaveLength(12);
    expect(SKY_BODIES).toHaveLength(7);
    expect(skyOf(null)).toEqual({ ok: false, reason: 'western' });
    expect(baziSkyRows(undefined)).toBeNull();
  });

  it('places 夏至 at the top through the screen wheel helpers, and spreads markers across 0°', () => {
    const top = polar(skyAngle(90), 100);
    expect([top.x, top.y]).toEqual([200, 100]);
    const [a, b] = layoutBodies([359, 1], 8);
    expect(Math.abs((((b as number) - (a as number) + 540) % 360) - 180)).toBeCloseTo(8);
  });
});
