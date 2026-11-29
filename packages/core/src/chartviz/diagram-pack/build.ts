// The evaluator of a diagram pack: `buildDiagramScene(pack, payload, options)` is a pure function of its three arguments (no clock, no
// randomness, keys unique and stable, numbers through round2) and returns a scene of the CLOSED model (g, path, line, circle, rect, text;
// the 25 layers; the 23 roles; the 25 tones), so the picture on screen and the file in the export route come from the same scene and
// `sceneToSvg` serialises it like any other. Finite numbers only; division by zero is a typed error; pointers read own properties only.
import { pathDataProblem, transformPathData } from '../path-data.js';
import {
  type CircleNode,
  LAYER_NAMES,
  type Layer,
  type LayerName,
  type LineNode,
  makeScene,
  type PathNode,
  type RectNode,
  type Scene,
  type SceneNode,
  type TextNode,
} from '../scene.js';
import { isTone, type Tone } from '../tones.js';
import { type Env, evalExpr, nameText, textProblem } from './expr.js';
import {
  DIAGRAM_LIMITS,
  type DiagramBuildOptions,
  DiagramError,
  type DiagramPack,
  type DiagramRow,
  type Entry,
  type Expr,
  type ShapeLook,
  type TemplateNode,
  type Tpl,
  type Value,
} from './types.js';

const round2 = (x: number): number => Math.round(x * 100) / 100 + 0;
const CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/;

export type DiagramResult = {
  scene: Scene;
  /** The focusable marks in drawing order (`key` and the text of their table row). */
  marks: { key: string; label: string }[];
  /** The table twin: one row per mark. */
  table: { caption: string; columns: string[]; rows: DiagramRow[] };
};

type State = {
  pack: DiagramPack;
  env: Env;
  layers: Map<LayerName, SceneNode[]>;
  nodes: { n: number };
  marks: { key: string; label: string }[];
  rows: DiagramRow[];
};

// ---- value readers --------------------------------------------------------------------------------------------------------------

const tpl = (t: Tpl, env: Env): string =>
  t.map((p) => (typeof p === 'string' ? p : String(env.vars.get(p.v)))).join('');

function num(v: Value, what: string, min = -1e5, max = 1e5): number {
  if (typeof v !== 'number' || !Number.isFinite(v))
    throw new DiagramError('bad_type', `${what} is not a finite number`);
  if (v < min || v > max) throw new DiagramError('bad_number', `${what} is out of range`);
  return v;
}
function point(v: Value, what: string): { x: number; y: number } {
  if (!Array.isArray(v) || v.length !== 2)
    throw new DiagramError('bad_type', `${what} is not a point`);
  return { x: num(v[0] as Value, what), y: num(v[1] as Value, what) };
}
function toneOf(v: Value, what: string): Tone {
  if (typeof v !== 'string' || !isTone(v))
    throw new DiagramError('bad_type', `${what} is not a tone`);
  return v;
}
function textOf(v: Value, what: string): string {
  if (typeof v !== 'string') throw new DiagramError('bad_type', `${what} is not text`);
  const bad = textProblem(v);
  if (bad) throw new DiagramError('bad_text', `${what} is ${bad}`);
  return v;
}

// ---- nodes ----------------------------------------------------------------------------------------------------------------------

function ev(e: Expr, st: State): Value {
  return evalExpr(e, st.env);
}

function count(st: State, n = 1): void {
  st.nodes.n += n;
  if (st.nodes.n > DIAGRAM_LIMITS.nodes)
    throw new DiagramError('too_many_nodes', `a pack draws at most ${DIAGRAM_LIMITS.nodes} nodes`);
}

/** The fields every node carries: key, role, the mark's label and the term. */
function common(t: TemplateNode, st: State) {
  const key = tpl(t.key, st.env);
  const label = t.mark ? textOf(ev(t.mark.label, st), 'a mark label') : undefined;
  const term = t.term ? tpl(t.term, st.env) : undefined;
  if (t.mark) {
    const cells = t.mark.row.map((c) => textOf(ev(c, st), 'a table cell'));
    st.marks.push({ key, label: label as string });
    st.rows.push({ key, label: label as string, cells });
  }
  return {
    key,
    ...(t.role && { role: t.role }),
    ...(label !== undefined && { label }),
    ...(term !== undefined && { term }),
  };
}

