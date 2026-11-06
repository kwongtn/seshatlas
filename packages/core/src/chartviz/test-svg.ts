// The closed-vocabulary check for SVG files (tests only), shared by the golden tests of every chart family: no script,
// handler, link, image, style, data attribute, comment, metadata, `var()` or `light-dark()`; only the known elements;
// literal colours; numbers rounded to 2 decimals (ADR-0064, docs/ideas/m7-chart-svgs.md 8.3).
import { expect } from 'vitest';

const FORBIDDEN: [string, RegExp][] = [
  ['script', /<script/i],
  ['event handler', /\bon[a-z]+\s*=/i],
  ['href', /href/i],
  ['javascript:', /javascript:/i],
  ['foreignObject', /<foreignObject/i],
  ['image', /<image/i],
  ['@import', /@import/i],
  ['url()', /url\(/i],
  ['data-*', /\sdata-/i],
  ['var()', /var\(/i],
  ['light-dark()', /light-dark\(/i],
  ['style', /<style|\sstyle\s*=/i],
  ['comment', /<!--/],
  ['metadata', /<metadata/i],
  ['use/defs', /<use|<defs/i],
  ['entity', /<!ENTITY|<!DOCTYPE|<\?xml/i],
];
const ELEMENTS = new Set(['svg', 'title', 'desc', 'g', 'path', 'line', 'circle', 'rect', 'text']);

/**
 * Asserts that `svg` is inside the closed vocabulary; `viewBox` is the expected one, such as `0 0 400 400`.
 * `outlined` (ADR-0074): the text is path data, so there is no `<text` and no font stack either.
 */
export function expectClosedSvg(svg: string, viewBox: string, where = '', outlined = false): void {
  if (outlined) {
    expect(/<text/i.test(svg), `text element ${where}`).toBe(false);
    expect(/font-family/i.test(svg), `font-family ${where}`).toBe(false);
  }
  for (const [name, re] of FORBIDDEN) expect(re.test(svg), `${name} ${where}`).toBe(false);
  for (const m of svg.matchAll(/<\/?([A-Za-z][A-Za-z0-9]*)/g))
    expect(ELEMENTS.has(m[1] as string), m[1]).toBe(true);
  expect(svg.match(/<svg/g)).toHaveLength(1);
  expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
  expect(svg).toContain(`viewBox="${viewBox}"`);
  for (const c of svg.matchAll(/(?:fill|stroke)="([^"]*)"/g))
    expect(c[1]).toMatch(/^(none|#[0-9a-f]{6})$/);
  for (const n of svg.matchAll(/="(-?\d*\.\d+)"/g)) expect(n[1]).toMatch(/^-?\d+\.\d{1,2}$/);
}
