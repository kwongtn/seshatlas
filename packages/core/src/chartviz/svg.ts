// Scene -> one SVG string, for FILES (a download, a PNG source, a print). The output is a closed vocabulary: one
// <svg> with xmlns, viewBox, role and font only, <title>, <desc>, layer groups with fixed ids, and path, line,
// circle, rect and text elements with literal #rrggbb colours. Never: script, style, href, image, foreignObject,
// metadata, comments, data-* attributes, var() or light-dark(). Numbers are rounded to 2 decimals before printing,
// element and attribute order are fixed, and every text and attribute is escaped (& < > " '), so there is
// nothing to sanitise afterwards. Keys, labels, titles and links of nodes are for the interactive renderer and are
// not printed. Groups are transparent (their children are printed in place). Text is LIVE (`<text>`, a font stack) or OUTLINED
// (`textMode: 'outlines'`, ADR-0074): each text node becomes `<path>` data laid out by a `TextOutliner`, so a file needs no
// fonts at all. The outline data lives in `./outlines` and is injected by the caller; this file never imports it.
import { pathDataProblem } from './path-data.js';
import {
  LAYER_NAMES,
  type Layer,
  type Scene,
  SceneError,
  type SceneNode,
  walkNodes,
} from './scene.js';
import type { Palette } from './style.js';
import { isTone, THEMES, type Theme, TONE_PALETTE, TONES } from './tones.js';

export const MAX_NODES = 5000;
export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_TEXT_LENGTH = 500;
export const MAX_TITLE_LENGTH = 2000;

/** One stack for every text; CJK faces follow the Latin ones. Unquoted names, so nothing needs escaping. */
export const FONT_STACK =
  'Helvetica Neue,Helvetica,Arial,PingFang SC,Hiragino Sans GB,Microsoft YaHei,Noto Sans CJK SC,Noto Sans SC,sans-serif';

/**
 * Lays one run of text out as path data on the baseline `y` (absolute coordinates, 2 decimals); empty when nothing is drawn.
 * Implemented by `createOutliner` of `@seshatlas/core/chartviz/outlines`; it throws `OUTLINE_MISSING_GLYPH` for a character
 * outside the closed set.
 */
export type TextOutliner = (
  text: string,
  x: number,
  y: number,
  size: number,
  anchor: 'start' | 'middle' | 'end',
) => string;

export type SvgOptions =
  | { mode: 'file'; theme: Theme; textMode?: 'live'; palette?: Palette }
  | { mode: 'file'; theme: Theme; textMode: 'outlines'; outliner: TextOutliner; palette?: Palette };

/** Outlined bold: a thin stroke in the text colour (the data holds the Regular weight only). */
const BOLD_STROKE = 0.04;
/** The halo behind outlined text, as wide as the live text's stroke. */
const HALO_WIDTH = 3;

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c] as string);

/** Control characters, bidi controls, line separators, BOM, noncharacters and lone surrogates. */
function badText(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x20 || (c >= 0x7f && c <= 0x9f)) return true;
    if (c === 0x61c || c === 0x200e || c === 0x200f || c === 0x2028 || c === 0x2029) return true;
    if ((c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069)) return true;
    if (c === 0xfeff || c === 0xfffe || c === 0xffff) return true;
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = s.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      i++;
    } else if (c >= 0xdc00 && c <= 0xdfff) return true;
  }
  return false;
}

function checked(s: unknown, max: number): string {
  if (typeof s !== 'string') throw new SceneError('bad_text', 'text is not a string');
  if (s.length > max) throw new SceneError('too_large', `a text is longer than ${max} characters`);
  if (badText(s))
    throw new SceneError('bad_text', 'a text has a control or bidirectional character');
  return s;
}
const text = (s: unknown, max: number): string => esc(checked(s, max));

/** A number rounded to 2 decimals (-0 becomes 0). */
function num(x: unknown): string {
  if (typeof x !== 'number' || !Number.isFinite(x) || Math.abs(x) > 1e5)
    throw new SceneError('bad_number', 'a number is not finite or is out of range');
  return String(Math.round(x * 100) / 100 + 0);
}