function look(t: ShapeLook, st: State) {
  const width = t.width ? num(ev(t.width, st), 'a width', 0, 100) : undefined;
  if (width !== undefined && !(width > 0))
    throw new DiagramError('bad_number', 'a width is not above 0');
  return {
    tone: toneOf(ev(t.tone, st), 'a tone'),
    ...(t.fill && { fill: toneOf(ev(t.fill, st), 'a fill') }),
    ...(width !== undefined && { width: round2(width) }),
    ...(t.dash && { dash: [...t.dash] }),
    ...(t.cap && { cap: t.cap }),
  };
}

function build(t: TemplateNode, st: State): SceneNode {
  count(st);
  const c = common(t, st);
  switch (t.type) {
    case 'g': {
      const children: SceneNode[] = [];
      run(t.nodes, st, children);
      return { type: 'g', ...c, children };
    }
    case 'circle': {
      const p = point(ev(t.at, st), 'a centre');
      const r = num(ev(t.r, st), 'a radius', 0);
      const n: CircleNode = {
        type: 'circle',
        ...c,
        cx: round2(p.x),
        cy: round2(p.y),
        r: round2(r),
        ...look(t, st),
      };
      return n;
    }
    case 'rect': {
      const p = point(ev(t.at, st), 'a corner');
      const n: RectNode = {
        type: 'rect',
        ...c,
        x: round2(p.x),
        y: round2(p.y),
        w: round2(num(ev(t.w, st), 'a width', 0)),
        h: round2(num(ev(t.h, st), 'a height', 0)),
        ...look(t, st),
      };
      return n;
    }
    case 'line': {
      const a = point(ev(t.from, st), 'a line start');
      const b = point(ev(t.to, st), 'a line end');
      const n: LineNode = {
        type: 'line',
        ...c,
        x1: round2(a.x),
        y1: round2(a.y),
        x2: round2(b.x),
        y2: round2(b.y),
        ...look(t, st),
      };
      return n;
    }
    case 'text': {
      const p = point(ev(t.at, st), 'a text position');
      const text = textOf(ev(t.text, st), 'a text');
      const n: TextNode = {
        type: 'text',
        ...c,
        x: round2(p.x),
        y: round2(p.y),
        ...(t.dy && { dy: round2(num(ev(t.dy, st), 'a text shift')) }),
        text,
        size: round2(num(ev(t.size, st), 'a text size', 0.01, 1000)),
        anchor: t.anchor,
        tone: toneOf(ev(t.tone, st), 'a text tone'),
        ...(t.halo && { halo: toneOf(ev(t.halo, st), 'a halo') }),
        ...(t.weight && { weight: t.weight }),
        ...(t.rotate && { rotate: round2(num(ev(t.rotate, st), 'a rotation')) }),
        script: CJK.test(text) ? 'cjk' : 'latin',
      };
      return n;
    }
    case 'path': {
      if ('art' in t) {
        const item = st.pack.art[t.art];
        if (!item) throw new DiagramError('no_art', 'the pack names art it does not hold');
        const at = point(ev(t.at, st), 'art position');
        const size = num(ev(t.size, st), 'art size', 0.01, 1000);
        const s = size / item.box[0];
        const dx = at.x - size / 2;
        const dy = at.y - (item.box[1] * s) / 2;
        const children: SceneNode[] = item.paths.map((p, i) => {
          const d = transformPathData(p.d, s, dx, dy);
          if (pathDataProblem(d) !== null)
            throw new DiagramError('bad_number', 'art path is not valid');
          const width = Math.min(
            100,
            Math.max(0.05, round2((p.width ?? (p.stroke ? 1 : 0.25)) * s)),
          );
          const child: PathNode = {
            type: 'path',
            key: `${c.key}.${i}`,
            d,
            tone: (p.stroke ?? p.fill) as Tone,
            ...(p.fill && { fill: p.fill }),
            width,
            ...(p.stroke && { cap: 'round' as const }),
          };
          return child;
        });
        count(st, children.length);
        return { type: 'g', ...c, children };
      }
      const s = t.scale ? num(ev(t.scale, st), 'a path scale', 0.001, 1000) : 1;
      const at = t.at ? point(ev(t.at, st), 'a path position') : { x: 0, y: 0 };
      const d = transformPathData(t.d, s, at.x, at.y);
      if (pathDataProblem(d) !== null)
        throw new DiagramError('bad_number', 'a path is not valid once placed');
      const n: PathNode = { type: 'path', ...c, d, ...look(t, st) };
      return n;
    }
  }
}

