// Glyph sets: the manifest, the sniffing of bytes, the SVG check (with hostile inputs), the built-in set against the pack.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseYaml } from '../packs/yaml.js';
import {
  BUILTIN_GLYPH_SET_ID,
  checkSvg,
  GLYPH_CONTENT_TYPES,
  GLYPH_KEYS,
  GLYPH_LIMITS,
  glyphFileProblems,
  glyphSetProblems,
  parseGlyphSetManifest,
  sniffGlyphImage,
} from './glyph-set.js';

const REPO = join(import.meta.dirname, '../../../..');
const BUILTIN_DIR = join(REPO, 'apps/web/static/glyphs', BUILTIN_GLYPH_SET_ID);
const enc = (s: string) => new TextEncoder().encode(s);

// ---------------------------------------------------------------- a manifest from parts
const manifestText = (over: Record<string, string> = {}, glyphs?: string[]) =>
  Object.entries({
    id: 'mine',
    name: '"My signs"',
    adapter: 'mesoamerican',
    kind: 'tzolkin-day-signs',
    licence: '"CC0-1.0"',
    monochrome: 'true',
    ...over,
  })
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}: ${v}`)
    .concat(['glyphs:', ...(glyphs ?? GLYPH_KEYS.map((k) => `  ${k}: ${k}.svg`))])
    .join('\n');
const parsed = (text: string) => {
  const r = parseGlyphSetManifest(text);
  if (!r.ok) throw new Error(r.problems.join(' | '));
  return r.manifest;
};
const refused = (text: string) => {
  const r = parseGlyphSetManifest(text);
  expect(r.ok, text).toBe(false);
  return r.ok ? [] : r.problems;
};

describe('GLYPH_KEYS and the pack', () => {
  it('are the glyph values of the built-in pack day-signs.yaml, in its order', () => {
    const y = parseYaml(
      readFileSync(
        join(REPO, 'packages/packs/methods/mesoamerican-default/day-signs.yaml'),
        'utf8',
      ),
      'day-signs.yaml',
    );
    if (!y.ok) throw new Error('pack unreadable');
    const maya = (y.value as { tables: { default: { maya: { glyph: string }[] } } }).tables.default
      .maya;
    expect(maya.map((s) => s.glyph)).toEqual([...GLYPH_KEYS]);
    expect(new Set(GLYPH_KEYS).size).toBe(20);
  });
});

describe('the manifest', () => {
  it('accepts a complete set and keeps what it says', () => {
    const m = parsed(
      manifestText({
        attribution: '"By someone"',
        source: '"https://example.org/signs"',
        monochrome: 'false',
      }),
    );
    expect(m).toMatchObject({
      id: 'mine',
      licence: 'CC0-1.0',
      attribution: 'By someone',
      source: 'https://example.org/signs',
      monochrome: false,
    });
    expect(Object.keys(m.glyphs)).toEqual([...GLYPH_KEYS]);
    expect(glyphSetProblems(m)).toEqual([]);
    expect(glyphSetProblems(m, GLYPH_KEYS)).toEqual([]);
  });

  it('refuses a manifest that is missing a key, and names the key', () => {
    const m = parsed(
      manifestText(
        {},
        GLYPH_KEYS.slice(1).map((k) => `  ${k}: ${k}.svg`),
      ),
    );
    expect(glyphSetProblems(m)).toEqual(['glyphs: the key tzolkin-imix is missing.']);
  });

  it('refuses an extra key, as a 21st key beside all twenty', () => {
    const m = parsed(
      manifestText({}, [...GLYPH_KEYS.map((k) => `  ${k}: ${k}.svg`), '  tzolkin-extra: e.svg']),
    );
    expect(glyphSetProblems(m)).toEqual(['glyphs: has a key that the pack does not know.']);
  });

  it('cleans an escape of a NUL or of an unpaired surrogate, and keeps an honest text (ADR-0156)', () => {
    const m = parsed(
      manifestText({ name: '"a\\0b\\ud800c"', licence: '"CC\\0-1.0 \\ud83d\\ude00"' }),
    );
    expect(m.name).toBe('ab\ufffdc');
    expect(m.licence).toBe('CC-1.0 \u{1F600}');
  });

  it('still refuses a key that is __proto__ only once its NUL is cleaned', () => {
    expect(refused(manifestText({ extra: '{"__proto__\\0": 1}' }))).toEqual([
      'set.yaml: uses a reserved key.',
    ]);
  });

  it('refuses __proto__, constructor and prototype as keys, as a 21st key beside all twenty (the YAML reader keeps them as own keys, Zod would drop them unseen)', () => {
    const twenty = GLYPH_KEYS.map((k) => `  ${k}: ${k}.svg`);
    for (const k of ['__proto__', 'constructor', 'prototype'])
      for (const v of ['polluted.svg', '{polluted: 1}', '[1]']) {
        expect(refused(manifestText({}, [...twenty, `  ${k}: ${v}`])), `${k}: ${v}`).toEqual([
          'set.yaml: uses a reserved key.',
        ]);
        // as a field of the manifest itself, and nested inside another value
        expect(refused(`${k}: ${v}\n${manifestText()}`), `top ${k}`).toEqual([
          'set.yaml: uses a reserved key.',
        ]);
        expect(refused(manifestText({ extra: `{${k}: 1}` })), `nested ${k}`).toEqual([
          'set.yaml: uses a reserved key.',
        ]);
      }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf({})).toBe(Object.prototype);
    // the other names Object.prototype has are not the shape of a key at all
    for (const k of ['toString', 'hasOwnProperty', 'valueOf'])
      expect(refused(manifestText({}, [...twenty, `  ${k}: a.svg`])), k).toEqual([
        'glyphs: is missing or not valid.',
      ]);
  });

  it('refuses a file that is not an svg, png or webp', () => {
    for (const f of ['x.gif', 'x.svgz', 'x.exe', 'x', 'x.svg.txt', 'x.SVG']) {
      const text = manifestText({}, [
        ...GLYPH_KEYS.slice(1).map((k) => `  ${k}: ${k}.svg`),
        `  tzolkin-imix: ${f}`,
      ]);
      const r = parseGlyphSetManifest(text);
      if (r.ok)
        expect(glyphSetProblems(r.manifest), f).toEqual([
          'glyphs: a file is not an .svg, .png or .webp.',
        ]);
      else expect(r.problems, f).toEqual(['glyphs: is missing or not valid.']); // `x.SVG`: not a file name of the set
    }
  });

  it('refuses a file name with .., a slash, a backslash, a leading dot or a drive', () => {
    for (const f of [
      '../x.svg',
      '..',
      'a/b.svg',
      '/etc/passwd',
      'a\\b.svg',
      '.hidden.svg',
      'a..b.svg',
      'c:x.svg',
      'x'.repeat(65),
      '',
    ])
      expect(
        refused(
          manifestText({}, [
            ...GLYPH_KEYS.slice(1).map((k) => `  ${k}: ${k}.svg`),
            `  tzolkin-imix: ${JSON.stringify(f)}`,
          ]),
        ),
        f,
      ).toEqual(['glyphs: is missing or not valid.']);
  });

  it('refuses the wrong adapter, kind, id and field types, and a field it does not know', () => {
    expect(refused(manifestText({ adapter: 'hebrew' }))).toEqual([
      'adapter: is missing or not valid.',
    ]);
    expect(refused(manifestText({ kind: 'lords' }))).toEqual(['kind: is missing or not valid.']);
    for (const id of ['None', 'none', 'a b', '1x', '../x', 'x'.repeat(41), '""'])
      expect(refused(manifestText({ id })), id).toEqual(['id: is missing or not valid.']);
    expect(refused(manifestText({ monochrome: '"yes"' }))).toEqual([
      'monochrome: is missing or not valid.',
    ]);
    expect(refused(manifestText({ licence: '' }))).toEqual(['licence: is missing or not valid.']);
    expect(refused(manifestText({ licence: `"${'x'.repeat(201)}"` }))).toEqual([
      'licence: is missing or not valid.',
    ]);
    expect(refused(manifestText({ name: `"${'x'.repeat(121)}"` }))).toEqual([
      'name: is missing or not valid.',
    ]);
    expect(refused(manifestText({ attribution: `"${'x'.repeat(501)}"` }))).toEqual([
      'attribution: is missing or not valid.',
    ]);
    expect(refused(manifestText({ extra: '1' }))).toEqual([
      'set.yaml: has a field that is not allowed.',
    ]);
    for (const source of [
      '"javascript:alert(1)"',
      '"http://example.org/signs"',
      '"data:text/html,x"',
      '"https://a b"',
      `"https://${'x'.repeat(300)}"`,
    ])
      expect(refused(manifestText({ source })), source).toEqual([
        'source: is missing or not valid.',
      ]);
  });

  it('refuses text that is not one plain YAML document, and does not echo what it read', () => {
    const secret = 'ZZSECRETZZ';
    const alias = `a: &a [x]\n${Array.from({ length: 120 }, (_, i) => `k${i}: *a`).join('\n')}`;
    for (const text of [
      '',
      'id: [unclosed',
      `${manifestText()}\n---\nid: second`,
      `id: !!js/function ${secret}\n${manifestText()}`,
      alias,
      `id: mine\nname: ${secret}\n  bad: indent`,
      `x`.repeat(GLYPH_LIMITS.manifest_bytes + 1),
    ])
      expect(refused(text).join(' ')).not.toContain(secret);
    expect(refused('')).toEqual([
      'set.yaml is not valid YAML (one document, no tags, few aliases).',
    ]);
    expect(refused('x'.repeat(20_000))).toEqual(['set.yaml is larger than 16 KiB.']);
    // a value that is wrong is never printed back
    expect(refused(manifestText({ licence: `["${secret}"]` })).join(' ')).not.toContain(secret);
  });
});

// ---------------------------------------------------------------- bytes
const PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1,
  0, 0, 0, 1, 8, 6, 0, 0, 0, 0x1f, 0x15, 0xc4, 0x89,
]);
const WEBP = Uint8Array.from([
  ...enc('RIFF'),
  26,
  0,
  0,
  0,
  ...enc('WEBPVP8 '),
  10,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
]);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg>';

describe('sniffGlyphImage', () => {
  it('knows a PNG, a WebP and an SVG by their first bytes, and nothing else', () => {
    expect(sniffGlyphImage(PNG)).toBe('png');
    expect(sniffGlyphImage(WEBP)).toBe('webp');
    expect(sniffGlyphImage(enc(SVG))).toBe('svg');
    expect(sniffGlyphImage(enc(`﻿<?xml version="1.0"?>\n<!-- c -->\n${SVG}`))).toBe('svg');
    expect(sniffGlyphImage(enc(`<svg:svg xmlns:svg="http://www.w3.org/2000/svg"/>`))).toBe('svg');
    for (const [what, b] of [
      ['an empty file', new Uint8Array(0)],
      ['a text file', enc('hello, this is not a picture\n')],
      ['a PNG signature cut short', PNG.slice(0, 12)],
      ['a PNG with a wrong chunk', Uint8Array.from(PNG, (v, i) => (i === 12 ? 0x58 : v))],
      ['a GIF', enc('GIF89a\u0001\u0000\u0001\u0000')],
      ['html', enc(`<html><body>${SVG}</body></html>`)],
      ['text before the svg', enc(`hello ${SVG}`)],
      [
        'an html document with a DOCTYPE that holds an svg',
        enc(`<!DOCTYPE html><html><body>${SVG}</body></html>`),
      ],
      ['svg with a NUL byte', Uint8Array.from([...enc(SVG), 0])],
      ['invalid UTF-8', Uint8Array.from([...enc('<svg '), 0xff, 0xfe, ...enc('>')])],
      [
        'a RIFF that is not WebP',
        Uint8Array.from([...enc('RIFF'), 4, 0, 0, 0, ...enc('WAVEfmt '), 0, 0, 0, 0]),
      ],
    ] as const)
      expect(sniffGlyphImage(b), what).toBeNull();
  });

  it('serves each type with its own content type', () => {
    expect(GLYPH_CONTENT_TYPES).toEqual({
      svg: 'image/svg+xml',
      png: 'image/png',
      webp: 'image/webp',
    });
  });
});

describe('glyphFileProblems', () => {
  it('passes a real file of each type', () => {
    expect(glyphFileProblems('a.svg', enc(SVG))).toEqual([]);
    expect(glyphFileProblems('a.png', PNG)).toEqual([]);
    expect(glyphFileProblems('a.webp', WEBP)).toEqual([]);
  });

  it('refuses a PNG whose bytes are a text file, an empty file, a kind that is not the name, and 300 KiB', () => {
    expect(glyphFileProblems('a.png', enc('this is a text file, named png'))).toEqual([
      'the file is not a PNG, a WebP or an SVG image.',
    ]);
    expect(glyphFileProblems('a.svg', new Uint8Array(0))).toEqual(['the file is empty.']);
    expect(glyphFileProblems('a.png', enc(SVG))).toEqual([
      'the file is not the kind of image its name says.',
    ]);
    expect(glyphFileProblems('a.svg', PNG)).toEqual([
      'the file is not the kind of image its name says.',
    ]);
    expect(glyphFileProblems('a.gif', enc(SVG))).toEqual([
      'the file is not the kind of image its name says.',
    ]);
    const big = enc(`${SVG}<!--${'x'.repeat(300 * 1024)}-->`);
    expect(big.length).toBeGreaterThan(GLYPH_LIMITS.file_bytes);
    expect(glyphFileProblems('a.svg', big)).toEqual(['the file is larger than 256 KiB.']);
    expect(glyphFileProblems('a.svg', enc(SVG.padEnd(GLYPH_LIMITS.file_bytes, ' ')))).toEqual([]);
  });

  it('runs the SVG check on an svg', () => {
    expect(glyphFileProblems('a.svg', enc(`<svg><script>alert(1)</script></svg>`))).toEqual([
      'contains a script element.',
    ]);
  });
});

// ---------------------------------------------------------------- SVG
const wrap = (inner: string, attrs = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 8 8"${attrs}>${inner}</svg>`;

