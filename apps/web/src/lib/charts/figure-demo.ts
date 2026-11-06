// A small scene for the tests of the interactive picture (tests only): three cells, a star in the first, a line joining two.
import { makeScene, type Scene } from '@seshatlas/core/chartviz';

const text = (key: string, links?: string[]) =>
  ({
    type: 'text',
    key,
    text: key,
    x: 0,
    y: 0,
    size: 10,
    tone: 'ink',
    anchor: 'start',
    script: 'latin',
    ...(links ? { links } : {}),
  }) as const;
const frame = (key: string, x: number) =>
  ({
    type: 'rect',
    key: `${key}.frame`,
    x,
    y: 0,
    w: 100,
    h: 100,
    tone: 'line',
    fill: 'face',
  }) as const;

/** Three cells a, b, c; a and b belong together; a star lives in a; a line joins a and c. */
export const demo = (): Scene =>
  makeScene({
    width: 300,
    height: 100,
    title: 'Demo',
    desc: 'Demo scene',
    density: 'labelled',
    layers: [
      { name: 'grid', nodes: [frame('p.a', 0), frame('p.b', 100), frame('p.c', 200)] },
      {
        name: 'palaces',
        nodes: [
          { type: 'g', key: 'p.a', role: 'palace', links: ['p.b'], children: [text('p.a.name')] },
          { type: 'g', key: 'p.b', role: 'palace', links: ['p.a'], children: [text('p.b.name')] },
          { type: 'g', key: 'p.c', role: 'palace', children: [text('p.c.name')] },
        ],
      },
      {
        name: 'stars',
        nodes: [
          { type: 'g', key: 's.one', role: 'star', links: ['p.a'], children: [text('s.one.name')] },
          { type: 'g', key: 's.two', role: 'star', links: ['p.c'], children: [text('s.two.name')] },
        ],
      },
      {
        name: 'flying',
        nodes: [
          {
            type: 'g',
            key: 'f.line',
            role: 'flying',
            links: ['p.a', 'p.c'],
            children: [text('f.line.mark')],
          },
        ],
      },
    ],
  });
