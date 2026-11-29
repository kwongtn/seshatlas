// The loader and validator of a diagram pack (`chartDiagramProblems`, the call `checkMethod` makes for `adapter: chart-diagram`).
// `parseChartDiagram` reads the pack's data files (`diagram.yaml`, `art.yaml`, `samples/*.json`), refuses everything outside the closed
// grammar with a finding that names the thing at fault, compiles the template, derives the place check from `reads`, and finally RUNS the
// pack over its own samples (every option value in turn) and serialises each scene: a pack that cannot draw its own samples is refused.
// Refused, never ignored: an unknown key, node type, layer, role, tone, function, a URL or href field, a raster entry, a pointer outside
// `reads`, a computed value reaching a text, a key, a tone, a term or a condition, and every budget. Browser-safe.
import { type DataProblem, hasForbiddenKey } from '../../methods/iching-data.js';
import { isPackKind } from '../kinds.js';
import { type Density, LAYER_NAMES, type LayerName, TERM_ID } from '../scene.js';
import { sceneToSvg } from '../svg.js';
import { isTone } from '../tones.js';
import { checkedPath, parseDiagramArt } from './art.js';
import { evaluateDiagram } from './build.js';
import { type CreditOptions, diagramCreditLine, readCredits } from './credits.js';
import {
  compileExpr,
  compilePoint,
  compileTpl,
  isObj,
  literalProblem,
  type Scope,
  SEGMENT,
  textProblem,
  type Var,
} from './expr.js';
import { derivedReadsPlace } from './place.js';
import {
  ART_LIMITS,
  type Cls,
  DIAGRAM_FAMILIES,
  DIAGRAM_LIMITS,
  DIAGRAM_PROVIDERS,
  DIAGRAM_ROLES,
  DIAGRAM_SCHEMA,
  type DiagramFamily,
  type DiagramOption,
  type DiagramPack,
  type DiagramProvider,
  type Entry,
  type Expr,
  type I18nText,
  PLACE_LAYERS,
  RESERVED_LAYERS,
  type TemplateNode,
  type Value,
} from './types.js';

const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);
const KIND = /^[a-z][a-z0-9-]{0,39}$/;
const VAR_NAME = /^[a-z][a-z0-9_]{0,19}$/;
const OPTION_VALUE = /^[a-z][a-z0-9_]{0,19}$/;
const LOCALE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/;
const PLAIN = /^[^\p{C}\p{Zl}\p{Zp}|]+$/u;
const KEY_CHARS = /^[A-Za-z0-9._-]+$/;
const ADDRESS_FIELDS = new Set([
  'href',
  'src',
  'url',
  'link',
  'image',
  'xlink:href',
  'uri',
  'data',
]);
const LAYERS = LAYER_NAMES as readonly string[];

const NODE_KEYS: Readonly<Record<string, readonly string[]>> = {
  g: ['nodes'],
  path: ['d', 'art', 'at', 'scale', 'size', 'tone', 'fill', 'width', 'dash', 'cap'],
  line: ['from', 'to', 'tone', 'fill', 'width', 'dash', 'cap'],
  circle: ['at', 'r', 'tone', 'fill', 'width', 'dash', 'cap'],
  rect: ['at', 'w', 'h', 'tone', 'fill', 'width', 'dash', 'cap'],
  text: ['at', 'text', 'size', 'tone', 'halo', 'anchor', 'weight', 'rotate', 'dy'],
};
const COMMON_KEYS = ['type', 'key', 'layer', 'role', 'mark', 'term', 'when'];
const TOP_KEYS = [
  'schema',
  'kind',
  'name',
  'description',
  'provider',
  'requires',
  'reads',
  'reads_place',
  'family',
  'canvas',
  'options',
  'tables',
  'credits',
  'table',
  'nodes',
];

export type ParseOptions = CreditOptions & {
  /**
   * The id of the method pack (`method.yaml`). When given, the kind id `pack:<id>/<kind>` must be a valid one (at most 64 characters in all,
   * ADR-0132): a pack whose kind id the stored record cannot hold is refused when it is installed, not when it is first exported.
   */
  packId?: string;
  /** Run the pack over its own samples (default true). The pack check does; a test of the compiler alone may not. */
  samples?: boolean;
};
export type ParseResult = { pack: DiagramPack | null; problems: DataProblem[] };

/** Everything the walk over the template shares. */
type Shared = {
  add: (message: string) => void;
  reads: string[][];
  readsPlace: boolean;
  options: Record<string, DiagramOption>;
  columns: number;
  art: DiagramPack['art'];
  artRefs: Set<string>;
  canvasMax: number;
  entries: { n: number };
  expr: { n: number };
  pathBytes: { n: number };
  pathSegments: { n: number };
};
type Ctx = {
  at: string;
  layer?: LayerName | undefined;
  vars: ReadonlyMap<string, Var>;
  loops: readonly string[];
  tainted: boolean;
  forDepth: number;
  depth: number;
};

