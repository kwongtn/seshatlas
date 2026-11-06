import { describe, expect, it } from 'vitest';
import { makeScene, SceneError, type SceneNode, sceneKeys } from './scene.js';
import { MAX_BYTES, MAX_NODES, sceneToSvg } from './svg.js';

const nodes = (): SceneNode[] => [
  { type: 'rect', key: 't.bg', x: 0, y: 0, w: 100, h: 100, tone: 'paper', fill: 'paper' },
  {
    type: 'line',
    key: 't.line',
    x1: 1.234,
    y1: 2.005,
    x2: 3,
    y2: -0.001,
    tone: 'ink',
    width: 1.5,
    dash: [6, 4],
  },
  {
    type: 'circle',
    key: 't.circle',
    cx: 50,
    cy: 50,
    r: 10,
    tone: 'aspect.trine',
    width: 2,
    cap: 'round',
  },
  { type: 'path', key: 't.path', d: 'M1 1L5 5Z', tone: 'ink', fill: 'face' },
  {
    type: 'g',
    key: 't.g',
    children: [
      {
        type: 'text',
        key: 't.text',
        text: 'Sun & <Moon>',
        x: 10,
        y: 20,
        dy: 4.2,
        size: 12,
        anchor: 'end',
        weight: 'bold',
        rotate: -30.555,
        tone: 'ink',
        halo: 'face',
        script: 'latin',
      },
    ],
  },
];
const scene = (over: { title?: string; desc?: string; nodes?: SceneNode[] } = {}) =>
  makeScene({
    width: 100,
    height: 100,
    title: over.title ?? 'A title',
    desc: over.desc ?? 'A description',
    density: 'labelled',
    layers: [{ name: 'signs', nodes: over.nodes ?? nodes() }],
  });
const file = (s = scene(), theme: 'light' | 'dark' | 'print' = 'light') =>
  sceneToSvg(s, { mode: 'file', theme });
const code = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e instanceof SceneError ? e.code : `other: ${e}`;
  }
  return null;
};

