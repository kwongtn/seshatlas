import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { parseDiagramArt } from '../packages/core/src/chartviz/diagram-pack/art.js';
import { ART_LIMITS, ART_SCHEMA } from '../packages/core/src/chartviz/diagram-pack/types.js';
import {
  MAX_PATH_BYTES,
  MAX_PATH_SEGMENTS,
  pathDataProblem,
  transformPathData,
} from '../packages/core/src/chartviz/path-data.js';
import { TONES } from '../packages/core/src/chartviz/tones.js';
import {
  convertSvg,
  envHint,
  GENERATOR,
  INPUT_LIMITS,
  LIMITS,
  main,
  PATH_LIMITS,
  parseArgs,
  parseColour,
  renderArt,
  SCHEMA,
  TONES as SCRIPT_TONES,
  slugify,
  // @ts-expect-error plain .mjs without types
} from './diagram-pack-from-svg.mjs';

type Path = { d: string; fill?: string; stroke?: string; width?: number };
type Item = { id: string; box: number[]; source: string; paths: Path[] };
type Res = {
  item?: Item;
  refused?: string[];
  notes: string[];
  fellToDefault?: string[];
  bytes?: number;
  segments?: number;
  sha256?: string;
};

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const svg = (body: string, attrs = 'viewBox="0 0 100 100"') => `<svg ${NS} ${attrs}>${body}</svg>`;
const conv = (text: string | Uint8Array, opts: Record<string, unknown> = {}): Res =>
  convertSvg(text, { name: 'Test Item.svg', ...opts });
const reasonsOf = (text: string, opts: Record<string, unknown> = {}) =>
  conv(text, opts).refused ?? [];
const pathsOf = (body: string, opts: Record<string, unknown> = {}, attrs?: string) => {
  const r = conv(svg(body, attrs), opts);
  if (!r.item) throw new Error(`refused: ${(r.refused ?? []).join('; ')}`);
  return r.item.paths;
};
const dsOf = (body: string, opts: Record<string, unknown> = {}, attrs?: string) =>
  pathsOf(body, opts, attrs).map((p) => p.d);

const dirs: string[] = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'dpfs-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  vi.restoreAllMocks();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
/** Runs `main` with its output captured. */
async function run(argv: string[], env: Record<string, string> = {}, inDocker = false) {
  const out: string[] = [];
  vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => void out.push(a.join(' ')));
  vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => void out.push(a.join(' ')));
  const code = (await main(argv, env, inDocker)) as number;
  vi.restoreAllMocks();
  return { code, text: out.join('\n') };
}
const GOOD = svg(
  '<path d="M10 10L90 10L90 90Z" fill="#336699"/><circle cx="50" cy="50" r="5" stroke="#000"/>',
);

describe('limits and constants', () => {
  it('LIMITS equals ART_LIMITS key for key, and the path and tone lists follow the core', () => {
    expect(LIMITS).toEqual(ART_LIMITS);
    expect(PATH_LIMITS).toEqual({ segments: MAX_PATH_SEGMENTS, bytes: MAX_PATH_BYTES });
    expect(SCRIPT_TONES).toEqual([...TONES]);
    expect(SCHEMA).toBe(ART_SCHEMA);
    expect(INPUT_LIMITS).toEqual({ bytes: 262144, depth: 24, elements: 2000 });
  });
});