/** Expands entries in order. Inside a `g` the nodes go to its children; otherwise each goes to the list of its layer. */
function run(entries: readonly Entry[], st: State, into: SceneNode[] | null): void {
  for (const e of entries) {
    if (e.when) {
      const w = ev(e.when, st);
      if (typeof w !== 'boolean')
        throw new DiagramError('bad_type', 'a `when` is not true or false');
      if (!w) continue;
    }
    if (e.kind === 'node') {
      const n = build(e.node, st);
      if (into) into.push(n);
      else {
        const list = st.layers.get(e.node.layer) ?? [];
        list.push(n);
        st.layers.set(e.node.layer, list);
      }
      continue;
    }
    let items: Value[];
    if ('list' in e.over) items = e.over.list;
    else {
      const n = ev(e.over.count, st);
      if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > e.over.max)
        throw new DiagramError(
          'bad_count',
          `a repeat count is not a whole number from 0 to ${e.over.max}`,
        );
      items = Array.from({ length: n }, (_, i) => i);
    }
    for (const item of items) {
      st.env.vars.set(e.v, item);
      run(e.nodes, st, into);
    }
    st.env.vars.delete(e.v);
  }
}

// ---- the picture ----------------------------------------------------------------------------------------------------------------

/** The paper: the engine's own, so the credit footer of a saved file always lands on a background (a pack may not draw one). */
const paper = (w: number, h: number): SceneNode => ({
  type: 'rect',
  key: 'diagram.paper',
  role: 'background',
  x: 0,
  y: 0,
  w,
  h,
  tone: 'paper',
  fill: 'paper',
  width: 1,
});

export function evaluateDiagram(
  pack: DiagramPack,
  payload: unknown,
  options: DiagramBuildOptions = {},
): DiagramResult {
  if (options.providerVersion !== undefined && options.providerVersion !== pack.providerVersion)
    throw new DiagramError('incompatible', 'the payload is from another version of the provider');
  const vars = new Map<string, Value>();
  const given = options.options ?? {};
  for (const k of Object.keys(given))
    if (!Object.hasOwn(pack.options, k))
      throw new DiagramError('bad_option', 'the pack has no such option');
  for (const [name, o] of Object.entries(pack.options)) {
    const v = Object.hasOwn(given, name) ? given[name] : o.default;
    if (typeof v !== 'string' || !o.values.includes(v))
      throw new DiagramError('bad_option', `an option value is not one the pack declares`);
    vars.set(name, v);
  }
  for (const [name, t] of Object.entries(pack.tables)) vars.set(name, t);
  const density = options.density ?? 'labelled';
  vars.set('density', density);
  const language = options.language ?? 'en';
  const st: State = {
    pack,
    env: { payload, vars, language, evals: { n: 0 } },
    layers: new Map(),
    nodes: { n: 0 },
    marks: [],
    rows: [],
  };
  run(pack.entries, st, null);
  const layers: Layer[] = LAYER_NAMES.flatMap((name): Layer[] => {
    const nodes = [
      ...(name === 'background' ? [paper(pack.canvas.w, pack.canvas.h)] : []),
      ...(st.layers.get(name) ?? []),
    ];
    return nodes.length ? [{ name, nodes }] : [];
  });
  const title = nameText(pack.name, language) ?? 'Diagram';
  const desc = (pack.description && nameText(pack.description, language)) || pack.table.caption;
  const scene = makeScene({
    width: pack.canvas.w,
    height: pack.canvas.h,
    title,
    desc,
    density,
    layers,
  });
  return {
    scene,
    marks: st.marks,
    table: { caption: pack.table.caption, columns: pack.table.columns, rows: st.rows },
  };
}

export const buildDiagramScene = (
  pack: DiagramPack,
  payload: unknown,
  options: DiagramBuildOptions = {},
): Scene => evaluateDiagram(pack, payload, options).scene;