describe('checkSvg: what it refuses', () => {
  const cases: [string, string, string][] = [
    ['a script', wrap('<script>alert(1)</script>'), 'a script element'],
    ['a script with an upper-case name', wrap('<SCRIPT src="x.js"/>'), 'a script element'],
    [
      'a script under a namespace prefix',
      wrap('<svg:script xmlns:svg="http://www.w3.org/2000/svg">1</svg:script>'),
      'a script element',
    ],
    [
      'a script written with character references',
      wrap('<scr&#105;pt>1</script>'),
      'a script element',
    ],
    ['an on* attribute', wrap('<path d="M0 0" onload="alert(1)"/>'), 'an event handler attribute'],
    ['an on* attribute on the root', wrap('', ' onload="x()"'), 'an event handler attribute'],
    [
      'an on* attribute with single quotes and a slash',
      wrap("<g/onclick='x()'/>"),
      'an event handler attribute',
    ],
    [
      'javascript: in a link',
      wrap('<a xlink:href="javascript:alert(1)"><path/></a>'),
      'a javascript: address',
    ],
    [
      'javascript: with a tab in it',
      wrap('<a href="java\tscript:alert(1)"/>'),
      'a javascript: address',
    ],
    [
      'javascript: written with character references',
      wrap('<a href="java&#115;cript:alert(1)"/>'),
      'a javascript: address',
    ],
    [
      'javascript: set by an animation',
      wrap('<a><set attributeName="href" to="javascript:alert(1)"/></a>'),
      'an animation element',
    ],
    [
      'an animation of a link',
      wrap('<a><animate attributeName="href" values="#a;#b" dur="1s"/></a>'),
      'an animation element',
    ],
    [
      'a foreignObject',
      wrap('<foreignObject><div>x</div></foreignObject>'),
      'an embedded document',
    ],
    ['an iframe', wrap('<iframe src="https://example.org"/>'), 'an embedded document'],
    ['an object', wrap('<object data="x.html"/>'), 'an embedded document'],
    [
      'an external href',
      wrap('<image href="https://example.org/a.png"/>'),
      'a link to somewhere other than #fragment',
    ],
    [
      'an external xlink:href',
      wrap('<use xlink:href="//example.org/a.svg#b"/>'),
      'a link to somewhere other than #fragment',
    ],
    [
      'a relative href',
      wrap('<image href="other.svg"/>'),
      'a link to somewhere other than #fragment',
    ],
    [
      'a data: href',
      wrap('<image href="data:image/svg+xml;base64,PHN2Zy8+"/>'),
      'a link to somewhere other than #fragment',
    ],
    [
      'an href with a space before the #',
      wrap('<use href=" https://example.org/#a"/>'),
      'a link to somewhere other than #fragment',
    ],
    [
      'a DOCTYPE',
      `<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">${wrap('')}`,
      'a DOCTYPE or an entity',
    ],
    [
      'an entity bomb',
      `<!DOCTYPE svg [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;&a;&a;">]>${wrap('<text>&b;</text>')}`,
      'a DOCTYPE or an entity',
    ],
    [
      'an ENTITY alone',
      `<!ENTITY x SYSTEM "file:///etc/passwd">${wrap('')}`,
      'a DOCTYPE or an entity',
    ],
    ['a use of an entity', wrap('<text>&xxe;</text>'), 'an entity reference'],
    [
      'a stylesheet instruction',
      `<?xml-stylesheet href="x.css"?>${wrap('')}`,
      'a processing instruction',
    ],
    [
      'a style that imports',
      wrap('<style>@import url(https://example.org/x.css);</style>'),
      'a stylesheet import',
    ],
    [
      'a style with an external url()',
      wrap('<style>path{fill:url(https://example.org/x)}</style>'),
      'a url() to somewhere other than #fragment',
    ],
    [
      'a style attribute with an external url()',
      wrap('<path style="fill:url( \'http://example.org/x\' )"/>'),
      'a url() to somewhere other than #fragment',
    ],
    [
      'a url() to a data: address',
      wrap('<path style="background:url(data:image/png;base64,AAAA)"/>'),
      'a url() to somewhere other than #fragment',
    ],
  ];
  it.each(cases)('%s', (_what, svg, found) => {
    expect(checkSvg(svg)).toContain(`contains ${found}.`);
  });
});

