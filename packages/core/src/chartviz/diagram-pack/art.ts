// `art.yaml` of a diagram pack: path data only (docs/CHART-DIAGRAM-PACKS.md "Art"). An item is a list of paths in a box; a path is `d`
// plus a fill tone, a stroke tone and a width. No raster, no `<image>`, no href, no gradient, no clip, no `fill-rule`, no transform:
// anything outside the closed grammar is refused with the name of the thing at fault. Every `d` is re-serialised from its parsed form
// (2 decimals), so what is stored is what we wrote, not what was sent.
import { hasForbiddenKey } from '../../methods/iching-data.js';
import { MAX_PATH_BYTES, parsePathData, transformPathData } from '../path-data.js';
import { isTone, TONES, type Tone } from '../tones.js';
import { ART_LIMITS, ART_SCHEMA, type ArtItem, type ArtPath, type DiagramArt } from './types.js';

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const byteLength = (s: string) => new TextEncoder().encode(s).length;
/** A source note: one plain ASCII line (the converter writes `sha256:<hex> diagram-pack-from-svg/1`). */
const SOURCE = /^[\x20-\x7e]{1,200}$/;

/** The number of segments of a parsed path (as `parsePathData` counts them). */
export function segmentCount(groups: readonly { cmd: string; args: number[] }[]): number {
  let n = 0;
  for (const g of groups) {
    const arity = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }[
      g.cmd.toUpperCase() as 'M'
    ];
    n += arity === 0 ? 1 : g.args.length / arity;
  }
  return n;
}

export type ArtResult = {
  art: DiagramArt;
  problems: string[];
  /** Path text and segments in all (re-serialised), for the per-pack budget; template `d` strings are added by the loader. */
  bytes: number;
  segments: number;
};

/** Checks one `d` against a box and returns the re-serialised path data, or the reason it is refused. */
export function checkedPath(
  d: unknown,
  box: [number, number],
): { d: string; bytes: number; segments: number } | { problem: string } {
  if (typeof d !== 'string') return { problem: 'd must be a string of path data' };
  const r = parsePathData(d);
  if ('problem' in r) return { problem: r.problem };
  const m = Math.max(box[0], box[1]);
  for (const g of r.groups)
    for (const v of g.args)
      if (v < -m || v > 2 * m)
        return { problem: `a number is outside the box range (${-m} to ${2 * m})` };
  const out = transformPathData(d, 1, 0, 0);
  const bytes = byteLength(out);
  if (bytes > MAX_PATH_BYTES) return { problem: 'the path is longer than 4 KB once written' };
  return { d: out, bytes, segments: segmentCount(r.groups) };
}

function readPath(
  v: unknown,
  box: [number, number],
  at: string,
  problems: string[],
): { path: ArtPath; bytes: number; segments: number } | undefined {
  if (!isObj(v)) {
    problems.push(`${at}: a path is a table with d, fill, stroke and width`);
    return undefined;
  }
  let bad = false;
  for (const k of Object.keys(v))
    if (!['d', 'fill', 'stroke', 'width'].includes(k)) {
      problems.push(`${at}: unknown key \`${k}\` (a path has d, fill, stroke and width only)`);
      bad = true;
    }
  const tone = (k: 'fill' | 'stroke'): Tone | undefined => {
    const t = v[k];
    if (t === undefined) return undefined;
    if (typeof t === 'string' && isTone(t)) return t;
    problems.push(`${at}.${k}: not a tone (one of ${TONES.join(', ')})`);
    bad = true;
    return undefined;
  };
  const fill = tone('fill');
  const stroke = tone('stroke');
  if (v.fill === undefined && v.stroke === undefined) {
    problems.push(`${at}: a path needs a fill or a stroke tone`);
    bad = true;
  }
  let width: number | undefined;
  if (v.width !== undefined) {
    if (typeof v.width === 'number' && Number.isFinite(v.width) && v.width > 0 && v.width <= 100)
      width = v.width;
    else {
      problems.push(`${at}.width: a number above 0 and at most 100`);
      bad = true;
    }
  }
  const c = checkedPath(v.d, box);
  if ('problem' in c) {
    problems.push(`${at}.d: ${c.problem}`);
    return undefined;
  }
  if (bad) return undefined;
  return {
    path: {
      d: c.d,
      ...(fill && { fill }),
      ...(stroke && { stroke }),
      ...(width !== undefined && { width }),
    },
    bytes: c.bytes,
    segments: c.segments,
  };
}