/** Tone -> literal #rrggbb for one theme. A style's palette is checked again here: a file only ever gets six hex digits. */
type Paint = (tone: unknown) => string;
function painter(theme: Theme, palette: Palette | undefined): Paint {
  if (palette)
    for (const t of TONES)
      for (const th of THEMES)
        if (!/^#[0-9a-f]{6}$/.test(String(palette[t]?.[th])))
          throw new SceneError('bad_node', 'a palette colour is not #rrggbb');
  const source = palette ?? TONE_PALETTE;
  return (tone) => {
    if (!isTone(tone)) throw new SceneError('bad_node', 'a node has an unknown tone');
    return source[tone][theme];
  };
}

type Attr = [string, string | undefined];
const attrs = (list: Attr[]) =>
  list
    .filter((a): a is [string, string] => a[1] !== undefined)
    .map(([k, v]) => ` ${k}="${v}"`)
    .join('');

function stroke(
  n: Extract<SceneNode, { type: 'path' | 'line' | 'circle' | 'rect' }>,
  paint: Paint,
): Attr[] {
  const dash = n.dash;
  if (dash && (dash.length > 8 || dash.some((v) => !(v > 0))))
    throw new SceneError('bad_node', 'a dash pattern is not valid');
  if (n.width !== undefined && !(n.width > 0 && n.width <= 100))
    throw new SceneError('bad_node', 'a line width is not valid');
  return [
    ['fill', n.fill ? paint(n.fill) : 'none'],
    ['stroke', paint(n.tone)],
    ['stroke-width', num(n.width ?? 1)],
    ['stroke-dasharray', dash ? dash.map(num).join(' ') : undefined],
    ['stroke-linecap', n.cap === 'round' ? 'round' : undefined],
    ['stroke-linejoin', n.type === 'path' ? 'round' : undefined],
  ];
}

/** One outlined text node: the glyphs as one `<path>` (a halo path under it when the node has one). */
function outlined(
  n: Extract<SceneNode, { type: 'text' }>,
  paint: Paint,
  outliner: TextOutliner,
  out: string[],
): void {
  if (!['start', 'middle', 'end'].includes(n.anchor))
    throw new SceneError('bad_node', 'a text anchor is not valid');
  // The outliner prints the numbers it is given as they are (NaN, Infinity, 1e+30): only the finite, bounded ones live text allows.
  for (const v of [n.x, n.y + (n.dy ?? 0), n.size]) num(v);
  const d = outliner(checked(n.text, MAX_TEXT_LENGTH), n.x, n.y + (n.dy ?? 0), n.size, n.anchor);
  if (!d) return;
  const turn = n.rotate ? `rotate(${num(n.rotate)} ${num(n.x)} ${num(n.y)})` : undefined;
  const bold = n.weight === 'bold' ? num(n.size * BOLD_STROKE) : undefined;
  if (n.halo) {
    const halo = paint(n.halo);
    out.push(
      `<path${attrs([
        ['d', d],
        ['fill', halo],
        ['stroke', halo],
        ['stroke-width', String(HALO_WIDTH)],
        ['stroke-linejoin', 'round'],
        ['transform', turn],
      ])}/>`,
    );
  }
  const ink = paint(n.tone);
  out.push(
    `<path${attrs([
      ['d', d],
      ['fill', ink],
      ['stroke', bold ? ink : undefined],
      ['stroke-width', bold],
      ['stroke-linejoin', bold ? 'round' : undefined],
      ['transform', turn],
    ])}/>`,
  );
}

function element(n: SceneNode, paint: Paint, out: string[], outliner?: TextOutliner): void {
  switch (n.type) {
    case 'g':
      for (const c of n.children) element(c, paint, out, outliner);
      return;
    case 'path': {
      if (pathDataProblem(n.d) !== null) throw new SceneError('bad_path', 'a path is not valid');
      out.push(`<path${attrs([['d', n.d], ...stroke(n, paint)])}/>`);
      return;
    }
    case 'line':
      out.push(
        `<line${attrs([['x1', num(n.x1)], ['y1', num(n.y1)], ['x2', num(n.x2)], ['y2', num(n.y2)], ...stroke(n, paint)])}/>`,
      );
      return;
    case 'circle':
      out.push(
        `<circle${attrs([['cx', num(n.cx)], ['cy', num(n.cy)], ['r', num(n.r)], ...stroke(n, paint)])}/>`,
      );
      return;
    case 'rect':
      out.push(
        `<rect${attrs([['x', num(n.x)], ['y', num(n.y)], ['width', num(n.w)], ['height', num(n.h)], ...stroke(n, paint)])}/>`,
      );
      return;
    case 'text': {
      if (outliner) {
        outlined(n, paint, outliner, out);
        return;
      }
      if (!['start', 'middle', 'end'].includes(n.anchor))
        throw new SceneError('bad_node', 'a text anchor is not valid');
      const body = text(n.text, MAX_TEXT_LENGTH);
      out.push(
        `<text${attrs([
          ['x', num(n.x)],
          ['y', num(n.y)],
          ['dy', n.dy === undefined ? undefined : num(n.dy)],
          ['text-anchor', n.anchor],
          ['font-size', num(n.size)],
          ['font-weight', n.weight === 'bold' ? 'bold' : undefined],
          ['fill', paint(n.tone)],
          ['stroke', n.halo ? paint(n.halo) : undefined],
          ['stroke-width', n.halo ? '3' : undefined],
          ['stroke-linejoin', n.halo ? 'round' : undefined],
          ['paint-order', n.halo ? 'stroke' : undefined],
          ['transform', n.rotate ? `rotate(${num(n.rotate)} ${num(n.x)} ${num(n.y)})` : undefined],
        ])}>${body}</text>`,
      );
      return;
    }
    default:
      throw new SceneError('bad_node', 'a node has an unknown type');
  }
}

export function sceneToSvg(scene: Scene, options: SvgOptions): string {
  if (options.mode !== 'file' || !THEMES.includes(options.theme))
    throw new SceneError('bad_node', 'unknown output mode or theme');
  const paint = painter(options.theme, options.palette);
  const outliner = options.textMode === 'outlines' ? options.outliner : undefined;
  if (options.textMode === 'outlines' && typeof outliner !== 'function')
    throw new SceneError('bad_node', 'outlined text needs an outliner');
  if (
    options.textMode !== undefined &&
    options.textMode !== 'live' &&
    options.textMode !== 'outlines'
  )
    throw new SceneError('bad_node', 'unknown text mode');
  if (!/^s[0-9a-f]{8}$/.test(scene.id))
    throw new SceneError('bad_node', 'the scene id is not valid');
  const shown = scene.layers.filter((l) => !l.hidden);
  let count = shown.length;
  for (const _ of walkNodes(shown)) {
    count++;
    if (count > MAX_NODES)
      throw new SceneError('too_many_nodes', `a scene has at most ${MAX_NODES} nodes`);
  }
  const out: string[] = [];
  const title = text(scene.title, MAX_TITLE_LENGTH);
  const desc = text(scene.desc, MAX_TITLE_LENGTH);
  out.push(
    `<svg${attrs([
      ['xmlns', 'http://www.w3.org/2000/svg'],
      ['viewBox', `0 0 ${num(scene.width)} ${num(scene.height)}`],
      ['role', 'img'],
      ['aria-labelledby', `${scene.id}-title ${scene.id}-desc`],
      ['font-family', outliner ? undefined : FONT_STACK],
    ])}>`,
    `<title id="${scene.id}-title">${title}</title>`,
    `<desc id="${scene.id}-desc">${desc}</desc>`,
  );
  for (const layer of shown as Layer[]) {
    if (!(LAYER_NAMES as readonly string[]).includes(layer.name))
      throw new SceneError('bad_node', 'a layer has an unknown name');
    out.push(`<g id="${layer.name}">`);
    for (const n of layer.nodes) element(n, paint, out, outliner);
    out.push('</g>');
  }
  out.push('</svg>');
  const svg = `${out.join('\n')}\n`;
  if (new TextEncoder().encode(svg).length > MAX_BYTES)
    throw new SceneError('too_large', 'the picture is larger than 2 MB');
  return svg;
}