describe('checkSvg: what it lets through', () => {
  it.each([
    ['a plain drawing', wrap('<path d="M0 0h8v8z" fill="#000"/>')],
    ['the xlink and svg namespace declarations', wrap('<use xlink:href="#a"/>')],
    ['an href to a fragment', wrap('<defs><path id="a" d="M0 0"/></defs><use href="#a"/>')],
    ['a fill from a gradient in the same file', wrap('<path fill="url(#g)"/>')],
    ['a fill from a gradient, quoted', wrap('<path style="fill:url(\'#g\')"/>')],
    [
      'a style block with plain rules',
      wrap('<style>.a{fill:#000;stroke:#fff}</style><path class="a"/>'),
    ],
    ['an element whose name merely starts like a refused one', wrap('<setting-x/><objects/>')],
    [
      'the five predefined entities and numeric references',
      wrap('<text>a &amp; b &lt; c &#169; &#x263A;</text>'),
    ],
    [
      'the XML declaration',
      `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n${wrap('<g/>')}`,
    ],
    [
      'an Inkscape-style file',
      wrap(
        '<g style="fill:#ffffff;fill-opacity:1;stroke:#000000;stroke-dasharray:none"><path d="m 6.6,21.8 z"/></g>',
      ),
    ],
  ])('%s', (_what, svg) => {
    expect(checkSvg(svg)).toEqual([]);
  });

  it('reports each kind once, however often it occurs', () => {
    expect(checkSvg(wrap('<script/><script/><script/>'))).toEqual(['contains a script element.']);
  });
});