describe('the allowlist: every refusal names the thing at fault', () => {
  const DOC = (extra: string) => svg(`${extra}<path d="M0 0L5 5"/>`);
  it.each([
    ['DOCTYPE', `<!DOCTYPE svg>${DOC('')}`, /DOCTYPE/],
    ['DOCTYPE with an ENTITY', `<!DOCTYPE x [<!ENTITY a "b">]>${DOC('')}`, /DOCTYPE/],
    ['a bare ENTITY', `<!ENTITY a "b">${DOC('')}`, /ENTITY/],
    ['CDATA', DOC('<![CDATA[x]]>'), /CDATA/],
    ['a processing instruction', DOC('<?xml-stylesheet href="a"?>'), /processing instructions/],
    ['a late xml declaration', ` <?xml version="1.0"?>${DOC('')}`, /processing instructions/],
    ['a stray <', DOC('<1/>'), /does not start a known construct/],
    ['a < and a space', DOC('< g/>'), /does not start a known construct/],
    ['an unquoted attribute', DOC('<path d=M0 />'), /"d" is not quoted/],
    [
      'a duplicate attribute',
      DOC('<path d="M0 0L1 1" d="M0 0L2 2"/>'),
      /duplicate attribute "d" on <path>/,
    ],
    ['a namespace-prefixed element', DOC('<svg:g/>'), /<svg:g> is refused \(a namespace-prefixed/],
    ['a sodipodi element', DOC('<sodipodi:namedview/>'), /<sodipodi:namedview>/],
    ['an inkscape element', DOC('<inkscape:perspective/>'), /<inkscape:perspective>/],
    ['a named entity', DOC('<title>a&nbsp;b</title>'), /entity reference "&nbsp;"/],
    ['a numeric entity', DOC('<title>&#65;</title>'), /entity reference "&#65;"/],
    ['a bare ampersand', DOC('<title>a & b</title>'), /entity reference "&"/],
    [
      'an entity in an attribute',
      DOC('<path id="a&bogus;" d="M0 0L1 1"/>'),
      /entity reference "&bogus;"/,
    ],
    ['text outside title and desc', DOC('hello'), /text outside <title>/],
    ['an element inside title', DOC('<title><g/></title>'), /<g> inside <title>/],
    ['an element inside a shape', DOC('<path d="M0 0L1 1"><g/></path>'), /<g> inside <path>/],
    ['a nested svg', DOC('<svg/>'), /nested <svg>/],
    ['two roots', `${DOC('')}${DOC('')}`, /more than one root/],
    ['a root that is not svg', `<g ${NS}/>`, /root element must be <svg>/],
    ['a mismatched end tag', `<svg ${NS} viewBox="0 0 9 9"><g></svg>`, /does not match/],
    ['an unclosed element', `<svg ${NS} viewBox="0 0 9 9"><g>`, /<g> is never closed/],
    ['an unclosed comment', DOC('<!-- x'), /comment is never closed/],
    ['an empty file', '', /no <svg> element/],
    ['no viewBox and no size', `<svg ${NS}><path d="M0 0L1 1"/></svg>`, /needs a viewBox/],
    [
      'a bad viewBox',
      svg('<path d="M0 0L1 1"/>', 'viewBox="0 0 0 5"'),
      /viewBox must be four numbers/,
    ],
    [
      'a box over 1000',
      svg('<path d="M0 0L1 1"/>', 'viewBox="0 0 2000 10"'),
      /must be above 0 and at most 1000/,
    ],
    [
      'a wrong namespace',
      `<svg xmlns="http://example.org/x" viewBox="0 0 9 9"><path d="M0 0L1 1"/></svg>`,
      /namespace declaration must be exactly/,
    ],
    [
      'an extra namespace declaration',
      DOC('').replace(
        '<svg ',
        '<svg xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" ',
      ),
      /"xmlns:inkscape" on <svg>/,
    ],
    [
      'preserveAspectRatio none',
      svg('<path d="M0 0L1 1"/>', 'viewBox="0 0 9 9" preserveAspectRatio="none"'),
      /preserveAspectRatio/,
    ],
  ] as [string, string, RegExp][])('refuses %s', (_label, text, re) => {
    const r = conv(text);
    expect(r.refused?.join('\n') ?? '').toMatch(re);
    expect(r.item).toBeUndefined();
  });

  it.each([
    'use',
    'image',
    'text',
    'tspan',
    'defs',
    'symbol',
    'style',
    'script',
    'foreignObject',
    'filter',
    'mask',
    'pattern',
    'marker',
    'linearGradient',
    'radialGradient',
    'animate',
    'animateTransform',
    'set',
    'a',
    'switch',
    'metadata',
    'clipPath',
    'blink',
  ])('refuses the element <%s> by name', (name) => {
    expect(reasonsOf(DOC(`<${name}/>`))).toContainEqual(
      expect.stringContaining(`<${name}> is refused`),
    );
  });

  it.each([
    ['path', 'style="x"'],
    ['path', 'class="x"'],
    ['path', 'fill-rule="evenodd"'],
    ['path', 'clip-rule="evenodd"'],
    ['path', 'opacity="0.5"'],
    ['path', 'fill-opacity="0.5"'],
    ['path', 'stroke-opacity="0.5"'],
    ['path', 'stroke-dasharray="1 2"'],
    ['path', 'stroke-miterlimit="4"'],
    ['path', 'filter="url(#f)"'],
    ['path', 'mask="url(#m)"'],
    ['path', 'clip-path="url(#c)"'],
    ['path', 'href="#a"'],
    ['path', 'xlink:href="#a"'],
    ['path', 'onclick="x"'],
    ['path', 'data-x="1"'],
    ['path', 'unknown="1"'],
    ['path', 'xml:space="preserve"'],
    ['path', 'x="1"'],
    ['rect', 'rx="2"'],
    ['rect', 'ry="2"'],
    ['g', 'stroke-linecap="round"'],
    ['svg', 'x="0"'],
    ['svg', 'fill="#000"'],
  ])('refuses the attribute %s %s by name', (el, attr) => {
    const name = attr.slice(0, attr.indexOf('='));
    const body =
      el === 'svg'
        ? `<path d="M0 0L5 5"/>`
        : el === 'rect'
          ? `<rect width="5" height="5" ${attr}/>`
          : el === 'g'
            ? `<g ${attr}><path d="M0 0L5 5"/></g>`
            : `<path d="M0 0L5 5" ${attr}/>`;
    const text = el === 'svg' ? svg(body, `viewBox="0 0 100 100" ${attr}`) : svg(body);
    expect(reasonsOf(text)).toContainEqual(
      expect.stringContaining(`attribute "${name}" on <${el}>`),
    );
  });

  it('accepts fill-rule nonzero, linecap and linejoin (ignored), id, title, desc and comments', () => {
    const r = conv(
      svg(
        `<!-- a comment --><title>A &amp; B</title><desc>d</desc><g id="a" fill-rule="nonzero"><path id="b" d="M0 0L5 5" stroke="#000" stroke-linecap="round" stroke-linejoin="bevel" fill-rule="nonzero"><title>t</title></path></g>`,
      ),
    );
    expect(r.refused).toBeUndefined();
    expect(r.item?.paths).toHaveLength(1);
  });

  it('accepts a leading xml declaration and a BOM before it', () => {
    expect(conv(`<?xml version="1.0" encoding="utf-8"?>\n${GOOD}`).item).toBeDefined();
    expect(conv(`﻿<?xml version="1.0"?>${GOOD}`).item).toBeDefined();
  });

  it('accepts single-quoted attributes and xmlns:xlink only as the standard declaration', () => {
    const ok = `<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink" version="1.1" viewBox='0 0 9 9'><path d='M0 0L5 5'/></svg>`;
    expect(conv(ok).item).toBeDefined();
    expect(reasonsOf(ok.replace('www.w3.org/1999/xlink', 'evil.example'))).toContainEqual(
      expect.stringContaining('namespace declaration'),
    );
  });

  it('reports every reason at once, never echoing values, and truncates long names', () => {
    const long = 'a'.repeat(100);
    const r = reasonsOf(
      svg(
        `<use/><image/><path d="M0 0L1 1" style="SECRET-VALUE" onclick="SECRET-HANDLER"/><${long}/>`,
      ),
    );
    const text = r.join('\n');
    expect(text).toContain('<use> is refused');
    expect(text).toContain('<image> is refused');
    expect(text).toContain('attribute "style" on <path>');
    expect(text).toContain('attribute "onclick" on <path>');
    expect(text).not.toContain('SECRET');
    expect(text).toContain(`<${'a'.repeat(40)}...>`);
    expect(text).not.toContain('a'.repeat(41));
  });

  it('refuses an id the core treats as a reserved key, and the core really does refuse it', () => {
    for (const name of ['constructor.svg', 'Prototype.svg']) {
      expect(reasonsOf(GOOD, { name })).toContainEqual(expect.stringContaining('reserved key'));
    }
    expect(slugify('__proto__.svg')).toBe('proto');
    const item = { box: [10, 10], paths: [{ d: 'M0 0L5 5', fill: 'ink' }] };
    const r = parseDiagramArt({ schema: ART_SCHEMA, items: { ok: item, constructor: item } });
    expect(r.problems).toEqual([expect.stringContaining('reserved key')]);
  });

  it('refuses a name that cannot make an id', () => {
    expect(reasonsOf(GOOD, { name: '日本.svg' })).toContainEqual(
      expect.stringContaining('item id'),
    );
    expect(reasonsOf(GOOD, { name: '' })).toContainEqual(expect.stringContaining('item id'));
  });

  it('refuses invalid UTF-8 bytes', () => {
    expect(reasonsOf(new Uint8Array([0x3c, 0xff, 0xfe]) as unknown as string)).toContainEqual(
      expect.stringContaining('UTF-8'),
    );
  });
});

describe('transforms are flattened into the path data', () => {
  it('composes nested translate and scale, scaling relative commands and moving absolute ones', () => {
    expect(
      dsOf(
        '<g transform="translate(10 20)"><g transform="scale(2)"><path d="M1 1L3 1l1 1h2V5H1v1z"/></g></g>',
      ),
    ).toEqual(['M12 22L16 22l2 2h4V30H12v2z']);
  });

  it('applies a transform list left to right (the first function is the outermost)', () => {
    expect(dsOf('<path transform="translate(10 20) scale(2)" d="M1 1L2 2"/>')).toEqual([
      'M12 22L14 24',
    ]);
    expect(dsOf('<path transform="scale(2) translate(10 20)" d="M1 1L2 2"/>')).toEqual([
      'M22 42L24 44',
    ]);
    expect(dsOf('<path transform="scale(2 2) translate(5)" d="M1 1L2 2"/>')).toEqual([
      'M12 2L14 4',
    ]);
  });

  it('scales arc radii, keeps rotation and flags, and moves only the end point', () => {
    expect(dsOf('<path transform="translate(1 1) scale(2)" d="M0 0A5 3 30 1 0 10 0"/>')).toEqual([
      'M1 1A10 6 30 1 0 21 1',
    ]);
    expect(dsOf('<path transform="translate(1 1) scale(2)" d="M0 0a5 3 30 1 0 10 0"/>')).toEqual([
      'M1 1a10 6 30 1 0 20 0',
    ]);
  });

  it('treats a leading m as absolute and unrolls implicit repeats', () => {
    expect(dsOf('<path transform="translate(10 0)" d="m5 5 l1 1"/>')).toEqual(['M15 5l1 1']);
    expect(dsOf('<path d="M0 0 10 10 20 0"/>')).toEqual(['M0 0L10 10L20 0']);
    expect(dsOf('<path d="m0 0 10 10 5 5"/>')).toEqual(['M0 0l10 10l5 5']);
    expect(dsOf('<path d="M0 0l1 1 2 2z"/>')).toEqual(['M0 0l1 1l2 2z']);
  });

  it('reads compact numbers and compact arc flags', () => {
    expect(dsOf('<path d="M0,0L1-2.5.5.5"/>')).toEqual(['M0 0L1 -2.5L0.5 0.5']);
    expect(dsOf('<path d="M0 0a1 1 0 011 1"/>')).toEqual(['M0 0a1 1 0 0 1 1 1']);
  });

  it('rounds to two decimals and never writes -0', () => {
    expect(dsOf('<path d="M0.333 0.666L0.001 -0.001"/>')).toEqual(['M0.33 0.67L0 0']);
    expect(dsOf('<path transform="scale(0.5)" d="M3 3L7 9"/>')).toEqual(['M1.5 1.5L3.5 4.5']);
  });

  it('turns a viewBox origin into a translate', () => {
    const r = conv(svg('<path d="M10 20L110 120"/>', 'viewBox="10 20 100 100"'));
    expect(r.item?.box).toEqual([100, 100]);
    expect(r.item?.paths.map((p) => p.d)).toEqual(['M0 0L100 100']);
  });

  it('takes the box from width and height when there is no viewBox (px allowed)', () => {
    const r = conv(`<svg ${NS} width="81px" height="40"><path d="M0 0L5 5"/></svg>`);
    expect(r.item?.box).toEqual([81, 40]);
  });

  it('scales the stroke width with the transform', () => {
    const p = pathsOf(
      '<g transform="scale(2)"><path d="M0 0L5 5" stroke="#000" stroke-width="1.5" fill="none"/></g>',
    );
    expect(p).toEqual([{ d: 'M0 0L10 10', stroke: 'ink', width: 3 }]);
  });

  it.each([
    ['rotate(45)', /rotate\(\) is refused/],
    ['skewX(10)', /skewX\(\) is refused/],
    ['skewY(10)', /skewY\(\) is refused/],
    ['matrix(1 0 0 1 0 0)', /matrix\(\) is refused/],
    ['scale(2 3)', /sx different from sy/],
    ['scale(0)', /scale of 0 or less/],
    ['scale(-1)', /scale of 0 or less/],
    ['frobnicate(1)', /frobnicate\(\) is not supported/],
    ['translate(1e5)', /needs plain numbers/],
    ['translate()', /not supported/],
    ['translate(1 2 3)', /not supported/],
    ['scale(2', /needs plain numbers/],
    ['(1)', /unreadable/],
  ])('refuses transform "%s" with the reason', (tf, re) => {
    expect(reasonsOf(svg(`<path transform="${tf}" d="M0 0L5 5"/>`)).join('\n')).toMatch(re);
  });

  it('refuses a number outside the box range once transforms are applied', () => {
    expect(reasonsOf(svg('<path transform="translate(500 0)" d="M0 0L5 5"/>'))).toContainEqual(
      expect.stringContaining('outside the box range (-100 to 200)'),
    );
    // the arc rotation and the flags count as numbers too, as in the core's checkedPath
    expect(
      reasonsOf(svg('<path d="M0 0A5 5 30 0 1 5 5"/>', 'viewBox="0 0 12 12"')).join('\n'),
    ).toContain('outside the box range (-12 to 24)');
  });
});

describe('shapes', () => {
  it('writes a rect as four lines and a close', () => {
    expect(dsOf('<rect x="10" y="20" width="30" height="40"/>')).toEqual([
      'M10 20L40 20L40 60L10 60Z',
    ]);
    expect(dsOf('<rect width="81" height="81"/>', {}, 'viewBox="0 0 81 81"')).toEqual([
      'M0 0L81 0L81 81L0 81Z',
    ]);
  });
  it('writes a circle and an ellipse as two arcs and a close', () => {
    expect(dsOf('<circle cx="50" cy="50" r="10"/>')).toEqual([
      'M60 50A10 10 0 0 1 40 50A10 10 0 0 1 60 50Z',
    ]);
    expect(dsOf('<ellipse cx="50" cy="40" rx="20" ry="10"/>')).toEqual([
      'M70 40A20 10 0 0 1 30 40A20 10 0 0 1 70 40Z',
    ]);
  });
  it('writes a line as stroke only, even when a fill is given', () => {
    expect(pathsOf('<line x1="1" y1="2" x2="30" y2="40" stroke="#000" fill="#f00"/>')).toEqual([
      { d: 'M1 2L30 40', stroke: 'ink', width: 1 },
    ]);
  });
  it('writes a polyline open and a polygon closed', () => {
    expect(dsOf('<polyline points="0,0 10,10 20,0" fill="none" stroke="#000"/>')).toEqual([
      'M0 0L10 10L20 0',
    ]);
    expect(dsOf('<polygon points="0 0 10 10 20 0"/>')).toEqual(['M0 0L10 10L20 0Z']);
  });
  it.each([
    ['<rect width="0" height="5"/>', /<rect> needs a width and a height/],
    ['<rect width="5%" height="5"/>', /width must be a plain number/],
    ['<rect height="5"/>', /<rect> needs a width and a height/],
    ['<circle r="0"/>', /<circle> needs r above 0/],
    ['<ellipse rx="3"/>', /<ellipse> needs rx and ry above 0/],
    ['<polygon points="1 2 3"/>', /points must be at least two/],
    ['<polygon points="1 2"/>', /points must be at least two/],
    ['<polyline/>', /points must be at least two/],
    ['<path/>', /has no d/],
    ['<path d=""/>', /path data is empty/],
    ['<path d="L0 0"/>', /must start with M/],
    ['<path d="M0"/>', /wrong number of values for M/],
    ['<path d="M0 0 Z 5"/>', /numbers after Z/],
    ['<path d="M0 0A1 1 0 2 1 5 5"/>', /arc flag/],
    ['<path d="M0 0X5 5"/>', /neither a number nor a command/],
    ['<path d="M0 0L1e5 1"/>', /exponent notation/],
  ])('refuses %s', (body, re) => {
    expect(reasonsOf(svg(body)).join('\n')).toMatch(re);
  });
  it('drops a shape that draws nothing and says so; refuses a file with nothing left', () => {
    const r = conv(svg('<path d="M0 0L5 5" fill="none"/><path d="M1 1L9 9"/>'));
    expect(r.item?.paths).toHaveLength(1);
    expect(r.notes.join('\n')).toMatch(/shape 1 \(<path>\): neither fill nor stroke/);
    expect(reasonsOf(svg('<path d="M0 0L5 5" fill="none"/>'))).toContainEqual(
      expect.stringContaining('draws nothing'),
    );
    expect(reasonsOf(svg('<line x1="0" y1="0" x2="5" y2="5"/>'))).toContainEqual(
      expect.stringContaining('draws nothing'),
    );
    const z = conv(svg('<path d="M0 0L5 5" stroke="#000" stroke-width="0"/><path d="M1 1L2 2"/>'));
    expect(z.item?.paths).toEqual([
      { d: 'M0 0L5 5', fill: 'ink' },
      { d: 'M1 1L2 2', fill: 'ink' },
    ]);
    expect(z.notes.join('\n')).toMatch(/stroke-width 0/);
  });
});

describe('colours and tones', () => {
  it('parses colours to #rrggbb, none, and refuses the rest without echoing them', () => {
    expect(parseColour('#F00')).toEqual({ colour: '#ff0000' });
    expect(parseColour(' #AbCdEf ')).toEqual({ colour: '#abcdef' });
    expect(parseColour('black')).toEqual({ colour: '#000000' });
    expect(parseColour('WHITE')).toEqual({ colour: '#ffffff' });
    expect(parseColour('none')).toEqual({ none: true });
    for (const bad of [
      'url(#g)',
      'currentColor',
      'rgb(1,2,3)',
      'hsl(1,2%,3%)',
      '#12',
      '#12345g',
      'red',
      '',
      '#ff000080',
    ]) {
      const r = parseColour(bad) as { problem?: string };
      expect(r.problem).toBeTruthy();
      if (bad && bad !== 'currentColor') expect(r.problem).not.toContain(bad);
    }
  });

  it('maps colours through the table and sends the rest to the default tone, listing them', () => {
    const r = conv(
      svg(
        '<path d="M0 0L5 5" fill="#F00"/><path d="M1 1L6 6" fill="#ff0000" stroke="#0a0"/><path d="M2 2L7 7" fill="#123456"/>',
      ),
      { tones: { '#ff0000': 'aspect.square' }, defaultTone: 'muted' },
    );
    expect(r.item?.paths).toEqual([
      { d: 'M0 0L5 5', fill: 'aspect.square' },
      { d: 'M1 1L6 6', fill: 'aspect.square', stroke: 'muted', width: 1 },
      { d: 'M2 2L7 7', fill: 'muted' },
    ]);
    expect(r.fellToDefault).toEqual(['#00aa00', '#123456']);
  });

  it('draws an absent fill in the default tone, and does not list it as fallen', () => {
    const none = conv(svg('<path d="M0 0L5 5"/>'), { defaultTone: 'faint' });
    expect(none.item?.paths).toEqual([{ d: 'M0 0L5 5', fill: 'faint' }]);
    expect(none.fellToDefault).toEqual([]);
    // the table is for colours the file names: an absent fill is the default tone even when black is mapped
    const mapped = conv(svg('<path d="M0 0L5 5"/><path d="M1 1L6 6" fill="#000"/>'), {
      tones: { '#000000': 'line.strong' },
    });
    expect(mapped.item?.paths.map((p) => p.fill)).toEqual(['ink', 'line.strong']);
  });

  it('inherits fill, stroke and stroke-width from g, and lets a child override', () => {
    expect(
      pathsOf(
        '<g fill="#f00" stroke="#00f" stroke-width="2"><path d="M0 0L5 5"/><path d="M1 1L6 6" fill="none" stroke-width="3"/><g stroke="none"><path d="M2 2L7 7"/></g></g>',
        { tones: { '#ff0000': 'element.fire', '#0000ff': 'element.water' } },
      ),
    ).toEqual([
      { d: 'M0 0L5 5', fill: 'element.fire', stroke: 'element.water', width: 2 },
      { d: 'M1 1L6 6', stroke: 'element.water', width: 3 },
      { d: 'M2 2L7 7', fill: 'element.fire' },
    ]);
  });

  it.each([
    ['fill="url(#g)"', /paint servers/],
    ['fill="currentColor"', /currentColor/],
    ['stroke="rgb(1,2,3)"', /rgb\(\) and hsl\(\)/],
    ['fill="#12"', /#rgb or #rrggbb/],
    ['fill="papayawhip"', /not supported/],
    ['stroke-width="-1" stroke="#000"', /stroke-width must be a plain number/],
    ['stroke-width="2px" stroke="#000"', /stroke-width must be a plain number/],
  ])('refuses %s', (attr, re) => {
    expect(reasonsOf(svg(`<path d="M0 0L5 5" ${attr}/>`)).join('\n')).toMatch(re);
  });

  it('writes a width of at least 0.01 and refuses one over 100', () => {
    const tiny = conv(svg('<path d="M0 0L5 5" stroke="#000" stroke-width="0.004" fill="none"/>'));
    expect(tiny.item?.paths[0]?.width).toBe(0.01);
    expect(tiny.notes.join('\n')).toMatch(/0\.01/);
    expect(
      reasonsOf(svg('<path d="M0 0L5 5" stroke="#000" stroke-width="101"/>')).join('\n'),
    ).toMatch(/at most 100/);
  });
});

describe('a hostile corpus is refused, never crashes, never hangs', () => {
  it('refuses an entity bomb at its DOCTYPE', () => {
    const lol = Array.from(
      { length: 9 },
      (_, i) =>
        `<!ENTITY lol${i + 1} "&lol${i};&lol${i};&lol${i};&lol${i};&lol${i};&lol${i};&lol${i};&lol${i};&lol${i};&lol${i};">`,
    );
    const bomb = `<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol0 "lol">${lol.join('')}]>${svg('<title>&lol9;</title><path d="M0 0L5 5"/>')}`;
    expect(reasonsOf(bomb)).toEqual([expect.stringContaining('DOCTYPE')]);
    expect(reasonsOf(svg('<title>&lol9;</title><path d="M0 0L5 5"/>')).join('\n')).toContain(
      '&lol9;',
    );
  });

  it('refuses elements nested past 24 and accepts exactly 24', () => {
    const nest = (n: number) => svg(`${'<g>'.repeat(n)}<path d="M0 0L5 5"/>${'</g>'.repeat(n)}`);
    expect(conv(nest(22)).item).toBeDefined();
    expect(reasonsOf(nest(23))).toContainEqual(expect.stringContaining('nested deeper than 24'));
    expect(reasonsOf(nest(5000))).toContainEqual(expect.stringContaining('nested deeper than 24'));
  });

  it('refuses ten thousand elements', () => {
    expect(reasonsOf(svg(`${'<g/>'.repeat(10_000)}<path d="M0 0L5 5"/>`))).toContainEqual(
      expect.stringContaining('more than 2000 elements'),
    );
  });

  it('refuses exponents and numbers beyond the box, however they are written', () => {
    for (const num of ['1e308', '1e5', '1E5', '1e-5']) {
      expect(reasonsOf(svg(`<path d="M0 0L${num} 1"/>`)).join('\n')).toMatch(/exponent notation/);
    }
    expect(reasonsOf(svg('<path d="M0 0L100000 1"/>')).join('\n')).toMatch(/outside the box range/);
    expect(reasonsOf(svg(`<path d="M0 0L${'9'.repeat(400)} 1"/>`)).length).toBeGreaterThan(0);
    expect(reasonsOf(svg('<rect width="1e5" height="5"/>')).join('\n')).toMatch(/plain number/);
  });

  it('refuses a 300 KiB input before parsing it', () => {
    const big = `${GOOD}${' '.repeat(300 * 1024)}`;
    expect(reasonsOf(big)).toEqual([expect.stringContaining('at most 262144')]);
  });

  it('refuses 401 segments and accepts 400', () => {
    const segs = (n: number) => `M0 0${'L1 1'.repeat(n - 1)}`;
    expect(dsOf(`<path d="${segs(400)}"/>`)[0]).toHaveLength(4 + 4 * 399);
    expect(reasonsOf(svg(`<path d="${segs(401)}"/>`))).toContainEqual(
      expect.stringContaining('more than 400 segments'),
    );
  });

  it('refuses a path over 4096 bytes, an item over 16 KiB and over 64 paths', () => {
    const wide = `M0 0${'L100.5 100.5'.repeat(330)}`;
    expect(wide.length).toBeLessThanOrEqual(4096);
    expect(conv(svg(`<path d="${wide}"/>`)).item).toBeDefined();
    expect(reasonsOf(svg(`<path d="M0 0${'L100.5 100.5'.repeat(399)}"/>`)).join('\n')).toMatch(
      /bytes of path data; at most 4096/,
    );
    expect(reasonsOf(svg(`<path d="${wide}"/>`.repeat(5))).join('\n')).toMatch(
      /bytes of path data; at most 16384/,
    );
    expect(reasonsOf(svg('<path d="M0 0L5 5"/>'.repeat(65))).join('\n')).toMatch(
      /65 paths; at most 64/,
    );
    expect(conv(svg('<path d="M0 0L5 5"/>'.repeat(64))).item?.paths).toHaveLength(64);
  });

  it('stays linear on inputs built to make a scanner quadratic', () => {
    const n = 250_000;
    const hostile = [
      svg(`<title>${'&'.repeat(n)}</title><path d="M0 0L5 5"/>`),
      svg(`<path id="${'&'.repeat(n)}" d="M0 0L5 5"/>`),
      svg(`<path d="${'M'.repeat(n)}"/>`),
      svg(`<path d="M${'1'.repeat(n)} 0"/>`),
      svg(`<path d="M0 0${' 1'.repeat(n / 2)}"/>`),
      svg(`<polygon points="${'1 '.repeat(n / 2)}"/>`),
      svg(`<polygon points="${'.'.repeat(n)}"/>`),
      svg(`<path transform="${'translate(1)'.repeat(n / 12)}" d="M0 0L1 1"/>`),
      svg(`<path transform="translate(${'1,'.repeat(n / 2)}"/>`),
      svg(`${'<!---->'.repeat(n / 7)}<path d="M0 0L5 5"/>`),
      svg(`<g ${'a="1" '.repeat(n / 6)}/>`),
      svg(`<g ${'a'.repeat(n)}="1"/>`),
      `<${'a'.repeat(n)}`,
      '<'.repeat(n),
      svg(`${'<g'.repeat(n / 2)}`),
      svg(`<path d="M0 0" fill="${'#'.repeat(n)}"/>`),
    ];
    for (const text of hostile) {
      const r = conv(text);
      expect(r.item === undefined ? (r.refused ?? []).length : 1).toBeGreaterThan(0);
    }
  });

  it('never throws on any prefix, or any one-character deletion, of a valid file', () => {
    const base = `<?xml version="1.0"?><svg ${NS} viewBox="0 0 50 50"><g transform="translate(1 2) scale(2)" fill="#f00"><path d="M1 1L5 5a2 2 0 011 1z" stroke="#000" stroke-width="2"/><circle cx="9" cy="9" r="3"/></g><title>t &amp; u</title></svg>`;
    expect(conv(base).item).toBeDefined();
    for (let i = 0; i <= base.length; i++) {
      const a = conv(base.slice(0, i));
      expect(a.item !== undefined || (a.refused ?? []).length > 0).toBe(true);
      const b = conv(base.slice(0, i) + base.slice(i + 1));
      expect(b.item !== undefined || (b.refused ?? []).length > 0).toBe(true);
    }
  });
});

describe('ids and rendering', () => {
  it('slugifies a file name or refuses it', () => {
    expect(slugify('Tzolkin_Imix.SVG')).toBe('tzolkin-imix');
    expect(slugify('/some/where/Z.svg')).toBe('z');
    expect(slugify('--weird--name--.svg')).toBe('weird-name');
    expect(slugify('a b c.svg')).toBe('a-b-c');
    expect(slugify(`${'x'.repeat(60)}.svg`)).toBe('x'.repeat(40));
    expect(slugify('日本.svg')).toBeNull();
    expect(slugify('.svg')).toBeNull();
  });

  it('puts the sha256 of the input in the source line', () => {
    const r = conv(GOOD);
    const sha = createHash('sha256').update(GOOD).digest('hex');
    expect(r.sha256).toBe(sha);
    expect(r.item?.source).toBe(`sha256:${sha} ${GENERATOR}`);
    expect(r.item?.id).toBe('test-item');
  });

  it('renders JSON text under comment lines that parse as YAML and pass the core parser', () => {
    const r = conv(GOOD, { tones: { '#336699': 'transit' } });
    const text = renderArt([r.item], {
      licence: 'CC0-1.0',
      author: null,
      ownWork: true,
      inputs: [{ file: 'a.svg', sha256: r.sha256, id: 'test-item' }],
    }) as string;
    const lines = text.split('\n');
    expect(lines.slice(0, 4).every((l) => l.startsWith('#'))).toBe(true);
    expect(text).toContain('Review it.');
    const value = parse(text);
    expect(value.schema).toBe(ART_SCHEMA);
    expect(parseDiagramArt(value).problems).toEqual([]);
    expect(JSON.parse(lines.filter((l) => !l.startsWith('#')).join('\n'))).toEqual(value);
  });

  it('round-trips an item near every cap (long flow lines) through yaml and the core parser', () => {
    const wide = `M0 0${'L100.5 100.5'.repeat(330)}`;
    const body = [1, 2, 3, 4]
      .map((i) => `<path d="${wide.replace('M0 0', `M${i} ${i}`)}" fill="#f00"/>`)
      .join('');
    const r = conv(svg(body), { tones: { '#ff0000': 'element.fire' } });
    expect(r.item?.paths).toHaveLength(4);
    expect(r.bytes).toBeGreaterThan(15_000);
    expect(r.bytes).toBeLessThanOrEqual(LIMITS.bytesPerItem);
    const text = renderArt([r.item], {
      licence: 'MIT',
      author: null,
      ownWork: true,
      inputs: [],
    }) as string;
    expect(Math.max(...text.split('\n').map((l) => l.length))).toBeGreaterThan(3900);
    const parsed = parseDiagramArt(parse(text));
    expect(parsed.problems).toEqual([]);
    expect(parsed.art['test-item']?.paths.map((p) => p.d)).toEqual(r.item?.paths.map((p) => p.d));
  });

  it('cannot be made to inject YAML through the licence or author text', () => {
    const r = conv(GOOD);
    const text = renderArt([r.item], {
      licence: 'MIT\nschema: evil',
      author: 'a\r\n"items": 1',
      ownWork: false,
      inputs: [{ file: 'x\n"items": 2.svg', sha256: r.sha256, id: 'test-item' }],
    }) as string;
    expect(parse(text).schema).toBe(ART_SCHEMA);
    expect(parseDiagramArt(parse(text)).problems).toEqual([]);
  });

  it('every d it writes is in the core grammar and is exactly what the core re-serialises', () => {
    const r = conv(
      svg(
        '<g transform="translate(3.333 4.777) scale(1.7)"><path d="M1.111 2.222c1.5 2.5 3.5 4.5 5.5 6.5s2 2 3 3q1 1 2 2t3 3A4 5 20 1 1 30.55 20.45zM9 9h5v5H1V8z" stroke="#000" fill="#fff"/><circle cx="20.5" cy="20.5" r="3.3"/><ellipse cx="30" cy="30" rx="4.4" ry="2.2"/></g>',
      ),
    );
    expect(r.item).toBeDefined();
    for (const p of r.item?.paths ?? []) {
      expect(pathDataProblem(p.d)).toBeNull();
      expect(transformPathData(p.d, 1, 0, 0)).toBe(p.d);
    }
    expect(r.bytes).toBe(r.item?.paths.reduce((n, p) => n + p.d.length, 0));
  });
});

describe('arguments', () => {
  it('defaults to a dry run into ./diagram-pack-art', () => {
    expect(parseArgs([])).toMatchObject({
      inputs: [],
      out: './diagram-pack-art',
      write: false,
      licence: null,
      author: null,
      ownWork: false,
      tones: {},
      defaultTone: 'ink',
      force: false,
    });
  });
  it('takes positional inputs, --in (repeatable), --tone (repeatable) and the rest', () => {
    const o = parseArgs([
      'a.svg',
      '--in',
      'dir',
      '--in',
      'b.svg',
      '--tone',
      '#F00=aspect.square',
      '--tone',
      'white=paper',
      '--default-tone',
      'muted',
      '--out',
      'o',
      '--write',
      '--licence',
      'CC-BY-4.0',
      '--author',
      'A. Person',
      '--force',
    ]);
    expect(o).toMatchObject({
      inputs: ['a.svg', 'dir', 'b.svg'],
      tones: { '#ff0000': 'aspect.square', '#ffffff': 'paper' },
      defaultTone: 'muted',
      out: 'o',
      write: true,
      licence: 'CC-BY-4.0',
      author: 'A. Person',
      force: true,
    });
  });
  it.each([
    [['--bogus'], /unknown argument: --bogus/],
    [['--in'], /--in needs a value/],
    [['--out', '--write'], /--out needs a value/],
    [['--tone', 'red=ink'], /--tone needs/],
    [['--tone', '#f00'], /--tone needs/],
    [['--tone', '#f00=nope'], /not a tone/],
    [['--tone', '#f00=ink', '--tone', '#FF0000=muted'], /mapped twice/],
    [['--default-tone', 'nope'], /not a tone/],
    [['--licence', 'MIT\nx'], /--licence is an SPDX/],
    [['--licence', ''], /--licence is an SPDX/],
    [['--author', 'a\nb'], /--author is one line/],
    [['--author', 'a', '--own-work'], /exclude each other/],
    [['--write'], /--write needs --licence/],
    [['--write', '--licence', 'MIT'], /--write needs --author <name> or --own-work/],
  ])('refuses %j', (argv, re) => {
    expect(() => parseArgs(argv)).toThrow(re);
  });
  it('detects CI and container hints', () => {
    expect(envHint({})).toBeNull();
    expect(envHint({ CI: 'false' })).toBeNull();
    expect(envHint({ CI: 'true' })).toBe('CI');
    expect(envHint({}, true)).toBe('/.dockerenv');
  });
});

describe('main', () => {
  const sample = (dir: string, name: string, body = GOOD) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), body);
    return join(dir, name);
  };

  it('a dry run converts, reports and writes nothing', async () => {
    const dir = tmp();
    sample(dir, 'Alpha.svg');
    const out = join(tmp(), 'pack');
    const { code, text } = await run(['--in', dir, '--out', out]);
    expect(code).toBe(0);
    expect(existsSync(out)).toBe(false);
    expect(text).toMatch(/accepted .*Alpha\.svg .*item "alpha": 2 paths/);
    expect(text).toMatch(/fell to the default tone \(ink\), review: #336699 #000000/);
    expect(text).toMatch(/Nothing was written/);
  });

  it('--write without --licence or without an author refuses (exit 2) and writes nothing', async () => {
    const dir = tmp();
    sample(dir, 'a.svg');
    const out = join(tmp(), 'pack');
    for (const extra of [[], ['--licence', 'MIT'], ['--own-work']]) {
      const { code, text } = await run([dir, '--out', out, '--write', ...extra]);
      expect(code).toBe(2);
      expect(text).toMatch(/--write needs --licence|--write needs --author/);
      expect(existsSync(out)).toBe(false);
    }
  });

  it('--write refuses in CI (a real env var, restored) and in a container', async () => {
    const dir = tmp();
    sample(dir, 'a.svg');
    const out = join(tmp(), 'pack');
    const argv = [dir, '--out', out, '--write', '--licence', 'MIT', '--own-work'];
    const before = process.env.CI;
    process.env.CI = 'true';
    try {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(console, 'log').mockImplementation(() => {});
      expect(await main(argv)).toBe(1);
    } finally {
      if (before === undefined) delete process.env.CI;
      else process.env.CI = before;
    }
    expect(existsSync(out)).toBe(false);
    const a = await run(argv, { CI: 'true' });
    expect([a.code, a.text]).toEqual([1, expect.stringContaining('CI or a container (CI is set)')]);
    const b = await run(argv, {}, true);
    expect([b.code, b.text]).toEqual([1, expect.stringContaining('(/.dockerenv is set)')]);
    expect(existsSync(out)).toBe(false);
  });

  it('--write writes art.yaml that the yaml package and the core parser accept, plus an ATTRIBUTION.md stub', async () => {
    const dir = tmp();
    const f1 = sample(
      dir,
      'b-second.svg',
      svg(
        '<path d="M10 10L90 10l0 80z" fill="#b00" stroke="#000" stroke-width="2"/>',
        'viewBox="0 0 100 100"',
      ),
    );
    const f2 = sample(dir, 'a-first.svg', GOOD);
    const out = join(tmp(), 'pack');
    const { code, text } = await run([
      dir,
      '--out',
      out,
      '--write',
      '--licence',
      'CC-BY-4.0',
      '--author',
      'A. Person',
      '--tone',
      '#b00=mutagen.ji',
      '--tone',
      '#000=ink',
      '--default-tone',
      'muted',
    ]);
    expect(code).toBe(0);
    expect(text).toContain(`wrote ${join(out, 'art.yaml')}`);
    const raw = readFileSync(join(out, 'art.yaml'), 'utf8');
    expect(raw.split('\n').slice(0, 2).join('\n')).toMatch(
      /^# art\.yaml .*\n# Licence given: CC-BY-4\.0\. Author given: A\. Person\./,
    );
    expect(raw).toContain('# Input: a-first.svg sha256:');
    expect(raw).toMatch(/Review it\. The pack's credits are yours to complete/);
    const value = parse(raw);
    const r = parseDiagramArt(value);
    expect(r.problems).toEqual([]);
    expect(Object.keys(r.art)).toEqual(['a-first', 'b-second']); // sorted folder order
    for (const item of Object.values(value.items) as Item[]) {
      for (const p of item.paths) {
        expect(pathDataProblem(p.d)).toBeNull();
        expect(transformPathData(p.d, 1, 0, 0)).toBe(p.d);
      }
    }
    const sha = (f: string) => createHash('sha256').update(readFileSync(f)).digest('hex');
    expect(value.items['a-first'].source).toBe(`sha256:${sha(f2)} ${GENERATOR}`);
    expect(value.items['b-second'].source).toBe(`sha256:${sha(f1)} ${GENERATOR}`);
    expect(value.items['b-second'].paths[0]).toEqual({
      d: 'M10 10L90 10l0 80z',
      fill: 'mutagen.ji',
      stroke: 'ink',
      width: 2,
    });
    const attribution = readFileSync(join(out, 'ATTRIBUTION.md'), 'utf8');
    expect(attribution).toContain('- Licence: CC-BY-4.0');
    expect(attribution).toContain('- Author: A. Person');
    expect(attribution).toContain(`| a-first.svg | ${sha(f2)} | a-first |`);
    expect(attribution).toContain(`| b-second.svg | ${sha(f1)} | b-second |`);
    const own = join(tmp(), 'own');
    expect(
      (await run([f2, '--out', own, '--write', '--licence', 'CC0-1.0', '--own-work'])).code,
    ).toBe(0);
    expect(readFileSync(join(own, 'ATTRIBUTION.md'), 'utf8')).toContain('- Author: own work');
    expect(readFileSync(join(own, 'art.yaml'), 'utf8')).toContain('Author given: own work.');
  });

  it('refuses to replace art.yaml without --force, replaces it with it, and never overwrites ATTRIBUTION.md', async () => {
    const f = sample(tmp(), 'a.svg');
    const out = join(tmp(), 'pack');
    const w = ['--out', out, '--write', '--licence', 'MIT', '--own-work'];
    expect((await run([f, ...w])).code).toBe(0);
    writeFileSync(join(out, 'ATTRIBUTION.md'), 'my credits');
    const art = readFileSync(join(out, 'art.yaml'), 'utf8');
    const again = await run([f, ...w]);
    expect([again.code, again.text]).toEqual([
      1,
      expect.stringContaining('already exists; add --force'),
    ]);
    sample(join(f, '..'), 'a.svg', svg('<path d="M1 1L9 9"/>'));
    const forced = await run([f, ...w, '--force']);
    expect(forced.code).toBe(0);
    expect(forced.text).toContain('ATTRIBUTION.md already there, left alone');
    expect(readFileSync(join(out, 'art.yaml'), 'utf8')).not.toBe(art);
    expect(readFileSync(join(out, 'ATTRIBUTION.md'), 'utf8')).toBe('my credits');
  });

  it('skips a refused file, carries on, and exits 1 only when nothing was accepted', async () => {
    const dir = tmp();
    sample(dir, 'good.svg');
    sample(dir, 'bad.svg', svg('<use/><path d="M0 0L5 5" style="x"/>'));
    const out = join(tmp(), 'pack');
    const one = await run([dir, '--out', out, '--write', '--licence', 'MIT', '--own-work']);
    expect(one.code).toBe(0);
    expect(one.text).toMatch(/refused .*bad\.svg\n\s+- element <use> is refused/);
    expect(one.text).toMatch(/attribute "style" on <path>/);
    expect(one.text).toContain('1 accepted, 1 refused.');
    expect(Object.keys(parse(readFileSync(join(out, 'art.yaml'), 'utf8')).items)).toEqual(['good']);
    const none = join(tmp(), 'none');
    const r = await run([
      join(dir, 'bad.svg'),
      join(dir, 'missing.svg'),
      '--out',
      none,
      '--write',
      '--licence',
      'MIT',
      '--own-work',
    ]);
    expect(r.code).toBe(1);
    expect(r.text).toMatch(/missing\.svg\n\s+- cannot be read/);
    expect(existsSync(none)).toBe(false);
  });

  it('refuses a duplicate id, an oversized file and an empty folder; reads only .svg in a folder', async () => {
    const a = tmp();
    const b = tmp();
    sample(a, 'Item.svg');
    sample(b, 'item.svg');
    sample(a, 'notes.txt', 'not svg');
    const big = sample(tmp(), 'big.svg', `${GOOD}${' '.repeat(300 * 1024)}`);
    const empty = tmp();
    const { code, text } = await run(['--in', a, '--in', b, '--in', big, '--in', empty]);
    expect(code).toBe(0);
    expect(text).toMatch(/item id "item" is already used by/);
    expect(text).toMatch(/larger than 262144 bytes/);
    expect(text).toMatch(/holds no \.svg file/);
    expect(text).not.toContain('notes.txt');
    expect(text).toContain('1 accepted, 3 refused.');
  });

  it('holds a pack to 128 items and to the segment budget, refusing the files past it', async () => {
    const many = tmp();
    for (let i = 0; i < 130; i++)
      sample(many, `f${String(i).padStart(3, '0')}.svg`, svg('<path d="M0 0L5 5"/>'));
    const r = await run([many]);
    expect(r.code).toBe(0);
    expect(r.text).toContain('128 accepted, 2 refused.');
    expect(r.text).toMatch(/f128\.svg\n\s+- the pack already holds 128 items/);
    const lots = tmp();
    const path = `M0 0${'L1 1'.repeat(399)}`;
    for (let i = 0; i < 11; i++)
      sample(lots, `s${String(i).padStart(2, '0')}.svg`, svg(`<path d="${path}"/>`.repeat(2)));
    const s = await run([lots]);
    expect(s.text).toMatch(/s10\.svg\n\s+- the pack would pass 8192 segments/);
    expect(s.text).toContain('10 accepted, 1 refused.');
  });

  it('exits 2 for no input and 0 for --help', async () => {
    expect((await run([])).code).toBe(2);
    const h = await run(['--help']);
    expect(h.code).toBe(0);
    expect(h.text).toMatch(/Usage:/);
    expect(h.text).toMatch(/--write --licence/);
  });
});

describe('the 20 real day-sign files', () => {
  const dir = new URL('../apps/web/static/glyphs/mesoamerican-daysign/', import.meta.url).pathname;
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.svg'))
    .sort();

  it('are each accepted or refused with a reason, read-only, without a throw', async () => {
    expect(files).toHaveLength(20);
    let accepted = 0;
    let refused = 0;
    for (const f of files) {
      const r = conv(readFileSync(join(dir, f)), { name: f });
      if (r.item) accepted++;
      else {
        refused++;
        expect(r.refused?.length).toBeGreaterThan(0);
        for (const why of r.refused ?? []) expect(why.trim().length).toBeGreaterThan(0);
      }
    }
    expect(accepted + refused).toBe(20);
    const out = join(tmp(), 'pack');
    const { code, text } = await run(['--in', dir, '--out', out]);
    expect(code).toBe(accepted ? 0 : 1);
    expect(text).toContain(`${accepted} accepted, ${refused} refused.`);
    expect(existsSync(out)).toBe(false);
  });
});