function i18nText(raw: unknown, max: number): I18nText | undefined {
  const line = (v: unknown): v is string =>
    typeof v === 'string' &&
    v.length >= 1 &&
    v.length <= max &&
    PLAIN.test(v) &&
    textProblem(v) === null;
  if (line(raw)) return raw;
  if (!isObj(raw)) return undefined;
  const keys = Object.keys(raw);
  if (keys.length < 1 || keys.length > 20) return undefined;
  if (!keys.every((k) => LOCALE.test(k) && line(raw[k]))) return undefined;
  return Object.fromEntries(keys.map((k) => [k, raw[k] as string]));
}

function readsPattern(s: unknown): string[] | string {
  if (typeof s !== 'string' || !s.startsWith('/')) return 'a pointer pattern starts with /';
  const parts = s.slice(1).split('/');
  if (parts.length > DIAGRAM_LIMITS.pointerDepth)
    return `a pointer has at most ${DIAGRAM_LIMITS.pointerDepth} segments`;
  for (const p of parts)
    if (p !== '*' && (!SEGMENT.test(p) || RESERVED.has(p)))
      return 'a pointer segment is a plain key or `*`';
  return parts;
}

// ---- the template ---------------------------------------------------------------------------------------------------------------

function scopeOf(sh: Shared, ctx: Ctx, where: string): Scope {
  return {
    vars: ctx.vars,
    loops: new Set(ctx.loops),
    reads: sh.reads,
    problem: (m) => sh.add(`${where}: ${m}`),
    count: sh.expr,
  };
}

/** Compiles one expression field and applies the sink rules: never computed (when `plain`), a literal in a tainted loop. */
function field(
  raw: unknown,
  sh: Shared,
  ctx: Ctx,
  where: string,
  rule: 'any' | 'num' | 'plain' | 'tone',
  point = false,
): Expr {
  const scope = scopeOf(sh, ctx, where);
  const e = point ? compilePoint(raw, scope) : compileExpr(raw, scope);
  if (
    point &&
    e.k === 'lit' &&
    !(Array.isArray(e.v) && e.v.length === 2 && e.v.every((n) => typeof n === 'number'))
  )
    sh.add(`${where}: a point is [x, y] (two numbers or expressions)`);
  if (rule === 'num' && e.k === 'lit' && typeof e.v !== 'number') sh.add(`${where}: a number`);
  if ((rule === 'plain' || rule === 'tone') && e.cls === 'computed')
    sh.add(
      `${where}: a computed value (arithmetic, polar, scale) may not reach a text, a tone or a condition`,
    );
  if (rule === 'tone') {
    if (ctx.tainted && e.cls !== 'lit')
      sh.add(
        `${where}: inside a loop whose count is computed a tone is written out, not chosen from the payload`,
      );
    if (e.k === 'lit' && !(typeof e.v === 'string' && isTone(e.v))) sh.add(`${where}: not a tone`);
  }
  return e;
}

function lookOf(raw: Record<string, unknown>, sh: Shared, ctx: Ctx, at: string) {
  if (raw.tone === undefined) sh.add(`${at}: \`tone\` is required`);
  const out: {
    tone: Expr;
    fill?: Expr;
    width?: Expr;
    dash?: number[];
    cap?: 'round' | 'butt';
  } = {
    tone:
      raw.tone === undefined
        ? { k: 'lit', v: 'ink', cls: 'lit' }
        : field(raw.tone, sh, ctx, `${at}.tone`, 'tone'),
  };
  if (raw.fill !== undefined) out.fill = field(raw.fill, sh, ctx, `${at}.fill`, 'tone');
  if (raw.width !== undefined) {
    out.width = field(raw.width, sh, ctx, `${at}.width`, 'num');
    if (
      out.width.k === 'lit' &&
      !(typeof out.width.v === 'number' && out.width.v > 0 && out.width.v <= 100)
    )
      sh.add(`${at}.width: a number above 0 and at most 100`);
  }
  if (raw.dash !== undefined) {
    const d = raw.dash;
    if (
      !Array.isArray(d) ||
      d.length < 1 ||
      d.length > 8 ||
      !d.every((x) => typeof x === 'number' && x > 0 && x <= 1000)
    )
      sh.add(`${at}.dash: a list of 1 to 8 numbers above 0`);
    else out.dash = d as number[];
  }
  if (raw.cap !== undefined) {
    if (raw.cap === 'round' || raw.cap === 'butt') out.cap = raw.cap;
    else sh.add(`${at}.cap: round or butt`);
  }
  return out;
}

