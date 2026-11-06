// The header of an exported picture (ADR-0071): a few lines of plain text above the chart (chart type, options used, as-of
// date; the redacted label and the birth data only where the gates allow). `withHeader` takes a finished scene and returns
// a new one: the chart is moved down, the background grows, a `header` layer is added, and the description also carries the
// header, because a screen reader skips the text drawn inside an image. The builders never see an entity name; the caller
// passes the lines it was allowed to write.
import { makeScene, type Scene, type SceneNode, type TextNode } from './scene.js';
import { translate } from './western-parts.js';

export type HeaderLine = { text: string /** The first line: larger and bold. */; strong?: boolean };

const PAD = 14;
const CJK = /[⺀-鿿豈-﫿＀-￯　-〿]/;
const TOKEN = /[⺀-鿿豈-﫿＀-￯　-〿]|\s+|[^\s⺀-鿿豈-﫿＀-￯　-〿]+/g;

const widthOf = (s: string, size: number) =>
  [...s].reduce((w, c) => w + (CJK.test(c) ? size : size * 0.6), 0);

/** Greedy line breaking: at spaces for Latin text, anywhere between Chinese characters, inside a word only if it is wider than a line. */
export function wrapText(text: string, size: number, max: number): string[] {
  const lines: string[] = [];
  let cur = '';
  const push = () => {
    if (cur.trim()) lines.push(cur.trim());
    cur = '';
  };
  for (const tok of text.match(TOKEN) ?? []) {
    if (widthOf(cur + tok, size) <= max) {
      cur += tok;
      continue;
    }
    push();
    if (/^\s+$/.test(tok)) continue;
    if (widthOf(tok, size) <= max) cur = tok;
    else
      for (const ch of tok) {
        if (widthOf(cur + ch, size) > max) push();
        cur += ch;
      }
  }
  push();
  return lines;
}

/** `scene` with `lines` above it. The scene is not changed. Keys of the new nodes are `export.header.<n>`. */
export function withHeader(scene: Scene, lines: readonly HeaderLine[]): Scene {
  const max = scene.width - 2 * PAD;
  const nodes: TextNode[] = [];
  let y = 10;
  for (const line of lines) {
    const size = line.strong ? 13 : 10.5;
    const step = Math.round(size * 1.45 * 100) / 100;
    for (const piece of wrapText(line.text, size, max)) {
      y += step;
      nodes.push({
        type: 'text',
        key: `export.header.${nodes.length}`,
        role: 'summary',
        text: piece,
        x: PAD,
        y: Math.round((y - 0.3 * size) * 100) / 100,
        size,
        anchor: 'start',
        tone: line.strong ? 'ink' : 'muted',
        ...(line.strong ? { weight: 'bold' as const } : {}),
        script: CJK.test(piece) ? 'cjk' : 'latin',
      });
    }
  }
  if (nodes.length === 0) return scene;
  const h = Math.ceil(y + 8);
  const layers = structuredClone(scene.layers);
  for (const layer of layers) {
    // The background rectangle grows to the new height; everything else (the wheel, a note under it) moves down.
    const moving: SceneNode[] = [];
    for (const n of layer.nodes) {
      if (layer.name === 'background' && n.type === 'rect' && n.role === 'background') n.h += h;
      else moving.push(n);
    }
    translate(moving, 0, h);
  }
  const [first, ...rest] = layers;
  const head = first?.name === 'background' ? [first] : [];
  return makeScene({
    width: scene.width,
    height: scene.height + h,
    title: scene.title,
    desc: `${scene.desc} ${lines.map((l) => l.text).join('. ')}.`,
    density: scene.density,
    layers: [...head, { name: 'header', nodes }, ...(head.length ? rest : layers)],
  });
}

/** `scene` with one small line under it, such as the style an export was drawn in (ADR-0075). The scene is not changed. */
export function withFooter(scene: Scene, text: string): Scene {
  const size = 8.5;
  const step = size * 1.45;
  const pieces = wrapText(text, size, scene.width - 2 * PAD);
  if (pieces.length === 0) return scene;
  const h = Math.ceil(pieces.length * step + 10);
  const layers = structuredClone(scene.layers);
  // The paper rectangle grows to the new height; the picture stays where it is.
  for (const layer of layers)
    for (const n of layer.nodes)
      if (layer.name === 'background' && n.type === 'rect' && n.role === 'background') n.h += h;
  const nodes: TextNode[] = pieces.map((piece, i) => ({
    type: 'text',
    key: `export.footer.${i}`,
    role: 'summary',
    text: piece,
    x: PAD,
    y: Math.round((scene.height + 8 + (i + 1) * step - 0.3 * size) * 100) / 100,
    size,
    anchor: 'start',
    tone: 'muted',
    script: CJK.test(piece) ? 'cjk' : 'latin',
  }));
  return makeScene({
    width: scene.width,
    height: scene.height + h,
    title: scene.title,
    desc: `${scene.desc} ${text}.`,
    density: scene.density,
    layers: [...layers, { name: 'footer', nodes }],
  });
}
