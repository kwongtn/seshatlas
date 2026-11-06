// The ring's maths is tested in core (packages/core/src/chartviz/bazi-sky.test.ts); this checks that the screen's import
// path still reaches it.
import { describe, expect, it } from 'vitest';
import { baziSkyRows, SKY_R, skyAngle, skyOf } from './bazi-sky.js';

describe('bazi-sky re-export', () => {
  it('reaches the core geometry through the web path', () => {
    expect(skyAngle(90)).toBe(90);
    expect(SKY_R.label).toBeLessThan(SKY_R.branch);
    expect(skyOf(null)).toEqual({ ok: false, reason: 'western' });
    expect(baziSkyRows(undefined)).toBeNull();
  });
});
