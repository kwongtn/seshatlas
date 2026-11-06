// Outlined text for chart pictures (ADR-0074): the closed set of characters the charts print, as path data cut from the Noto Sans
// SC and TC fonts (SIL OFL 1.1, see OFL.txt here). This module and the generated data are reachable ONLY through the separate
// subpath `@seshatlas/core/chartviz/outlines` (server and scripts); the scene serializer takes a `TextOutliner` and never
// imports this folder, so the web bundle does not carry the data (a test checks that nothing in apps/web imports it).
// A character the set lacks is a typed error (`OUTLINE_MISSING_GLYPH`): never a box, never a silent change of font.
import { SceneError } from '../scene.js';
import type { TextOutliner } from '../svg.js';
import { SC_GLYPHS } from './sc.generated.js';
import { TC_GLYPHS, TC_SAME_AS_SC } from './tc.generated.js';

/** `sc` draws zh-CN and en pictures, `tc` draws zh-TW (禄 and 祿, and the regional shapes of shared characters, differ). */
export type OutlineVariant = 'sc' | 'tc';
export const OUTLINE_FONT = {
  name: 'Noto Sans SC / Noto Sans TC Regular 2.004',
  licence: 'SIL OFL 1.1',
  source: 'https://github.com/notofonts/noto-cjk',
} as const;

type Glyph = readonly [advance: number, path: string];
const TC_SAME = new Set([...TC_SAME_AS_SC]);

function glyphOf(variant: OutlineVariant, ch: string): Glyph | undefined {
  if (variant === 'sc') return Object.hasOwn(SC_GLYPHS, ch) ? SC_GLYPHS[ch] : undefined;
  if (Object.hasOwn(TC_GLYPHS, ch)) return TC_GLYPHS[ch];
  return TC_SAME.has(ch) && Object.hasOwn(SC_GLYPHS, ch) ? SC_GLYPHS[ch] : undefined;
}

/** The characters of `text` that this variant cannot draw (each once, in order). Empty when the whole text fits. */
export function outlineMissing(text: string, variant: OutlineVariant): string[] {
  return [...new Set([...text].filter((c) => !glyphOf(variant, c)))];
}

type Op = { c: 'M' | 'L' | 'H' | 'V' | 'C' | 'Q' | 'Z'; v: number[] };
const ARITY = { m: 2, l: 2, h: 1, v: 1, c: 6, q: 4, z: 0 } as const;
const TOKEN = /([mlhvcqz])|(-?(?:\d+\.?\d*|\.\d+))/g;
const parsed = new Map<string, Op[]>();

/** The relative path data of the data files as absolute operations in font units (exact: integers and tenths). */
function absolute(d: string): Op[] {
  const ops: Op[] = [];
  let cmd: keyof typeof ARITY | '' = '';
  let args: number[] = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  const flush = () => {
    if (!cmd) return;
    const n = ARITY[cmd];
    if (n === 0) {
      ops.push({ c: 'Z', v: [] });
      cx = sx;
      cy = sy;
    } else if (args.length === n) {
      const a = args;
      if (cmd === 'm') {
        cx += a[0] as number;
        cy += a[1] as number;
        sx = cx;
        sy = cy;
        ops.push({ c: 'M', v: [cx, cy] });
      } else if (cmd === 'l') {
        ops.push({ c: 'L', v: [cx + (a[0] as number), cy + (a[1] as number)] });
        cx += a[0] as number;
        cy += a[1] as number;
      } else if (cmd === 'h') {
        cx += a[0] as number;
        ops.push({ c: 'H', v: [cx] });
      } else if (cmd === 'v') {
        cy += a[0] as number;
        ops.push({ c: 'V', v: [cy] });
      } else {
        ops.push({ c: cmd === 'c' ? 'C' : 'Q', v: a.map((x, i) => x + (i % 2 === 0 ? cx : cy)) });
        cx += a[n - 2] as number;
        cy += a[n - 1] as number;
      }
    }
    args = [];
  };
  for (const m of d.matchAll(TOKEN)) {
    if (m[1]) {
      flush();
      cmd = m[1] as keyof typeof ARITY;
      if (ARITY[cmd] === 0) flush();
    } else {
      args.push(Number(m[2]));
      if (cmd && ARITY[cmd] > 0 && args.length === ARITY[cmd]) flush();
    }
  }
  return ops;
}

const round2 = (x: number) => Math.round(x * 100) / 100 + 0;
const numText = (x: number) => String(round2(x)).replace(/^(-?)0\./, '$1.');

/** The outliner of one variant: `(text, x, y, size, anchor)` -> absolute path data on the baseline y, 2 decimals. */
export function createOutliner(variant: OutlineVariant): TextOutliner {
  return (text, x, y, size, anchor) => {
    const glyphs: Glyph[] = [];
    let width = 0;
    for (const ch of text) {
      const g = glyphOf(variant, ch);
      if (!g)
        throw new SceneError(
          'OUTLINE_MISSING_GLYPH',
          'a text has a character the outlined font set does not have',
        );
      glyphs.push(g);
      width += g[0];
    }
    const k = size / 1000;
    let pen = x - (anchor === 'middle' ? (width * k) / 2 : anchor === 'end' ? width * k : 0);
    let d = '';
    let last = '';
    let afterNumber = false;
    for (const [advance, path] of glyphs) {
      if (path) {
        let ops = parsed.get(path);
        if (!ops) {
          ops = absolute(path);
          parsed.set(path, ops);
        }
        for (const op of ops) {
          if (op.c !== last || op.c === 'M' || op.c === 'Z') {
            d += op.c;
            afterNumber = false;
          }
          last = op.c;
          op.v.forEach((v, i) => {
            const s = numText(op.c !== 'V' && i % 2 === 0 ? pen + v * k : y + v * k);
            d += afterNumber && !s.startsWith('-') ? ` ${s}` : s;
            afterNumber = true;
          });
        }
      }
      pen += advance * k;
    }
    return d;
  };
}
