#!/usr/bin/env node
// Converter for the LOCAL "diagram pack" art file (art.yaml, docs/CHART-DIAGRAM-PACKS.md "Art"). Run it yourself, on your own machine.
//
// It turns SVG art that is YOURS (or that you hold a licence for) into path data in the closed grammar a diagram pack accepts:
// one item per SVG file, with its box, its paths and a source line (the sha256 of the input). Nothing is fetched, nothing is
// uploaded, no dependency beyond node built-ins. The SVG is read by a strict tokenizer with an allowlist (no DOM); anything
// outside the allowlist refuses THAT file with the name of the element or attribute at fault, and the others carry on.
//
// Usage:
//   node scripts/diagram-pack-from-svg.mjs <file-or-dir>...    dry run (default): converts, validates, prints the report, writes nothing
//   ... --in <file-or-dir>                                     an input, repeatable (a folder means its *.svg files, sorted)
//   ... --out <dir>                                            target folder (default ./diagram-pack-art)
//   ... --write --licence <SPDX id> (--author <name> | --own-work)
//                                                              write art.yaml and an ATTRIBUTION.md stub; refuses without them,
//                                                              and refuses in CI or a container
//   ... --force                                                replace an existing art.yaml (ATTRIBUTION.md is never overwritten)
//   ... --tone <colour>=<tone>                                 map a colour (#rrggbb, #rgb, black, white) to a tone; repeatable
//   ... --default-tone <tone>                                  the tone of every other colour (default ink)
// Allowed: svg g path rect circle ellipse line polyline polygon (title and desc are dropped); transform is translate() and a
// UNIFORM scale() only, flattened into the path data; fill and stroke are plain colours or none. Refused, by name: use, image,
// text, defs, style, script, gradients, filters, clip and mask, fill-rule other than nonzero, opacity, dashes, rotate, skew,
// matrix, rounded rects, entities, DOCTYPE, CDATA, processing instructions. The report says what fell to the default tone:
// review every colour. The pack's credits are yours to complete: ATTRIBUTION.md is a stub, not a licence grant.
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const GENERATOR = 'diagram-pack-from-svg/1';
export const SCHEMA = 'seshatlas/diagram-art/v1';
/** Mirrors `ART_LIMITS` (diagram-pack/types.ts); a test holds the two equal. */
export const LIMITS = {
  items: 128,
  pathsPerItem: 64,
  bytesPerItem: 16 * 1024,
  bytesPerPack: 256 * 1024,
  segmentsPerPack: 8192,
  box: 1000,
};
/** Mirrors `MAX_PATH_SEGMENTS` and `MAX_PATH_BYTES` (chartviz/path-data.ts). */
export const PATH_LIMITS = { segments: 400, bytes: 4096 };
/** What this script reads: an input larger than this, or nested deeper, is refused unread. */
export const INPUT_LIMITS = { bytes: 256 * 1024, depth: 24, elements: 2000 };
/** Mirrors `TONES` (chartviz/tones.ts). */
export const TONES = [
  'paper',
  'face',
  'fill.sign.alt',
  'ink',
  'muted',
  'faint',
  'line',
  'line.strong',
  'aspect.conjunction',
  'aspect.sextile',
  'aspect.square',
  'aspect.trine',
  'aspect.opposition',
  'aspect.minor',
  'mutagen.lu',
  'mutagen.quan',
  'mutagen.ke',
  'mutagen.ji',
  'element.wood',
  'element.fire',
  'element.earth',
  'element.metal',
  'element.water',
  'transit',
  'ghost',
];
const MAX_REASONS = 40;
/** Keys the core's `hasForbiddenKey` refuses anywhere in art.yaml; `__proto__` cannot be made by `slugify`. */
const RESERVED_IDS = ['constructor', 'prototype'];

// ---------------------------------------------------------------------------------------------------------------------
// Small linear helpers (no regular expression is ever run over file content that could backtrack)

const isDigit = (c) => c >= 48 && c <= 57;
const isWs = (c) => c === 32 || c === 9 || c === 10 || c === 13;
const isAlpha = (c) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
const r2 = (x) => Math.round(x * 100) / 100 + 0;
/** A name from the file, safe to print: at most 40 characters, nothing outside the name alphabet. */
const shown = (s) =>
  s.slice(0, 40).replace(/[^A-Za-z0-9_.:#-]/g, '?') + (s.length > 40 ? '...' : '');
/** True when `s` holds a control character or a line separator (it would break a comment line). */
function hasControl(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 32 || (c >= 127 && c <= 159) || c === 0x2028 || c === 0x2029) return true;
  }
  return false;
}
const oneLine = (s) => [...s].map((ch) => (hasControl(ch) ? '?' : ch)).join('');