/** `art.yaml` as a value: the canonical items and every problem found (the items are empty when there is one). */
export function parseDiagramArt(value: unknown): ArtResult {
  const problems: string[] = [];
  const empty: ArtResult = { art: {}, problems, bytes: 0, segments: 0 };
  if (!isObj(value)) {
    problems.push('art.yaml must be a mapping with `schema` and `items`');
    return empty;
  }
  if (hasForbiddenKey(value)) {
    problems.push(
      'art.yaml uses a reserved key (__proto__, constructor or prototype), or is far too large (over 200000 values)',
    );
    return empty;
  }
  for (const k of Object.keys(value))
    if (k !== 'schema' && k !== 'items')
      problems.push(`art.yaml: unknown top-level key \`${k}\` (only schema and items)`);
  if (value.schema !== ART_SCHEMA) problems.push(`art.yaml: \`schema\` must be ${ART_SCHEMA}`);
  const items = value.items;
  if (!isObj(items)) {
    problems.push('art.yaml: `items` must be a mapping of id to item');
    return empty;
  }
  const ids = Object.keys(items);
  if (ids.length > ART_LIMITS.items)
    problems.push(`art.yaml: ${ids.length} items; at most ${ART_LIMITS.items}`);
  const art: Record<string, ArtItem> = {};
  let bytes = 0;
  let segments = 0;
  for (const id of ids.slice(0, ART_LIMITS.items)) {
    const at = `items.${id}`;
    const row = items[id];
    if (!ID.test(id)) {
      problems.push(`${at}: an item id is lower-case letters, digits and hyphens, at most 40`);
      continue;
    }
    if (!isObj(row)) {
      problems.push(`${at}: an item has box, paths and an optional source`);
      continue;
    }
    for (const k of Object.keys(row))
      if (!['box', 'paths', 'source'].includes(k))
        problems.push(`${at}: unknown key \`${k}\` (an item has box, paths and source only)`);
    const b = row.box;
    const boxOk =
      Array.isArray(b) &&
      b.length === 2 &&
      b.every((n) => typeof n === 'number' && n > 0 && n <= ART_LIMITS.box);
    if (!boxOk) {
      problems.push(`${at}.box: [width, height], each above 0 and at most ${ART_LIMITS.box}`);
      continue;
    }
    const box = b as [number, number];
    if (row.source !== undefined && (typeof row.source !== 'string' || !SOURCE.test(row.source)))
      problems.push(`${at}.source: one plain ASCII line of at most 200 characters`);
    if (!Array.isArray(row.paths) || row.paths.length === 0) {
      problems.push(`${at}.paths: a list of at least one path`);
      continue;
    }
    if (row.paths.length > ART_LIMITS.pathsPerItem) {
      problems.push(`${at}.paths: ${row.paths.length} paths; at most ${ART_LIMITS.pathsPerItem}`);
      continue;
    }
    const paths: ArtPath[] = [];
    let itemBytes = 0;
    row.paths.forEach((p, i) => {
      const r = readPath(p, box, `${at}.paths[${i}]`, problems);
      if (!r) return;
      paths.push(r.path);
      itemBytes += r.bytes;
      segments += r.segments;
    });
    if (itemBytes > ART_LIMITS.bytesPerItem)
      problems.push(`${at}: ${itemBytes} bytes of path data; at most ${ART_LIMITS.bytesPerItem}`);
    bytes += itemBytes;
    if (paths.length === row.paths.length)
      art[id] = {
        box,
        paths,
        ...(typeof row.source === 'string' && SOURCE.test(row.source) && { source: row.source }),
      };
  }
  if (bytes > ART_LIMITS.bytesPerPack)
    problems.push(`art.yaml: ${bytes} bytes of path data; at most ${ART_LIMITS.bytesPerPack}`);
  return { art: problems.length ? {} : art, problems, bytes, segments };
}