describe('sceneToSvg', () => {
  it('leaves a hidden layer out of the file, and out of the node count', () => {
    const s = scene();
    const hidden = makeScene({
      ...s,
      layers: [
        ...s.layers,
        {
          name: 'houses',
          hidden: true,
          nodes: [{ type: 'rect', key: 'h', x: 0, y: 0, w: 5, h: 5, tone: 'ink' }],
        },
      ],
    });
    expect(file(hidden)).not.toContain('id="houses"');
    expect(file(hidden)).not.toContain('width="5"');
    expect(file(hidden)).toContain('id="signs"');
    expect(sceneKeys(hidden)).toContain('h');
  });

  it('prints one svg with xmlns, viewBox, title, desc, a layer group and literal colours', () => {
    const svg = file();
    expect(
      svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img"'),
    ).toBe(true);
    expect(svg).toMatch(
      /<title id="s[0-9a-f]{8}-title">A title<\/title>\n<desc id="s[0-9a-f]{8}-desc">A description<\/desc>/,
    );
    expect(svg).toContain('<g id="signs">');
    expect(svg.endsWith('</g>\n</svg>\n')).toBe(true);
    // Rounded to 2 decimals, -0 gone, groups transparent, one text element, rotation about its own point.
    expect(svg).toContain(
      '<line x1="1.23" y1="2.01" x2="3" y2="0" fill="none" stroke="#2a2420" stroke-width="1.5" stroke-dasharray="6 4"/>',
    );
    expect(svg).toContain('transform="rotate(-30.55 10 20)"');
    expect(svg).toContain('>Sun &amp; &lt;Moon&gt;</text>');
    expect(svg).not.toContain('<g id="t.g"');
    expect(file(scene(), 'dark')).toContain('stroke="#ede4d4"');
    expect(file(scene(), 'print')).toContain('stroke="#000000"');
  });

  it('gives the same bytes for the same scene, and the same id for the same keys', () => {
    expect(file(scene())).toBe(file(scene()));
    expect(scene().id).toBe(scene().id);
    expect(scene().id).not.toBe(scene({ nodes: nodes().slice(1) }).id);
    expect(sceneKeys(scene())).toEqual(['t.bg', 't.line', 't.circle', 't.path', 't.g', 't.text']);
  });

  it('escapes & < > " \' in the title, the description and every text', () => {
    const hostile = `</title><script>alert("x&y")</script>'`;
    const svg = file(scene({ title: hostile, desc: hostile }));
    expect(svg).not.toContain('<script');
    expect(svg).toContain(
      '&lt;/title&gt;&lt;script&gt;alert(&quot;x&amp;y&quot;)&lt;/script&gt;&#39;',
    );
    expect(svg.match(/<\/title>/g)).toHaveLength(1);
  });

  it('refuses control and bidirectional characters, lone surrogates and noncharacters', () => {
    for (const bad of [
      'a\u0000b',
      'a\nb',
      'a‮b',
      'a⁦b',
      'a‏b',
      'a؜b',
      'a b',
      'a﻿b',
      'a\ud800b',
      'a\udc00b',
      'a￿b',
      'a\u0085b',
    ])
      expect(
        code(() => file(scene({ title: bad }))),
        JSON.stringify(bad),
      ).toBe('bad_text');
    const t = nodes();
    t.push({
      type: 'text',
      key: 't.bad',
      text: 'x‮y',
      x: 0,
      y: 0,
      size: 10,
      anchor: 'start',
      tone: 'ink',
      script: 'latin',
    });
    expect(code(() => file(scene({ nodes: t })))).toBe('bad_text');
    expect(file(scene({ title: 'Mercury ☿ 水星 \u{1F52E}' }))).toContain(
      'Mercury ☿ 水星 \u{1F52E}',
    );
  });

  it('refuses a 10 MB text before it is copied, and keeps every refusal free of the content', () => {
    const big = 'x'.repeat(10 * 1024 * 1024);
    let message = '';
    try {
      file(scene({ title: big }));
    } catch (e) {
      message = (e as Error).message;
      expect((e as SceneError).code).toBe('too_large');
    }
    expect(message.length).toBeLessThan(100);
    expect(code(() => file(scene({ desc: big })))).toBe('too_large');
  });

  it('limits the scene to 5,000 nodes and the file to 2 MB', () => {
    const many = (n: number, text = ''): SceneNode[] =>
      Array.from(
        { length: n },
        (_, i): SceneNode =>
          text
            ? {
                type: 'text',
                key: `n${i}`,
                text,
                x: 0,
                y: 0,
                size: 10,
                anchor: 'start',
                tone: 'ink',
                script: 'latin',
              }
            : { type: 'circle', key: `n${i}`, cx: 0, cy: 0, r: 1, tone: 'ink' },
      );
    expect(code(() => file(scene({ nodes: many(MAX_NODES - 1) })))).toBeNull();
    expect(code(() => file(scene({ nodes: many(MAX_NODES) })))).toBe('too_many_nodes');
    const heavy = scene({ nodes: many(4200, 'a'.repeat(500)) });
    expect(4200 * 500).toBeGreaterThan(MAX_BYTES);
    expect(code(() => file(heavy))).toBe('too_large');
  });

  it('refuses bad numbers, tones, paths, dashes and duplicate keys', () => {
    const one = (n: SceneNode) => () => file(scene({ nodes: [n] }));
    const circle = { type: 'circle', key: 'c', cx: 0, cy: 0, r: 1, tone: 'ink' } as const;
    expect(code(one({ ...circle, cx: Number.NaN }))).toBe('bad_number');
    expect(code(one({ ...circle, r: Number.POSITIVE_INFINITY }))).toBe('bad_number');
    expect(code(one({ ...circle, tone: 'red' as never }))).toBe('bad_node');
    expect(code(one({ ...circle, dash: [0, 4] }))).toBe('bad_node');
    expect(code(one({ ...circle, width: -1 }))).toBe('bad_node');
    expect(code(one({ type: 'path', key: 'p', d: 'M0 0L1 1 url(#x)', tone: 'ink' }))).toBe(
      'bad_path',
    );
    expect(code(one({ type: 'foreignObject', key: 'f' } as never))).toBe('bad_node');
    expect(code(() => scene({ nodes: [circle, circle] }))).toBe('duplicate_key');
    expect(
      code(() => sceneToSvg({ ...scene(), id: '"><script>' }, { mode: 'file', theme: 'light' })),
    ).toBe('bad_node');
  });
});