/** One plain decimal number at `i` (sign, digits, one dot; no exponent, no unit): `{ v, next }` or null. */
function scanNum(s, i) {
  let j = i;
  const c0 = s.charCodeAt(j);
  if (c0 === 43 || c0 === 45) j++;
  let digits = 0;
  while (isDigit(s.charCodeAt(j))) {
    j++;
    digits++;
  }
  if (s.charCodeAt(j) === 46) {
    j++;
    while (isDigit(s.charCodeAt(j))) {
      j++;
      digits++;
    }
  }
  if (digits === 0) return null;
  const v = Number(s.slice(i, j));
  return Number.isFinite(v) ? { v, next: j } : null;
}
/** The whole string is one plain number (surrounding white space allowed), else null. */
function strictNumber(str) {
  const s = str.trim();
  const r = scanNum(s, 0);
  return r && r.next === s.length ? r.v : null;
}
/** Plain numbers separated by white space and commas, or null when anything else is in the string. */
function numberList(s) {
  const out = [];
  let i = 0;
  for (;;) {
    while (isWs(s.charCodeAt(i)) || s.charCodeAt(i) === 44) i++;
    if (i >= s.length) return out;
    const r = scanNum(s, i);
    if (!r) return null;
    out.push(r.v);
    i = r.next;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Colours

const NAMED = { black: '#000000', white: '#ffffff' };
const HEX = '0123456789abcdef';
/** `none`, a colour as `#rrggbb`, or the reason it is refused (never echoing the value). */
export function parseColour(value) {
  const v = value.trim().toLowerCase();
  if (v === 'none') return { none: true };
  if (v[0] === '#') {
    let hex = v.slice(1);
    if (hex.length === 3) hex = [...hex].map((c) => c + c).join('');
    if (hex.length === 6 && [...hex].every((c) => HEX.includes(c))) return { colour: `#${hex}` };
    return { problem: 'a # colour must be #rgb or #rrggbb' };
  }
  if (Object.hasOwn(NAMED, v)) return { colour: NAMED[v] };
  if (v.startsWith('url('))
    return { problem: 'paint servers (url(...)) are refused: no gradients or patterns' };
  if (v === 'currentcolor') return { problem: 'currentColor is refused: write #rrggbb' };
  if (v.startsWith('rgb') || v.startsWith('hsl'))
    return { problem: 'rgb() and hsl() are refused: write #rrggbb' };
  return { problem: 'this colour is not supported: write #rrggbb (or none, black, white)' };
}

// ---------------------------------------------------------------------------------------------------------------------
// The tokenizer: text in, a small tree out. Linear; every search for a terminator moves forward or stops the file.

const ELEMENTS = new Set([
  'svg',
  'g',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'title',
  'desc',
]);
const SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);
const WHY_ELEMENT = {
  use: 'references are not followed',
  image: 'no raster images',
  text: 'no text: outline it to paths first',
  tspan: 'no text: outline it to paths first',
  defs: 'no definitions',
  symbol: 'no definitions',
  style: 'no CSS',
  script: 'no scripts',
  foreignObject: 'no foreign content',
  filter: 'no filters',
  mask: 'no masks',
  pattern: 'no patterns',
  marker: 'no markers',
  linearGradient: 'no gradients',
  radialGradient: 'no gradients',
  set: 'no animation',
  a: 'no links',
  switch: 'no conditional content',
  metadata: 'not part of the drawing',
  clipPath: 'no clipping; its usual home, <defs>, is refused too',
};
const PAINT = [
  'id',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'transform',
];
const ATTRS = {
  svg: [
    'xmlns',
    'xmlns:xlink',
    'version',
    'width',
    'height',
    'viewBox',
    'id',
    'preserveAspectRatio',
  ],
  g: ['id', 'fill', 'stroke', 'stroke-width', 'transform'],
  path: [...PAINT, 'd'],
  rect: [...PAINT, 'x', 'y', 'width', 'height'],
  circle: [...PAINT, 'cx', 'cy', 'r'],
  ellipse: [...PAINT, 'cx', 'cy', 'rx', 'ry'],
  line: [...PAINT, 'x1', 'y1', 'x2', 'y2'],
  polyline: [...PAINT, 'points'],
  polygon: [...PAINT, 'points'],
  title: ['id'],
  desc: ['id'],
};
const WHY_ATTR = {
  style: 'CSS is not supported',
  class: 'CSS is not supported',
  'clip-rule': 'clipping is not supported',
  'clip-path': 'clipping is not supported',
  opacity: 'transparency is not supported',
  'fill-opacity': 'transparency is not supported',
  'stroke-opacity': 'transparency is not supported',
  'stroke-dasharray': 'dashes are not supported',
  'stroke-dashoffset': 'dashes are not supported',
  'stroke-miterlimit': 'not in the art format (the scene always rounds joins)',
  filter: 'filters are not supported',
  mask: 'masks are not supported',
  href: 'links are not followed',
  'xlink:href': 'links are not followed',
};
const NS = { xmlns: 'http://www.w3.org/2000/svg', 'xmlns:xlink': 'http://www.w3.org/1999/xlink' };

/** Null when the attribute is allowed on the element, else the reason it is not. */
function attrWhy(el, name, value) {
  const allowed = ATTRS[el];
  if (el === 'svg' && Object.hasOwn(NS, name))
    return value.trim() === NS[name] ? null : `a namespace declaration must be exactly ${NS[name]}`;
  if (name === 'fill-rule' && (SHAPES.has(el) || el === 'g'))
    return value.trim() === 'nonzero'
      ? null
      : 'only fill-rule="nonzero" is supported (the art format has no fill rule)';
  if (el === 'svg' && name === 'preserveAspectRatio')
    return value.trim().split(' ').filter(Boolean).join(' ') === 'xMidYMid meet'
      ? null
      : 'only preserveAspectRatio="xMidYMid meet" (or none) is supported';
  if (allowed?.includes(name)) return null;
  if (el === 'rect' && (name === 'rx' || name === 'ry')) return 'rounded corners are not supported';
  if (Object.hasOwn(WHY_ATTR, name)) return WHY_ATTR[name];
  if (name === 'fill-rule') return 'only fill-rule="nonzero" is supported';
  if (name.startsWith('on') && name.length > 2) return 'event handlers are refused';
  if (name.startsWith('data-')) return 'data attributes are refused';
  return 'not on the allowlist';
}

const ENTITIES = new Map([
  ['&amp;', '&'],
  ['&lt;', '<'],
  ['&gt;', '>'],
  ['&quot;', '"'],
  ['&apos;', "'"],
]);
/** `v` with the five predefined references decoded; every other `&` is reported. The `;` is looked for within 8 characters. */
function decodeEntities(v, bad) {
  if (!v.includes('&')) return v;
  let out = '';
  let i = 0;
  for (;;) {
    const a = v.indexOf('&', i);
    if (a < 0) return out + v.slice(i);
    out += v.slice(i, a);
    let b = -1;
    for (let j = a + 1; j < v.length && j <= a + 8; j++)
      if (v.charCodeAt(j) === 59) {
        b = j;
        break;
      }
    const rep = b < 0 ? undefined : ENTITIES.get(v.slice(a, b + 1));
    if (rep === undefined) {
      bad(
        `entity reference ${b < 0 ? '"&"' : `"&${shown(v.slice(a + 1, b))};"`} is refused (only &amp; &lt; &gt; &quot; &apos; are allowed)`,
      );
      i = a + 1;
    } else {
      out += rep;
      i = b + 1;
    }
  }
}

const NAME_RE = /[A-Za-z_][A-Za-z0-9_.:-]*/y; // one character class in a loop: linear
function readName(text, i) {
  NAME_RE.lastIndex = i;
  const m = NAME_RE.exec(text);
  return m ? m[0] : null;
}
function readAttrName(text, i) {
  let j = i;
  for (;;) {
    const c = text.charCodeAt(j);
    if (
      !(c >= 0) ||
      isWs(c) ||
      c === 61 ||
      c === 62 ||
      c === 47 ||
      c === 34 ||
      c === 39 ||
      c === 60
    )
      return text.slice(i, j);
    j++;
  }
}

/** The element tree of `text`, or null when the file cannot be read as the supported XML subset (the reason is reported). */
function parseSvg(text, bad) {
  const n = text.length;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const start = i;
  const stack = [];
  let root = null;
  let count = 0;
  const halt = (m) => {
    bad(m);
    return null;
  };
  while (i < n) {
    const lt = text.indexOf('<', i);
    if ((lt < 0 ? n : lt) > i) {
      const chunk = text.slice(i, lt < 0 ? n : lt);
      const top = stack[stack.length - 1];
      if (top && (top.name === 'title' || top.name === 'desc')) decodeEntities(chunk, bad);
      else if (chunk.trim() !== '') bad('text outside <title> and <desc> is refused');
    }
    if (lt < 0) break;
    i = lt;
    if (text.startsWith('<!--', i)) {
      const e = text.indexOf('-->', i + 4);
      if (e < 0) return halt('a comment is never closed');
      i = e + 3;
      continue;
    }
    if (text.startsWith('<![CDATA[', i)) return halt('CDATA sections are refused');
    if (text.startsWith('<!', i)) {
      const kw = text.slice(i + 2, i + 9).toUpperCase();
      if (kw === 'DOCTYPE') return halt('DOCTYPE is refused (no entity or external definitions)');
      if (kw.startsWith('ENTITY')) return halt('ENTITY declarations are refused');
      return halt('a "<" that does not start a known construct is refused');
    }
    if (text.startsWith('<?', i)) {
      if (i === start && text.startsWith('<?xml', i) && isWs(text.charCodeAt(i + 5))) {
        const e = text.indexOf('?>', i);
        if (e < 0) return halt('the <?xml ...?> declaration is never closed');
        i = e + 2;
        continue;
      }
      return halt(
        'processing instructions are refused (only a leading <?xml ...?> declaration is allowed)',
      );
    }
    if (text.charCodeAt(i + 1) === 47) {
      const name = readName(text, i + 2);
      if (name === null) return halt('a "</" that does not close an element is refused');
      let j = i + 2 + name.length;
      while (isWs(text.charCodeAt(j))) j++;
      if (text.charCodeAt(j) !== 62) return halt('an end tag is malformed');
      const top = stack.pop();
      if (!top || top.name !== name)
        return halt(`end tag </${shown(name)}> does not match an open element`);
      i = j + 1;
      continue;
    }
    const name = readName(text, i + 1);
    if (name === null) return halt('a "<" that does not start a known construct is refused');
    if (++count > INPUT_LIMITS.elements) return halt(`more than ${INPUT_LIMITS.elements} elements`);
    if (stack.length + 1 > INPUT_LIMITS.depth)
      return halt(`elements nested deeper than ${INPUT_LIMITS.depth}`);
    const parent = stack[stack.length - 1] ?? null;
    const node = { name, attrs: new Map(), kids: [], bad: false };
    const refuse = (m) => {
      node.bad = true;
      bad(m);
    };
    if (name.includes(':'))
      refuse(`element <${shown(name)}> is refused (a namespace-prefixed element)`);
    else if (name.startsWith('animate'))
      refuse(`element <${shown(name)}> is refused (no animation)`);
    else if (!ELEMENTS.has(name))
      refuse(
        `element <${shown(name)}> is refused (${Object.hasOwn(WHY_ELEMENT, name) ? WHY_ELEMENT[name] : 'not on the allowlist'})`,
      );
    if (!parent) {
      if (root) refuse('more than one root element');
      else if (name !== 'svg') refuse('the root element must be <svg>');
    } else if (name === 'svg') refuse('a nested <svg> is refused');
    else if (parent.name === 'title' || parent.name === 'desc')
      refuse(`<${shown(name)}> inside <${parent.name}> is refused (it holds text only)`);
    else if (SHAPES.has(parent.name) && name !== 'title' && name !== 'desc')
      refuse(`<${shown(name)}> inside <${parent.name}> is refused`);
    let j = i + 1 + name.length;
    const seen = new Set();
    let selfClose = false;
    for (;;) {
      let space = false;
      while (isWs(text.charCodeAt(j))) {
        j++;
        space = true;
      }
      const c = text.charCodeAt(j);
      if (c === 62) {
        j++;
        break;
      }
      if (c === 47) {
        if (text.charCodeAt(j + 1) !== 62) return halt(`<${shown(name)}> has a stray "/"`);
        j += 2;
        selfClose = true;
        break;
      }
      if (!space) return halt(`<${shown(name)}> is not closed or its attributes lack white space`);
      const an = readAttrName(text, j);
      if (an === '') return halt(`<${shown(name)}> has a malformed attribute`);
      j += an.length;
      while (isWs(text.charCodeAt(j))) j++;
      if (text.charCodeAt(j) !== 61)
        return halt(`attribute "${shown(an)}" has no value (a value is always quoted)`);
      j++;
      while (isWs(text.charCodeAt(j))) j++;
      const q = text.charCodeAt(j);
      if (q !== 34 && q !== 39)
        return halt(`attribute "${shown(an)}" is not quoted (unquoted attributes are refused)`);
      const e = text.indexOf(q === 34 ? '"' : "'", j + 1);
      if (e < 0) return halt('an attribute value is never closed');
      const raw = text.slice(j + 1, e);
      j = e + 1;
      if (seen.has(an)) {
        bad(`duplicate attribute "${shown(an)}" on <${shown(name)}>`);
        continue;
      }
      seen.add(an);
      if (node.bad) continue;
      if (raw.includes('<')) bad(`"<" inside the value of "${shown(an)}" is refused`);
      const why = attrWhy(name, an, raw);
      if (why) bad(`attribute "${shown(an)}" on <${name}>: ${why}`);
      else node.attrs.set(an, decodeEntities(raw, bad));
    }
    if (parent) parent.kids.push(node);
    else if (!root) root = node;
    if (!selfClose) stack.push(node);
    i = j;
  }
  if (stack.length) return halt(`<${shown(stack[stack.length - 1].name)}> is never closed`);
  if (!root) return halt('no <svg> element');
  return root;
}

// ---------------------------------------------------------------------------------------------------------------------
// Transforms, path data, shapes

const IDENT = { s: 1, tx: 0, ty: 0 };
/** `a` after `b`: the point goes through b first, then a. */
const compose = (a, b) => ({ s: a.s * b.s, tx: a.s * b.tx + a.tx, ty: a.s * b.ty + a.ty });

/** A `transform` list of translate() and a uniform scale() as one `{ s, tx, ty }`, or null (the reason is reported). */
function parseTransform(str, el, bad) {
  let tf = IDENT;
  let i = 0;
  const n = str.length;
  for (;;) {
    while (isWs(str.charCodeAt(i)) || str.charCodeAt(i) === 44) i++;
    if (i >= n) return tf;
    let j = i;
    while (isAlpha(str.charCodeAt(j))) j++;
    const fn = str.slice(i, j);
    while (isWs(str.charCodeAt(j))) j++;
    if (fn === '' || str.charCodeAt(j) !== 40) {
      bad(`<${el}> transform is unreadable (only translate() and scale() are supported)`);
      return null;
    }
    const close = str.indexOf(')', j);
    const args = close < 0 ? null : numberList(str.slice(j + 1, close));
    if (!args) {
      bad(`<${el}> transform ${shown(fn)}() needs plain numbers`);
      return null;
    }
    let t;
    if (fn === 'translate' && (args.length === 1 || args.length === 2))
      t = { s: 1, tx: args[0], ty: args[1] ?? 0 };
    else if (fn === 'scale' && (args.length === 1 || args.length === 2)) {
      const sy = args[1] ?? args[0];
      if (args[0] !== sy) {
        bad(
          `<${el}> transform: a scale with sx different from sy is refused (it would bend the arcs)`,
        );
        return null;
      }
      if (!(sy > 0)) {
        bad(`<${el}> transform: a scale of 0 or less is refused`);
        return null;
      }
      t = { s: sy, tx: 0, ty: 0 };
    } else {
      const why = ['rotate', 'skewX', 'skewY', 'matrix'].includes(fn)
        ? `${fn}() is refused (only translate() and a uniform scale())`
        : `${shown(fn)}() is not supported (only translate() and a uniform scale())`;
      bad(`<${el}> transform: ${why}`);
      return null;
    }
    tf = compose(tf, t);
    i = close + 1;
  }
}

const ARITY = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
/** Path data of an SVG as one `{ c, a }` per segment (explicit command letter each, implicit repeats unrolled), or null. */
function parsePath(d, fail) {
  const n = d.length;
  const segs = [];
  let i = 0;
  let cmd = '';
  const skip = () => {
    while (isWs(d.charCodeAt(i)) || d.charCodeAt(i) === 44) i++;
  };
  const isCmd = (ch) => ch.length === 1 && Object.hasOwn(ARITY, ch.toUpperCase());
  for (;;) {
    skip();
    if (i >= n) break;
    const ch = d[i];
    let first = false;
    if (isCmd(ch)) {
      cmd = ch;
      first = true;
      i++;
      if (segs.length === 0 && ch.toUpperCase() !== 'M') return fail('path data must start with M');
      if (ch.toUpperCase() === 'Z') {
        segs.push({ c: ch, a: [] });
        cmd = 'Z';
        if (segs.length > PATH_LIMITS.segments)
          return fail(`more than ${PATH_LIMITS.segments} segments in one path`);
        continue;
      }
    } else if (cmd === '') return fail('path data must start with a command');
    else if (cmd === 'Z') return fail('numbers after Z are refused');
    const k = cmd.toUpperCase();
    const a = [];
    for (let q = 0; q < ARITY[k]; q++) {
      skip();
      if (k === 'A' && (q === 3 || q === 4)) {
        if (d[i] !== '0' && d[i] !== '1') return fail('an arc flag is not 0 or 1');
        a.push(Number(d[i]));
        i++;
        continue;
      }
      const r = scanNum(d, i);
      if (!r) {
        const c = d[i];
        if (c === 'e' || c === 'E')
          return fail('exponent notation (1e5) is refused: write plain decimals');
        if (i >= n || isCmd(c)) return fail(`wrong number of values for ${cmd}`);
        return fail('path data holds something that is neither a number nor a command');
      }
      a.push(r.v);
      i = r.next;
    }
    segs.push({ c: k === 'M' && !first ? (cmd === 'M' ? 'L' : 'l') : cmd, a });
    if (segs.length > PATH_LIMITS.segments)
      return fail(`more than ${PATH_LIMITS.segments} segments in one path`);
  }
  return segs.length ? segs : fail('path data is empty');
}

/** Absolute segments of a basic shape (or the parsed `d` of a path), or null (the reason is reported through `fail`). */
function shapeSegments(node, fail) {
  const get = (k, dflt) => {
    if (!node.attrs.has(k)) return dflt;
    const v = strictNumber(node.attrs.get(k));
    if (v === null) fail(`${k} must be a plain number (no unit, no percent, no exponent)`);
    return v ?? Number.NaN;
  };
  const M = (x, y) => ({ c: 'M', a: [x, y] });
  const L = (x, y) => ({ c: 'L', a: [x, y] });
  const A = (rx, ry, x, y) => ({ c: 'A', a: [rx, ry, 0, 0, 1, x, y] });
  const Z = { c: 'Z', a: [] };
  const ok = (...v) => v.every((x) => Number.isFinite(x));
  switch (node.name) {
    case 'path': {
      if (!node.attrs.has('d')) return fail('a <path> has no d');
      return parsePath(node.attrs.get('d'), fail);
    }
    case 'rect': {
      const [x, y, w, h] = [
        get('x', 0),
        get('y', 0),
        get('width', Number.NaN),
        get('height', Number.NaN),
      ];
      if (!ok(x, y, w, h) || !(w > 0 && h > 0))
        return fail('a <rect> needs a width and a height above 0');
      return [M(x, y), L(x + w, y), L(x + w, y + h), L(x, y + h), Z];
    }
    case 'circle':
    case 'ellipse': {
      const c = node.name === 'circle';
      const [cx, cy] = [get('cx', 0), get('cy', 0)];
      const rx = c ? get('r', Number.NaN) : get('rx', Number.NaN);
      const ry = c ? rx : get('ry', Number.NaN);
      if (!ok(cx, cy, rx, ry) || !(rx > 0 && ry > 0))
        return fail(`a <${node.name}> needs ${c ? 'r' : 'rx and ry'} above 0`);
      return [M(cx + rx, cy), A(rx, ry, cx - rx, cy), A(rx, ry, cx + rx, cy), Z];
    }
    case 'line': {
      const v = [get('x1', 0), get('y1', 0), get('x2', 0), get('y2', 0)];
      return ok(...v) ? [M(v[0], v[1]), L(v[2], v[3])] : null;
    }
    default: {
      // polyline, polygon
      const p = node.attrs.has('points') ? numberList(node.attrs.get('points')) : null;
      if (!p || p.length < 4 || p.length % 2)
        return fail('points must be at least two x y pairs of plain numbers');
      if (p.length / 2 > PATH_LIMITS.segments)
        return fail(`more than ${PATH_LIMITS.segments} segments in one path`);
      const segs = [M(p[0], p[1])];
      for (let i = 2; i < p.length; i += 2) segs.push(L(p[i], p[i + 1]));
      if (node.name === 'polygon') segs.push(Z);
      return segs;
    }
  }
}

/** The segments scaled by `s` and moved by (tx, ty): absolute commands scale and shift, relative ones only scale. */
function flatten(segs, s, tx, ty) {
  const nums = [];
  const parts = segs.map((seg, idx) => {
    const k = seg.c.toUpperCase();
    const abs = idx === 0 || seg.c === k; // a first `m` is absolute
    const vals = seg.a.map((v, i) => {
      let r;
      if (k === 'A') {
        const j = i % 7;
        r = j < 2 ? v * s : j < 5 ? v : abs ? v * s + (j === 5 ? tx : ty) : v * s;
      } else if (k === 'H') r = abs ? v * s + tx : v * s;
      else if (k === 'V') r = abs ? v * s + ty : v * s;
      else r = abs ? v * s + (i % 2 === 0 ? tx : ty) : v * s;
      return r2(r);
    });
    nums.push(...vals);
    return (idx === 0 ? 'M' : seg.c) + vals.join(' ');
  });
  return { d: parts.join(''), nums };
}

// ---------------------------------------------------------------------------------------------------------------------
// The conversion of one file

/** The item id a file name makes: lower-case letters, digits and single hyphens, at most 40; null when nothing is left. */
export function slugify(name) {
  let base = basename(name);
  if (base.toLowerCase().endsWith('.svg')) base = base.slice(0, -4);
  let out = '';
  for (const ch of base.toLowerCase()) {
    if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9')) out += ch;
    else if (out && !out.endsWith('-')) out += '-';
  }
  out = out.slice(0, 40);
  while (out.endsWith('-')) out = out.slice(0, -1);
  return out || null;
}

/**
 * One SVG (text, or its bytes) as an art item: `{ item, bytes, segments, sha256, fellToDefault, notes }`, or
 * `{ refused: string[], notes }` with every reason. `tones` maps `#rrggbb` to a tone; `defaultTone` takes the rest.
 */
export function convertSvg(input, opts = {}) {
  const { name = '', tones = {}, defaultTone = 'ink' } = opts;
  if (!TONES.includes(defaultTone)) throw new Error(`defaultTone is not a tone: ${defaultTone}`);
  const notes = [];
  const reasons = [];
  let more = false;
  const bad = (m) => {
    if (reasons.includes(m)) return;
    if (reasons.length < MAX_REASONS) reasons.push(m);
    else more = true;
  };
  const refused = () => ({ refused: more ? [...reasons, 'and more problems'] : reasons, notes });
  const bytes = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  if (bytes.length > INPUT_LIMITS.bytes) {
    bad(`the file is ${bytes.length} bytes; at most ${INPUT_LIMITS.bytes}`);
    return refused();
  }
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    bad('the file is not valid UTF-8');
    return refused();
  }
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const id = slugify(name);
  if (!id)
    bad(
      'the file name cannot make an item id (lower-case letters, digits and hyphens, at most 40)',
    );
  else if (RESERVED_IDS.includes(id))
    bad(
      `the item id "${id}" is a reserved key (the core refuses the whole art.yaml for it): rename the file`,
    );
  const root = parseSvg(text, bad);
  if (!root) return refused();
  if (root.bad) return refused();

  // The box: the viewBox (a non-zero origin becomes a translate), else width and height.
  const a = root.attrs;
  let w;
  let h;
  let ox = 0;
  let oy = 0;
  const dim = (s) => strictNumber(s.trim().endsWith('px') ? s.trim().slice(0, -2) : s);
  if (a.has('viewBox')) {
    const v = numberList(a.get('viewBox'));
    if (v?.length !== 4 || !(v[2] > 0) || !(v[3] > 0))
      bad('viewBox must be four numbers (min-x min-y width height), width and height above 0');
    else [ox, oy, w, h] = v;
  } else if (a.has('width') && a.has('height')) {
    [w, h] = [dim(a.get('width')), dim(a.get('height'))];
    if (!(w > 0) || !(h > 0))
      bad('width and height of the <svg> must be plain numbers above 0 (px allowed)');
  } else bad('the <svg> needs a viewBox, or both width and height');
  const box = [r2(w), r2(h)];
  if (!(w > 0) || !(h > 0)) return refused();
  if (!(box[0] > 0 && box[1] > 0 && box[0] <= LIMITS.box && box[1] <= LIMITS.box)) {
    bad(`the box ${box[0]} x ${box[1]} must be above 0 and at most ${LIMITS.box} on each side`);
    return refused();
  }
  const m = Math.max(box[0], box[1]);

  const fell = new Set();
  const toneOf = (colour) => {
    if (Object.hasOwn(tones, colour)) return tones[colour];
    fell.add(colour);
    return defaultTone;
  };
  const paths = [];
  let total = 0;
  let segments = 0;
  let shapeNo = 0;

  const readPaint = (node, inh) => {
    const out = { ...inh };
    for (const k of ['fill', 'stroke']) {
      if (!node.attrs.has(k)) continue;
      const c = parseColour(node.attrs.get(k));
      if (c.problem) bad(`<${node.name}> ${k}: ${c.problem}`);
      else out[k] = c.none ? 'none' : c.colour;
    }
    if (node.attrs.has('stroke-width')) {
      const v = strictNumber(node.attrs.get('stroke-width'));
      if (v === null || v < 0) bad(`<${node.name}> stroke-width must be a plain number, 0 or more`);
      else out.sw = v;
    }
    return out;
  };

  const leaf = (node, tf, paint) => {
    const label = `shape ${++shapeNo} (<${node.name}>)`;
    const fail = (msg) => {
      bad(`${label}: ${msg}`);
      return null;
    };
    const segs = shapeSegments(node, fail);
    if (!segs) return;
    let stroke = paint.stroke && paint.stroke !== 'none' ? paint.stroke : null;
    if (stroke && paint.sw === 0) {
      notes.push(`${label}: stroke-width 0 draws nothing; the stroke was dropped`);
      stroke = null;
    }
    let fill = node.name === 'line' ? 'none' : (paint.fill ?? 'implicit');
    if (!stroke && fill === 'none') {
      notes.push(`${label}: neither fill nor stroke, so it draws nothing; dropped`);
      return;
    }
    // an absent fill is SVG's black, written in the default tone (the colour table is for colours the file names)
    fill = fill === 'implicit' ? defaultTone : fill === 'none' ? null : toneOf(fill);
    const strokeTone = stroke ? toneOf(stroke) : null;
    const { d, nums } = flatten(segs, tf.s, tf.tx, tf.ty);
    if (nums.some((v) => v < -m || v > 2 * m))
      return void bad(
        `${label}: a number falls outside the box range (${-m} to ${2 * m}) once the transforms are applied`,
      );
    if (d.length > PATH_LIMITS.bytes)
      return void bad(`${label}: ${d.length} bytes of path data; at most ${PATH_LIMITS.bytes}`);
    const path = { d };
    if (fill) path.fill = fill;
    if (strokeTone) {
      path.stroke = strokeTone;
      const width = r2((paint.sw ?? 1) * tf.s);
      if (width <= 0) notes.push(`${label}: a stroke width below 0.01 was written as 0.01`);
      path.width = width > 0 ? width : 0.01;
      if (path.width > 100)
        return void bad(`${label}: a stroke width of ${path.width}; at most 100`);
    }
    paths.push(path);
    total += d.length;
    segments += segs.length;
  };

  const walk = (node, tf, inh) => {
    for (const kid of node.kids) {
      if (kid.bad || kid.name === 'title' || kid.name === 'desc') continue;
      let t = IDENT;
      if (kid.attrs.has('transform')) {
        t = parseTransform(kid.attrs.get('transform'), kid.name, bad);
        if (!t) continue;
      }
      const here = compose(tf, t);
      if (kid.name === 'g') walk(kid, here, readPaint(kid, inh));
      else leaf(kid, here, readPaint(kid, inh));
    }
  };
  walk(root, { s: 1, tx: -ox, ty: -oy }, {});

  if (!paths.length) bad('the file draws nothing (no shape with a fill or a stroke)');
  if (paths.length > LIMITS.pathsPerItem)
    bad(`${paths.length} paths; at most ${LIMITS.pathsPerItem}`);
  if (total > LIMITS.bytesPerItem)
    bad(`${total} bytes of path data; at most ${LIMITS.bytesPerItem}`);
  if (reasons.length) return refused();
  return {
    item: { id, box, source: `sha256:${sha256} ${GENERATOR}`, paths },
    bytes: total,
    segments,
    sha256,
    fellToDefault: [...fell],
    notes,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Output

const q = JSON.stringify;
/** The text of art.yaml: `#` comment lines, then JSON (valid YAML 1.2). `meta`: `{ licence, author, ownWork, inputs: [{ file, sha256, id }] }`. */
export function renderArt(items, meta) {
  const inputs = meta.inputs ?? [];
  const lines = [
    `# art.yaml for a diagram pack, made by scripts/diagram-pack-from-svg.mjs (${GENERATOR}) from SVG files supplied by the person who ran it.`,
    `# Licence given: ${oneLine(meta.licence)}. Author given: ${meta.ownWork ? 'own work' : oneLine(meta.author ?? '')}.`,
    ...inputs.map((f) => `# Input: ${oneLine(f.file)} sha256:${f.sha256}`),
    "# Review it. The pack's credits are yours to complete: this file grants no licence and verifies nothing about the art's rights.",
    '{',
    `  "schema": ${q(SCHEMA)},`,
    '  "items": {',
  ];
  items.forEach((it, k) => {
    lines.push(`    ${q(it.id)}: {`, `      "box": [${it.box.join(', ')}],`);
    if (it.source) lines.push(`      "source": ${q(it.source)},`);
    lines.push('      "paths": [');
    it.paths.forEach((p, j) => {
      const fields = [`"d": ${q(p.d)}`];
      if (p.fill) fields.push(`"fill": ${q(p.fill)}`);
      if (p.stroke) fields.push(`"stroke": ${q(p.stroke)}`);
      if (p.width !== undefined) fields.push(`"width": ${p.width}`);
      lines.push(`        {${fields.join(', ')}}${j < it.paths.length - 1 ? ',' : ''}`);
    });
    lines.push('      ]', `    }${k < items.length - 1 ? ',' : ''}`);
  });
  lines.push('  }', '}', '');
  return lines.join('\n');
}

/** The ATTRIBUTION.md stub: the licence and author as given, and every input file with its sha256. */
export function renderAttribution(meta) {
  const cell = (s) => oneLine(s).replaceAll('|', '/');
  return [
    '# Attribution',
    '',
    `A stub written by scripts/${basename(fileURLToPath(import.meta.url))} (${GENERATOR}). Check every line and complete it: it grants nothing and verifies nothing.`,
    '',
    `- Licence: ${oneLine(meta.licence)}`,
    `- Author: ${meta.ownWork ? 'own work' : oneLine(meta.author ?? '')}`,
    '',
    '| Input file | sha256 | Item |',
    '| --- | --- | --- |',
    ...(meta.inputs ?? []).map((f) => `| ${cell(f.file)} | ${f.sha256} | ${f.id} |`),
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------------------------------------------------
// The command line

const LICENCE_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.+-() ';

export function parseArgs(argv) {
  const o = {
    inputs: [],
    out: './diagram-pack-art',
    write: false,
    licence: null,
    author: null,
    ownWork: false,
    tones: {},
    defaultTone: 'ink',
    force: false,
    help: false,
  };
  const value = (i) => {
    const v = argv[i + 1];
    if (v === undefined || v.startsWith('--')) throw new Error(`${argv[i]} needs a value`);
    return v;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--in') o.inputs.push(value(i++));
    else if (a === '--out') o.out = value(i++);
    else if (a === '--licence') o.licence = value(i++).trim();
    else if (a === '--author') o.author = value(i++).trim();
    else if (a === '--default-tone') o.defaultTone = value(i++);
    else if (a === '--tone') {
      const v = value(i++);
      const eq = v.indexOf('=');
      const c = eq < 0 ? { problem: 'no =' } : parseColour(v.slice(0, eq));
      if (!c.colour)
        throw new Error(
          '--tone needs <colour>=<tone> with a colour as #rrggbb, #rgb, black or white',
        );
      const tone = v.slice(eq + 1);
      if (!TONES.includes(tone))
        throw new Error(`--tone: "${oneLine(tone)}" is not a tone (one of ${TONES.join(', ')})`);
      if (Object.hasOwn(o.tones, c.colour)) throw new Error(`--tone: ${c.colour} is mapped twice`);
      o.tones[c.colour] = tone;
    } else if (a === '--write') o.write = true;
    else if (a === '--own-work') o.ownWork = true;
    else if (a === '--force') o.force = true;
    else if (a === '--help' || a === '-h') o.help = true;
    else if (a.startsWith('-')) throw new Error(`unknown argument: ${a}`);
    else o.inputs.push(a);
  }
  if (!TONES.includes(o.defaultTone))
    throw new Error(
      `--default-tone: "${oneLine(o.defaultTone)}" is not a tone (one of ${TONES.join(', ')})`,
    );
  if (
    o.licence !== null &&
    !(
      o.licence.length <= 100 &&
      o.licence.length > 0 &&
      /^[A-Za-z0-9]/.test(o.licence) &&
      [...o.licence].every((c) => LICENCE_CHARS.includes(c))
    )
  )
    throw new Error(
      '--licence is an SPDX identifier or expression (letters, digits, . + - ( ) and spaces, at most 100)',
    );
  if (o.author !== null && (o.author.length === 0 || o.author.length > 120 || hasControl(o.author)))
    throw new Error('--author is one line of 1 to 120 characters');
  if (o.author && o.ownWork) throw new Error('--author and --own-work exclude each other');
  if (o.write && !o.help) {
    if (!o.licence)
      throw new Error(
        '--write needs --licence <SPDX id>: the licence of the art goes into art.yaml and ATTRIBUTION.md',
      );
    if (!o.author && !o.ownWork)
      throw new Error('--write needs --author <name> or --own-work: say who made the art');
  }
  return o;
}

const HINTS = [
  'CI',
  'GITHUB_ACTIONS',
  'GITLAB_CI',
  'BUILDKITE',
  'JENKINS_URL',
  'TF_BUILD',
  'DOCKER',
  'DOCKER_BUILD',
  'DOCKER_CONTAINER',
  'KUBERNETES_SERVICE_HOST',
];
/** The first CI or Docker hint that is set, or null. */
export function envHint(env, inDocker = false) {
  if (inDocker) return '/.dockerenv';
  return HINTS.find((k) => env[k] && env[k] !== '0' && env[k] !== 'false') ?? null;
}

/** The files behind the inputs: a folder is its `*.svg` files, sorted. */
function expand(inputs) {
  const files = [];
  for (const p of inputs) {
    try {
      if (statSync(p).isDirectory()) {
        const names = readdirSync(p)
          .filter((f) => f.toLowerCase().endsWith('.svg'))
          .sort();
        if (!names.length) files.push({ path: p, problem: 'the folder holds no .svg file' });
        for (const f of names) files.push({ path: join(p, f) });
      } else files.push({ path: p });
    } catch {
      files.push({ path: p, problem: 'cannot be read (missing or not readable)' });
    }
  }
  return files;
}

function helpText() {
  const out = [];
  for (const l of readFileSync(fileURLToPath(import.meta.url), 'utf8')
    .split('\n')
    .slice(1)) {
    if (!l.startsWith('//')) break;
    out.push(l.slice(3));
  }
  return out.join('\n');
}

export async function main(argv, env = process.env, inDocker = existsSync('/.dockerenv')) {
  let o;
  try {
    o = parseArgs(argv);
  } catch (e) {
    console.error(`error: ${e.message}\n(run with --help for usage)`);
    return 2;
  }
  if (o.help) {
    console.log(helpText());
    return 0;
  }
  if (!o.inputs.length) {
    console.error('error: no input: give SVG files or folders (run with --help for usage)');
    return 2;
  }
  if (o.write) {
    const hint = envHint(env, inDocker);
    if (hint) {
      console.error(
        `refused: --write does not run in CI or a container (${hint} is set). Run it by hand on your own machine.`,
      );
      return 1;
    }
  }
  const out = resolve(o.out);
  const artPath = join(out, 'art.yaml');
  if (o.write && existsSync(artPath) && !o.force) {
    console.error(`refused: ${artPath} already exists; add --force to replace it.`);
    return 1;
  }
  console.log(
    `${o.write ? 'WRITE' : 'DRY RUN: nothing is written.'} Default tone: ${o.defaultTone}. Target: ${out}\n`,
  );
  const accepted = [];
  const ids = new Map();
  let packBytes = 0;
  let packSegments = 0;
  let refusedCount = 0;
  const refuse = (file, reasons) => {
    refusedCount++;
    console.log(`refused   ${oneLine(file)}`);
    for (const r of reasons) console.log(`            - ${r}`);
  };
  for (const f of expand(o.inputs)) {
    const shownPath = oneLine(f.path);
    if (f.problem) {
      refuse(f.path, [f.problem]);
      continue;
    }
    let bytes;
    try {
      if (statSync(f.path).size > INPUT_LIMITS.bytes) {
        refuse(f.path, [`the file is larger than ${INPUT_LIMITS.bytes} bytes`]);
        continue;
      }
      bytes = readFileSync(f.path);
    } catch {
      refuse(f.path, ['cannot be read (missing or not readable)']);
      continue;
    }
    const r = convertSvg(bytes, {
      name: basename(f.path),
      tones: o.tones,
      defaultTone: o.defaultTone,
    });
    if (r.refused) {
      refuse(f.path, r.refused);
      continue;
    }
    const id = r.item.id;
    let why = null;
    if (ids.has(id)) why = `item id "${id}" is already used by ${ids.get(id)}`;
    else if (accepted.length >= LIMITS.items) why = `the pack already holds ${LIMITS.items} items`;
    else if (packBytes + r.bytes > LIMITS.bytesPerPack)
      why = `the pack would pass ${LIMITS.bytesPerPack} bytes of path data`;
    else if (packSegments + r.segments > LIMITS.segmentsPerPack)
      why = `the pack would pass ${LIMITS.segmentsPerPack} segments`;
    if (why) {
      refuse(f.path, [why]);
      continue;
    }
    ids.set(id, shownPath);
    packBytes += r.bytes;
    packSegments += r.segments;
    accepted.push({ ...r, file: basename(f.path) });
    console.log(
      `accepted  ${shownPath}  ->  item "${id}": ${r.item.paths.length} paths, ${r.bytes} bytes, box ${r.item.box.join(' x ')}`,
    );
    for (const n of r.notes) console.log(`            note: ${n}`);
    if (r.fellToDefault.length)
      console.log(
        `            fell to the default tone (${o.defaultTone}), review: ${r.fellToDefault.join(' ')}`,
      );
  }
  console.log(`\n${accepted.length} accepted, ${refusedCount} refused.`);
  if (!accepted.length) return 1;
  if (!o.write) {
    console.log(
      'Nothing was written. To write: add --write --licence <SPDX id> and --author <name> or --own-work.',
    );
    return 0;
  }
  const meta = {
    licence: o.licence,
    author: o.author,
    ownWork: o.ownWork,
    inputs: accepted.map((a) => ({ file: a.file, sha256: a.sha256, id: a.item.id })),
  };
  mkdirSync(out, { recursive: true });
  writeFileSync(
    artPath,
    renderArt(
      accepted.map((a) => a.item),
      meta,
    ),
    { flag: o.force ? 'w' : 'wx' },
  );
  console.log(`wrote ${artPath}`);
  try {
    writeFileSync(join(out, 'ATTRIBUTION.md'), renderAttribution(meta), { flag: 'wx' });
    console.log(`wrote ${join(out, 'ATTRIBUTION.md')} (a stub: complete the credits)`);
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    console.log('ATTRIBUTION.md already there, left alone');
  }
  return 0;
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  process.exitCode = await main(process.argv.slice(2));
}