function unknownKeys(
  raw: Record<string, unknown>,
  allowed: readonly string[],
  sh: Shared,
  at: string,
  what: string,
) {
  for (const k of Object.keys(raw))
    if (!allowed.includes(k))
      sh.add(
        `${at}: unknown key \`${k}\` for ${what}${ADDRESS_FIELDS.has(k) ? ' (a template has no field that takes an address or an image)' : ''}`,
      );
}

type Compiled = { entry: Entry; weight: number };

function compileNode(raw: Record<string, unknown>, sh: Shared, ctx: Ctx): Compiled | undefined {
  const at = ctx.at;
  const type = raw.type;
  if (typeof type !== 'string' || !Object.hasOwn(NODE_KEYS, type)) {
    sh.add(
      `${at}: unknown node type \`${String(type).slice(0, 30)}\` (a node is one of g, path, line, circle, rect, text)`,
    );
    return undefined;
  }
  unknownKeys(
    raw,
    [...COMMON_KEYS, ...(NODE_KEYS[type] as readonly string[])],
    sh,
    at,
    `a ${type} node`,
  );
  // key: every enclosing loop variable must appear, so two iterations never share a key
  const keyRaw = raw.key;
  const keyTpl =
    typeof keyRaw === 'string'
      ? compileTpl(keyRaw, scopeOf(sh, ctx, `${at}.key`), `${at}.key`, KEY_CHARS)
      : undefined;
  if (!keyTpl) {
    if (typeof keyRaw !== 'string')
      sh.add(`${at}: \`key\` is required (text with {loop variables})`);
    return undefined;
  }
  if (keyTpl.tpl.length === 0 || ctx.loops.some((v) => !keyTpl.vars.has(v)))
    sh.add(
      `${at}.key: must hold every enclosing loop variable (${ctx.loops.map((v) => `{${v}}`).join(' ') || 'none yet'}), so keys stay unique`,
    );
  // layer
  const layerRaw = raw.layer ?? ctx.layer;
  let layer: LayerName = 'background';
  if (typeof layerRaw !== 'string' || !LAYERS.includes(layerRaw))
    sh.add(`${at}: \`layer\` is one of the 25 layer names`);
  else {
    layer = layerRaw as LayerName;
    if ((RESERVED_LAYERS as readonly string[]).includes(layer))
      sh.add(
        `${at}: the \`${layer}\` layer is the engine's (the credit footer is not a pack's to draw)`,
      );
    if ((PLACE_LAYERS as readonly string[]).includes(layer) && !sh.readsPlace)
      sh.add(`${at}: the \`${layer}\` layer needs \`reads_place: true\``);
  }
  if (raw.role !== undefined && !(DIAGRAM_ROLES as readonly unknown[]).includes(raw.role))
    sh.add(`${at}.role: not one of the roles (\`background\` is the engine's paper)`);
  // term: a template of loop variables, a namespaced id
  let term: ReturnType<typeof compileTpl> | undefined;
  if (raw.term !== undefined) {
    if (typeof raw.term !== 'string') sh.add(`${at}.term: a term id such as ns:name`);
    else if (ctx.tainted) sh.add(`${at}.term: not inside a loop whose count is computed`);
    else {
      term = compileTpl(raw.term, scopeOf(sh, ctx, `${at}.term`), `${at}.term`, /^[^\s/?#]+$/);
      if (term && !TERM_ID.test(term.tpl.map((p) => (typeof p === 'string' ? p : '1')).join('')))
        sh.add(`${at}.term: not a namespaced id (a lower-case namespace, a colon, a name)`);
    }
  }
  const when = raw.when === undefined ? undefined : field(raw.when, sh, ctx, `${at}.when`, 'plain');
  // mark: the label and the row of the table twin
  let mark: { label: Expr; row: Expr[] } | undefined;
  if (raw.mark !== undefined) {
    const m = raw.mark;
    if (ctx.tainted) sh.add(`${at}.mark: not inside a loop whose count is computed`);
    else if (!isObj(m) || Object.keys(m).some((k) => k !== 'label' && k !== 'row'))
      sh.add(`${at}.mark: a table with \`label\` and \`row\``);
    else if (!Array.isArray(m.row) || m.row.length !== sh.columns)
      sh.add(`${at}.mark.row: a list with one cell for each of the ${sh.columns} table columns`);
    else
      mark = {
        label: field(m.label, sh, ctx, `${at}.mark.label`, 'plain'),
        row: m.row.map((c, i) => field(c, sh, ctx, `${at}.mark.row[${i}]`, 'plain')),
      };
  }
  const base = {
    layer,
    key: keyTpl.tpl,
    ...(raw.role !== undefined && { role: raw.role as (typeof DIAGRAM_ROLES)[number] }),
    ...(mark && { mark }),
    ...(term && { term: term.tpl }),
  };
  const wrap = (node: TemplateNode, weight = 1): Compiled => ({
    entry: { kind: 'node', ...(when && { when }), node },
    weight,
  });
  const f = (k: string, rule: 'any' | 'num' | 'plain' | 'tone' = 'any', point = false): Expr => {
    if (raw[k] === undefined) {
      sh.add(`${at}: \`${k}\` is required for a ${type} node`);
      return { k: 'lit', v: null, cls: 'lit' };
    }
    return field(raw[k], sh, ctx, `${at}.${k}`, rule, point);
  };
  switch (type) {
    case 'g': {
      if (!Array.isArray(raw.nodes)) {
        sh.add(`${at}.nodes: a list of nodes`);
        return undefined;
      }
      const kids = compileList(raw.nodes, sh, {
        ...ctx,
        at: `${at}.nodes`,
        layer,
        depth: ctx.depth + 1,
      });
      return wrap({ type: 'g', ...base, nodes: kids.entries }, 1 + kids.weight);
    }
    case 'circle':
      return wrap({
        type: 'circle',
        ...base,
        at: f('at', 'any', true),
        r: f('r', 'num'),
        ...lookOf(raw, sh, ctx, at),
      });
    case 'rect':
      return wrap({
        type: 'rect',
        ...base,
        at: f('at', 'any', true),
        w: f('w', 'num'),
        h: f('h', 'num'),
        ...lookOf(raw, sh, ctx, at),
      });
    case 'line':
      return wrap({
        type: 'line',
        ...base,
        from: f('from', 'any', true),
        to: f('to', 'any', true),
        ...lookOf(raw, sh, ctx, at),
      });
    case 'text': {
      if (ctx.tainted) {
        sh.add(
          `${at}: no text inside a loop whose count is computed (a computed count may not print a thing the provider did not give)`,
        );
        return undefined;
      }
      const text = f('text', 'plain');
      if (text.k === 'lit') {
        const bad = typeof text.v === 'string' ? textProblem(text.v) : 'not a string';
        if (bad) sh.add(`${at}.text: ${bad}`);
      }
      const anchor = raw.anchor;
      if (anchor !== 'start' && anchor !== 'middle' && anchor !== 'end')
        sh.add(`${at}.anchor: start, middle or end`);
      if (raw.weight !== undefined && raw.weight !== 'normal' && raw.weight !== 'bold')
        sh.add(`${at}.weight: normal or bold`);
      return wrap({
        type: 'text',
        ...base,
        at: f('at', 'any', true),
        text,
        size: f('size', 'num'),
        tone: f('tone', 'tone'),
        ...(raw.halo !== undefined && { halo: field(raw.halo, sh, ctx, `${at}.halo`, 'tone') }),
        anchor: (anchor === 'start' || anchor === 'end' ? anchor : 'middle') as
          | 'start'
          | 'middle'
          | 'end',
        ...(raw.weight !== undefined && {
          weight: raw.weight === 'bold' ? ('bold' as const) : ('normal' as const),
        }),
        ...(raw.rotate !== undefined && {
          rotate: field(raw.rotate, sh, ctx, `${at}.rotate`, 'num'),
        }),
        ...(raw.dy !== undefined && { dy: field(raw.dy, sh, ctx, `${at}.dy`, 'num') }),
      });
    }
    case 'path': {
      if (typeof raw.art === 'string') {
        if (raw.d !== undefined || raw.scale !== undefined)
          sh.add(`${at}: an art path has \`art\`, \`at\` and \`size\` (no \`d\` or \`scale\`)`);
        for (const k of ['tone', 'fill', 'width', 'dash', 'cap'])
          if (raw[k] !== undefined)
            sh.add(`${at}: art carries its own tones; \`${k}\` is not set on the node`);
        if (!Object.hasOwn(sh.art, raw.art))
          sh.add(`${at}.art: the pack's art.yaml has no item \`${raw.art}\``);
        sh.artRefs.add(raw.art);
        const n = Object.hasOwn(sh.art, raw.art) ? (sh.art[raw.art]?.paths.length ?? 0) : 0;
        return wrap(
          { type: 'path', ...base, art: raw.art, at: f('at', 'any', true), size: f('size', 'num') },
          1 + n,
        );
      }
      if (typeof raw.d !== 'string') {
        sh.add(
          `${at}: a path has \`d\` (path data written in the template) or \`art\` (an item of art.yaml)`,
        );
        return undefined;
      }
      if (raw.size !== undefined) sh.add(`${at}: \`size\` belongs to art paths`);
      const c = checkedPath(raw.d, [sh.canvasMax, sh.canvasMax]);
      if ('problem' in c) sh.add(`${at}.d: ${c.problem}`);
      else {
        sh.pathBytes.n += c.bytes;
        sh.pathSegments.n += c.segments;
      }
      return wrap({
        type: 'path',
        ...base,
        d: 'problem' in c ? raw.d : c.d,
        ...(raw.at !== undefined && { at: field(raw.at, sh, ctx, `${at}.at`, 'any', true) }),
        ...(raw.scale !== undefined && { scale: field(raw.scale, sh, ctx, `${at}.scale`, 'num') }),
        ...lookOf(raw, sh, ctx, at),
      });
    }
    default:
      return undefined;
  }
}

function compileFor(raw: Record<string, unknown>, sh: Shared, ctx: Ctx): Compiled | undefined {
  const at = ctx.at;
  unknownKeys(raw, ['for', 'over', 'when', 'nodes', 'layer'], sh, at, 'a for entry');
  const v = raw.for;
  if (typeof v !== 'string' || !VAR_NAME.test(v) || ctx.vars.has(v)) {
    sh.add(`${at}.for: a new loop variable name (lower-case letters, digits, _)`);
    return undefined;
  }
  if (ctx.forDepth >= DIAGRAM_LIMITS.forNesting) {
    sh.add(`${at}: \`for\` is nested more than ${DIAGRAM_LIMITS.forNesting} deep`);
    return undefined;
  }
  let over: Extract<Entry, { kind: 'for' }>['over'] | undefined;
  let times = 1;
  let cls: Cls = 'lit';
  const o = raw.over;
  if (Array.isArray(o)) {
    const ok =
      o.length >= 1 &&
      o.length <= DIAGRAM_LIMITS.forIterations &&
      o.every((x) => x === null || ['number', 'string', 'boolean'].includes(typeof x));
    if (!ok)
      sh.add(
        `${at}.over: a list of 1 to ${DIAGRAM_LIMITS.forIterations} numbers, strings or booleans`,
      );
    else {
      over = { list: o as Value[] };
      times = o.length;
    }
  } else if (isObj(o) && Object.keys(o).every((k) => k === 'count' || k === 'max')) {
    if (typeof o.count === 'number') {
      if (
        Number.isInteger(o.count) &&
        o.count >= 1 &&
        o.count <= DIAGRAM_LIMITS.forIterations &&
        o.max === undefined
      ) {
        over = { count: { k: 'lit', v: o.count, cls: 'lit' }, max: o.count };
        times = o.count;
      } else
        sh.add(
          `${at}.over.count: a whole number from 1 to ${DIAGRAM_LIMITS.forIterations} (no \`max\` with a literal)`,
        );
    } else {
      const max = o.max;
      if (
        typeof max !== 'number' ||
        !Number.isInteger(max) ||
        max < 1 ||
        max > DIAGRAM_LIMITS.forIterations
      )
        sh.add(
          `${at}.over.max: the most iterations, a whole number from 1 to ${DIAGRAM_LIMITS.forIterations}`,
        );
      const count = compileExpr(o.count, scopeOf(sh, ctx, `${at}.over.count`));
      cls = count.cls;
      if (
        typeof max === 'number' &&
        Number.isInteger(max) &&
        max >= 1 &&
        max <= DIAGRAM_LIMITS.forIterations
      ) {
        over = { count, max };
        times = max;
      }
    }
  } else sh.add(`${at}.over: a literal list, or { count, max }`);
  const when = raw.when === undefined ? undefined : field(raw.when, sh, ctx, `${at}.when`, 'plain');
  const vars = new Map(ctx.vars).set(v, { cls });
  if (!Array.isArray(raw.nodes)) {
    sh.add(`${at}.nodes: a list of entries`);
    return undefined;
  }
  const layer =
    typeof raw.layer === 'string' && LAYERS.includes(raw.layer)
      ? (raw.layer as LayerName)
      : ctx.layer;
  if (raw.layer !== undefined && layer !== raw.layer)
    sh.add(`${at}.layer: one of the 25 layer names`);
  const kids = compileList(raw.nodes, sh, {
    ...ctx,
    at: `${at}.nodes`,
    layer,
    vars,
    loops: [...ctx.loops, v],
    tainted: ctx.tainted || cls === 'computed',
    forDepth: ctx.forDepth + 1,
    depth: ctx.depth + 1,
  });
  if (!over) return undefined;
  return {
    entry: { kind: 'for', ...(when && { when }), v, over, nodes: kids.entries },
    weight: times * kids.weight,
  };
}

function compileList(raw: unknown[], sh: Shared, ctx: Ctx): { entries: Entry[]; weight: number } {
  const entries: Entry[] = [];
  let weight = 0;
  if (ctx.depth > DIAGRAM_LIMITS.templateDepth) {
    sh.add(`${ctx.at}: nested deeper than ${DIAGRAM_LIMITS.templateDepth} (g and for)`);
    return { entries, weight };
  }
  raw.forEach((r, i) => {
    const at = `${ctx.at}[${i}]`;
    if (++sh.entries.n > DIAGRAM_LIMITS.entries) {
      if (sh.entries.n === DIAGRAM_LIMITS.entries + 1)
        sh.add(`more than ${DIAGRAM_LIMITS.entries} template entries`);
      return;
    }
    if (!isObj(r)) {
      sh.add(`${at}: an entry is a table (a node, or a \`for\`)`);
      return;
    }
    const c = Object.hasOwn(r, 'for')
      ? compileFor(r, sh, { ...ctx, at })
      : compileNode(r, sh, { ...ctx, at });
    if (c) {
      entries.push(c.entry);
      weight += c.weight;
    }
  });
  return { entries, weight };
}

// ---- the pack -------------------------------------------------------------------------------------------------------------------

function readOptions(raw: unknown, add: (m: string) => void): Record<string, DiagramOption> {
  const out: Record<string, DiagramOption> = {};
  if (raw === undefined) return out;
  if (!isObj(raw) || Object.keys(raw).length > DIAGRAM_LIMITS.options) {
    add(`options: a table of at most ${DIAGRAM_LIMITS.options} options`);
    return out;
  }
  for (const [name, row] of Object.entries(raw)) {
    const at = `options.${name}`;
    if (!VAR_NAME.test(name) || name === 'density' || RESERVED.has(name)) {
      add(`${at}: an option name is lower-case letters, digits and _ (and not \`density\`)`);
      continue;
    }
    const values = isObj(row) ? row.values : undefined;
    const def = isObj(row) ? row.default : undefined;
    if (
      !isObj(row) ||
      Object.keys(row).some((k) => k !== 'values' && k !== 'default') ||
      !Array.isArray(values) ||
      values.length < 2 ||
      values.length > DIAGRAM_LIMITS.optionValues ||
      !values.every((v) => typeof v === 'string' && OPTION_VALUE.test(v)) ||
      new Set(values).size !== values.length ||
      typeof def !== 'string' ||
      !values.includes(def)
    ) {
      add(
        `${at}: { values: 2 to ${DIAGRAM_LIMITS.optionValues} distinct words, default: one of them }`,
      );
      continue;
    }
    out[name] = { values: values as string[], default: def };
  }
  return out;
}

function readTables(
  raw: unknown,
  taken: ReadonlySet<string>,
  add: (m: string) => void,
): Record<string, Value> {
  const out: Record<string, Value> = {};
  if (raw === undefined) return out;
  if (!isObj(raw) || Object.keys(raw).length > DIAGRAM_LIMITS.tables) {
    add(`tables: a table of at most ${DIAGRAM_LIMITS.tables} named literals`);
    return out;
  }
  for (const [name, v] of Object.entries(raw)) {
    if (!VAR_NAME.test(name) || name === 'density' || RESERVED.has(name) || taken.has(name)) {
      add(
        `tables.${name}: a new name (lower-case letters, digits, _; not an option or \`density\`)`,
      );
      continue;
    }
    const bad = literalProblem(v, 0, { n: 0 });
    if (bad) add(`tables.${name}: ${bad}`);
    else out[name] = v as Value;
  }
  return out;
}

export function parseChartDiagram(
  files: Readonly<Record<string, unknown>>,
  options: ParseOptions = {},
): ParseResult {
  const problems: DataProblem[] = [];
  let diagramFile = '';
  let diagramDoc: unknown;
  let artDoc: unknown;
  let artFile = '';
  const samples: { file: string; name: string; value: unknown }[] = [];
  for (const file of Object.keys(files).sort()) {
    const base = file.split('/').pop() ?? file;
    if (/(?:^|\/)samples\/[^/]+\.json$/.test(file)) {
      samples.push({ file, name: base.replace(/\.json$/, ''), value: files[file] });
    } else if (/^diagram\.(?:ya?ml|json)$/.test(base)) {
      if (diagramFile) problems.push({ file, message: 'Two diagram files.' });
      else [diagramFile, diagramDoc] = [file, files[file]];
    } else if (/^art\.(?:ya?ml|json)$/.test(base)) {
      if (artFile) problems.push({ file, message: 'Two art files.' });
      else [artFile, artDoc] = [file, files[file]];
    } else
      problems.push({
        file,
        message: `A chart-diagram pack has diagram.yaml, art.yaml and samples/<name>.json only; \`${base}\` is not one of them.`,
      });
  }
  if (!diagramFile) {
    problems.push({ file: '', message: 'A chart-diagram pack needs a diagram.yaml.' });
    return { pack: null, problems };
  }
  const here = (file: string) => (message: string) => problems.push({ file, message });
  const add = here(diagramFile);

  // art
  let art: DiagramPack['art'] = {};
  let artBytes = 0;
  let artSegments = 0;
  if (artFile) {
    const r = parseDiagramArt(artDoc);
    r.problems.forEach(here(artFile));
    art = r.art;
    artBytes = r.bytes;
    artSegments = r.segments;
  }

  const doc = diagramDoc;
  if (!isObj(doc)) {
    add('diagram.yaml must be a mapping.');
    return { pack: null, problems };
  }
  if (hasForbiddenKey(doc)) {
    add(
      'diagram.yaml uses a reserved key (__proto__, constructor or prototype), or is far too large (over 200000 values).',
    );
    return { pack: null, problems };
  }
  for (const k of Object.keys(doc))
    if (!TOP_KEYS.includes(k))
      add(
        `unknown top-level key \`${k}\`${ADDRESS_FIELDS.has(k) ? ' (a diagram has no field that takes an address or an image)' : ''}; a newer pack on an older build is refused, not half-read`,
      );
  if (doc.schema !== DIAGRAM_SCHEMA) add(`\`schema\` must be ${DIAGRAM_SCHEMA}`);
  const kind = doc.kind;
  if (typeof kind !== 'string' || !KIND.test(kind))
    add(
      "`kind` is the diagram's name in the kind id (pack:<id>/<kind>): lower-case letters, digits, hyphens",
    );
  if (
    typeof kind === 'string' &&
    KIND.test(kind) &&
    options.packId !== undefined &&
    !isPackKind(`pack:${options.packId}/${kind}`)
  )
    add(
      `the kind id \`pack:${options.packId.slice(0, 80)}/${kind}\` is not a valid kind id (at most 64 characters in all, ADR-0132): shorten the pack id or the \`kind\``,
    );
  const name = i18nText(doc.name, 120);
  if (name === undefined)
    add('`name` is one plain line, or a table of locale -> line (at most 20)');
  const description = doc.description === undefined ? undefined : i18nText(doc.description, 300);
  if (doc.description !== undefined && description === undefined)
    add('`description` is one plain line of at most 300 characters, or a table of locale -> line');
  const provider = doc.provider;
  if (!(DIAGRAM_PROVIDERS as readonly unknown[]).includes(provider))
    add(`\`provider\` is one of the chart providers (${DIAGRAM_PROVIDERS.join(', ')})`);
  let providerVersion = '';
  const req = doc.requires;
  if (
    !isObj(req) ||
    Object.keys(req).some((k) => k !== 'provider_version') ||
    typeof req.provider_version !== 'string' ||
    !/^[0-9A-Za-z.+-]{1,20}$/.test(req.provider_version)
  )
    add('`requires` is { provider_version: "1" }');
  else providerVersion = req.provider_version;
  if (!(DIAGRAM_FAMILIES as readonly unknown[]).includes(doc.family))
    add(`\`family\` is one of ${DIAGRAM_FAMILIES.join(', ')} (a pack cannot make a family)`);
  const cv = doc.canvas;
  let canvas = { w: 0, h: 0 };
  if (
    !isObj(cv) ||
    Object.keys(cv).some((k) => k !== 'w' && k !== 'h') ||
    ![cv.w, cv.h].every((n) => typeof n === 'number' && n >= 50 && n <= 2000)
  )
    add('`canvas` is { w, h }, each from 50 to 2000');
  else canvas = { w: cv.w as number, h: cv.h as number };

  // reads
  const reads: string[][] = [];
  if (!Array.isArray(doc.reads) || doc.reads.length < 1 || doc.reads.length > DIAGRAM_LIMITS.reads)
    add(
      `\`reads\` is a list of 1 to ${DIAGRAM_LIMITS.reads} pointer patterns (the only fields the template can read)`,
    );
  else
    doc.reads.forEach((r, i) => {
      const p = readsPattern(r);
      if (typeof p === 'string') add(`reads[${i}]: ${p}`);
      else reads.push(p);
    });
  if (typeof doc.reads_place !== 'boolean')
    add('`reads_place` is true or false (it must be written)');
  const readsPlace = doc.reads_place === true;
  if (
    DIAGRAM_PROVIDERS.includes(provider as DiagramProvider) &&
    !readsPlace &&
    derivedReadsPlace(provider as DiagramProvider, reads)
  )
    add('`reads` can reach a field that depends on the birth place: declare `reads_place: true`');

  const opts = readOptions(doc.options, add);
  const tables = readTables(doc.tables, new Set(Object.keys(opts)), add);
  const credits = readCredits(doc.credits, { art: Object.keys(art).length > 0 }, add, options);

  // table twin
  const tb = doc.table;
  let table = { caption: '', columns: [] as string[] };
  if (
    !isObj(tb) ||
    Object.keys(tb).some((k) => k !== 'caption' && k !== 'columns') ||
    i18nText(tb.caption, 120) === undefined ||
    typeof tb.caption !== 'string' ||
    !Array.isArray(tb.columns) ||
    tb.columns.length < 1 ||
    tb.columns.length > DIAGRAM_LIMITS.tableColumns ||
    !tb.columns.every((c) => typeof c === 'string' && i18nText(c, 60) !== undefined)
  )
    add(
      `\`table\` is { caption: text, columns: 1 to ${DIAGRAM_LIMITS.tableColumns} column names }: the table twin every picture needs`,
    );
  else table = { caption: tb.caption, columns: tb.columns as string[] };

  // nodes
  const sh: Shared = {
    add,
    reads,
    readsPlace,
    options: opts,
    columns: table.columns.length,
    art,
    artRefs: new Set(),
    canvasMax: Math.max(canvas.w, canvas.h, 1),
    entries: { n: 0 },
    expr: { n: 0 },
    pathBytes: { n: artBytes },
    pathSegments: { n: artSegments },
  };
  const vars = new Map<string, Var>([['density', { cls: 'lit' }]]);
  for (const o of [...Object.keys(opts), ...Object.keys(tables)]) vars.set(o, { cls: 'lit' });
  let entries: Entry[] = [];
  if (!Array.isArray(doc.nodes) || doc.nodes.length === 0)
    add('`nodes` is a list of at least one entry');
  else {
    const r = compileList(doc.nodes, sh, {
      at: 'nodes',
      vars,
      loops: [],
      tainted: false,
      forDepth: 0,
      depth: 1,
    });
    entries = r.entries;
    if (r.weight > DIAGRAM_LIMITS.nodes)
      add(
        `the template can draw ${r.weight} nodes; at most ${DIAGRAM_LIMITS.nodes} (the loops' declared maxima count)`,
      );
  }
  if (sh.pathBytes.n > ART_LIMITS.bytesPerPack)
    add(
      `${sh.pathBytes.n} bytes of path data in all; at most ${ART_LIMITS.bytesPerPack} for a pack`,
    );
  if (sh.pathSegments.n > ART_LIMITS.segmentsPerPack)
    add(
      `${sh.pathSegments.n} path segments in all; at most ${ART_LIMITS.segmentsPerPack} for a pack`,
    );

  // samples
  const sampleMap: Record<string, unknown> = {};
  if (samples.length > DIAGRAM_LIMITS.samples)
    add(`${samples.length} samples; at most ${DIAGRAM_LIMITS.samples}`);
  for (const s of samples.slice(0, DIAGRAM_LIMITS.samples)) {
    const bad = (m: string) => here(s.file)(m);
    if (!isObj(s.value)) bad('A sample is a JSON object (a payload of the provider).');
    else if (hasForbiddenKey(s.value))
      bad('A sample uses a reserved key (__proto__, constructor or prototype).');
    else if (JSON.stringify(s.value).length > DIAGRAM_LIMITS.sampleBytes)
      bad(`A sample is longer than ${DIAGRAM_LIMITS.sampleBytes} bytes.`);
    else sampleMap[s.name] = s.value;
  }

  // The whole file is judged first: a pack with any finding yields no compiled pack (the loader refuses, never half-reads).
  if (problems.length > 0) return { pack: null, problems };
  const pack: DiagramPack = {
    kind: kind as string,
    name: name as I18nText,
    ...(description !== undefined && { description }),
    provider: provider as DiagramProvider,
    providerVersion,
    reads,
    readsPlace,
    family: doc.family as DiagramFamily,
    canvas,
    options: opts,
    tables,
    credits,
    table,
    entries,
    art,
    samples: sampleMap,
  };
  if (
    diagramCreditLine({ id: 'x', version: '0.0.0' }, credits).length + 40 >
    DIAGRAM_LIMITS.creditLineLength
  )
    add(
      `the credit line the credits make is longer than ${DIAGRAM_LIMITS.creditLineLength} characters`,
    );
  if (options.samples !== false) {
    for (const s of samples.slice(0, DIAGRAM_LIMITS.samples)) {
      // every density with the default options, and every other option value at the default density
      const runs: { options: Record<string, string>; density: Density }[] = (
        ['glyphs', 'labelled', 'full'] as const
      ).map((density) => ({ options: {}, density }));
      for (const [o, row] of Object.entries(opts))
        for (const v of row.values)
          if (v !== row.default) runs.push({ options: { [o]: v }, density: 'labelled' });
      for (const run of runs) {
        try {
          const r = evaluateDiagram(pack, s.value, { ...run, language: 'en' });
          sceneToSvg(r.scene, { mode: 'file', theme: 'light' });
        } catch (e) {
          const code =
            e instanceof Error && 'code' in e ? String((e as { code: unknown }).code) : 'error';
          problems.push({
            file: s.file,
            message: `The pack cannot draw this sample with ${JSON.stringify(run)}: ${code} (${e instanceof Error ? e.message : 'unknown'}).`,
          });
          break;
        }
      }
    }
  }
  return { pack: problems.length ? null : pack, problems };
}

/** The problems only: the loader's call (`checkMethod` for `adapter: chart-diagram`), like `chartStyleProblems`. */
export const chartDiagramProblems = (
  files: Readonly<Record<string, unknown>>,
  options: ParseOptions = {},
): DataProblem[] => parseChartDiagram(files, options).problems;