// ---------------------------------------------------------------- the built-in set
describe('the built-in set apps/web/static/glyphs/mesoamerican-daysign', () => {
  const manifest = parsed(readFileSync(join(BUILTIN_DIR, 'set.yaml'), 'utf8'));
  const files = Object.values(manifest.glyphs);

  it('has a manifest that is valid, for the pack, and named like its folder', () => {
    expect(manifest.id).toBe(BUILTIN_GLYPH_SET_ID);
    expect(manifest.adapter).toBe('mesoamerican');
    expect(manifest.kind).toBe('tzolkin-day-signs');
    expect(manifest.monochrome).toBe(true);
    expect(manifest.licence).toBe('Public domain');
    expect(manifest.attribution).toMatch(/Ekwoman/);
    expect(manifest.attribution).toMatch(/Wikimedia Commons/);
    expect(manifest.source).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
    expect(glyphSetProblems(manifest)).toEqual([]);
    expect(Object.keys(manifest.glyphs)).toEqual([...GLYPH_KEYS]);
    expect(new Set(files).size).toBe(20);
  });

  it('holds the twenty files, the manifest and the attribution, and nothing else', () => {
    expect(readdirSync(BUILTIN_DIR).sort()).toEqual(
      [...files, 'ATTRIBUTION.md', 'set.yaml'].sort(),
    );
    expect(readdirSync(BUILTIN_DIR).length).toBeLessThanOrEqual(GLYPH_LIMITS.files_per_set);
  });

  it.each(files)('%s is a safe SVG with a viewBox, within the size cap', (f) => {
    const bytes = new Uint8Array(readFileSync(join(BUILTIN_DIR, f)));
    expect(glyphFileProblems(f, bytes)).toEqual([]);
    const text = new TextDecoder().decode(bytes);
    expect(text).toMatch(/<svg\b[^>]*\sviewBox="0 0 \d+ \d+"/);
    expect(statSync(join(BUILTIN_DIR, f)).size).toBeLessThanOrEqual(GLYPH_LIMITS.file_bytes);
    // the set says one ink colour: only black, white (or the near-black Illustrator writes) and none is painted, and the one
    // stray yellow path that Imix is drawn with is named here, so a second colour cannot slip in unseen
    const paints = [
      ...text.matchAll(/(?:fill|stroke)\s*[=:]\s*"?\s*(#[0-9a-f]{3,6}|[a-z-]+)/gi),
    ].map((m) => (m[1] ?? '').toLowerCase());
    const grey = (h: string) => {
      const x = h.length === 4 ? [...h.slice(1)].map((c) => c + c).join('') : h.slice(1);
      return [0, 2, 4].every((i) => {
        const c = Number.parseInt(x.slice(i, i + 2), 16);
        return c <= 8 || c >= 247;
      });
    };
    const stray = f === 'tzolkin-imix.svg' ? ['#fdfb00'] : [];
    for (const p of paints)
      expect(
        p.startsWith('#')
          ? grey(p) || stray.includes(p)
          : ['none', 'evenodd', 'nonzero'].includes(p),
        p,
      ).toBe(true);
  });

  it('is credited: every file is in ATTRIBUTION.md with its Commons page, and the table holds the sha1 of each file here', () => {
    const md = readFileSync(join(BUILTIN_DIR, 'ATTRIBUTION.md'), 'utf8');
    for (const f of files) expect(md, f).toContain(`\`${f}\``);
    expect(
      (md.match(/https:\/\/commons\.wikimedia\.org\/wiki\/File:DaySign_[A-Za-z]+\.svg/g) ?? [])
        .length,
    ).toBeGreaterThanOrEqual(20);
    expect(md).toMatch(/Public domain/);
    expect(md).toMatch(/PD-self/);
    expect(md).toMatch(/Ekwoman/);
    // the sha1 of each shipped file, in the table, is the sha1 of the file in the folder
    for (const f of files) {
      const sha = createHash('sha1')
        .update(readFileSync(join(BUILTIN_DIR, f)))
        .digest('hex');
      expect(md, f).toContain(sha);
    }
  });
});
