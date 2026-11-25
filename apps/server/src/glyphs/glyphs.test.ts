// A person's own glyph sets: `GET /api/glyph-sets` and `GET /api/glyph-sets/:set/:key`. The folder is the person's but its content is
// untrusted: a set is listed and served only when every check passes, a set that fails any one is absent (the same 404 as an
// unknown set, with no reason), and nothing about the person's files is logged.
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { GLYPH_KEYS, GLYPH_LIMITS, type GlyphSetList } from '@seshatlas/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createLogger } from '../log.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

const lines: string[] = [];
let s: TestServer;
let c: TestClient;
const root = () => s.ctx.paths.glyphSets;
const BUILTIN = join(import.meta.dirname, '../../../web/static/glyphs/mesoamerican-daysign');

const svg = (n = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 ${n}h10v1z"/></svg>`;
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]),
  Buffer.from('IHDR'),
  Buffer.alloc(17),
]);
const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.alloc(4),
  Buffer.from('WEBPVP8 '),
  Buffer.alloc(8),
]);

/** A manifest of `id` whose key `k` names the file `file(k)`; `extra` lines go under `glyphs:` after the keys. */
const manifest = (
  id: string,
  file: (k: string) => string = (k) => `${k}.svg`,
  extra: string[] = [],
  head: Record<string, string> = {},
) =>
  [
    ...Object.entries({
      id,
      name: '"Secret Set Name"',
      adapter: 'mesoamerican',
      kind: 'tzolkin-day-signs',
      licence: '"CC0-1.0"',
      monochrome: 'true',
      ...head,
    }).map(([k, v]) => `${k}: ${v}`),
    'glyphs:',
    ...GLYPH_KEYS.map((k) => `  ${k}: ${file(k)}`),
    ...extra,
  ].join('\n');

interface Make {
  /** Where the folder goes (default: the data directory's `glyph-sets`). */
  base?: string;
  manifest?: string;
  /** File name to content; the 20 default `.svg` files are made first and these replace or add. */
  files?: Record<string, string | Buffer>;
  /** Default files not to write. */
  skip?: string[];
}
function makeSet(id: string, o: Make = {}): string {
  const dir = join(o.base ?? root(), id);
  mkdirSync(dir, { recursive: true });
  const files = {
    ...Object.fromEntries(GLYPH_KEYS.map((k, i) => [`${k}.svg`, svg(i)])),
    ...o.files,
  };
  for (const [name, content] of Object.entries(files))
    if (!o.skip?.includes(name)) writeFileSync(join(dir, name), content);
  writeFileSync(join(dir, 'set.yaml'), o.manifest ?? manifest(id));
  return dir;
}

const list = async () => (await c.ok<GlyphSetList>(c.get('/api/glyph-sets'))).items;
const file = (set: string, key = 'tzolkin-imix') => c.get(`/api/glyph-sets/${set}/${key}`);

beforeAll(async () => {
  s = await testServer({}, { log: createLogger('trace', { write: (l: string) => lines.push(l) }) });
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());
beforeEach(() => rmSync(root(), { recursive: true, force: true }));

describe('a valid set', () => {
  it('is listed with its display fields only, and every key is served with the headers of an image', async () => {
    makeSet('mine');
    const items = await list();
    expect(items).toEqual([
      {
        id: 'mine',
        name: 'Secret Set Name',
        licence: 'CC0-1.0',
        attribution: null,
        source: null,
        monochrome: true,
        files: 20,
      },
    ]);
    // metadata only: no path of the data directory and no file name
    const text = JSON.stringify(items);
    expect(text).not.toContain(s.dir);
    expect(text).not.toMatch(/\.svg|set\.yaml|tzolkin/);
    for (const [i, key] of GLYPH_KEYS.entries()) {
      const res = await file('mine', key);
      expect(res.status, key).toBe(200);
      expect(Buffer.from(await res.arrayBuffer()).toString()).toBe(svg(i));
    }
    const h = (await file('mine')).headers;
    expect(h.get('content-type')).toBe('image/svg+xml');
    expect(h.get('x-content-type-options')).toBe('nosniff');
    expect(h.get('content-security-policy')).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    );
    expect(h.get('cache-control')).toBe('private, max-age=3600');
    expect(h.get('content-disposition')).toBe('inline');
  });

  it('carries the optional fields, and is typed by its first bytes (PNG and WebP files)', async () => {
    makeSet('pics', {
      manifest: manifest(
        'pics',
        (k) => (k === 'tzolkin-imix' ? 'a.png' : k === 'tzolkin-ik' ? 'b.webp' : `${k}.svg`),
        [],
        {
          attribution: '"Credit line"',
          source: '"https://example.org/signs"',
          monochrome: 'false',
        },
      ),
      files: { 'a.png': PNG, 'b.webp': WEBP },
    });
    expect(await list()).toEqual([
      {
        id: 'pics',
        name: 'Secret Set Name',
        licence: 'CC0-1.0',
        attribution: 'Credit line',
        source: 'https://example.org/signs',
        monochrome: false,
        files: 20,
      },
    ]);
    expect((await file('pics', 'tzolkin-imix')).headers.get('content-type')).toBe('image/png');
    expect((await file('pics', 'tzolkin-ik')).headers.get('content-type')).toBe('image/webp');
  });

  it('lists the built-in set when it is copied under another id (it passes the same checks)', async () => {
    const dir = join(root(), 'copy-of-builtin');
    mkdirSync(root(), { recursive: true });
    cpSync(BUILTIN, dir, { recursive: true });
    const yaml = readFileSync(join(dir, 'set.yaml'), 'utf8').replace(
      'id: mesoamerican-daysign',
      'id: copy-of-builtin',
    );
    writeFileSync(join(dir, 'set.yaml'), yaml);
    expect((await list()).map((x) => [x.id, x.files])).toEqual([['copy-of-builtin', 20]]);
    expect((await file('copy-of-builtin')).status).toBe(200);
  });

  it('lists sets by id, at most 40', async () => {
    for (let i = 0; i < GLYPH_LIMITS.sets_listed + 3; i++)
      makeSet(`set${String(i).padStart(2, '0')}`);
    const ids = (await list()).map((x) => x.id);
    expect(ids).toHaveLength(GLYPH_LIMITS.sets_listed);
    expect(ids).toEqual([...ids].sort());
  });

  it('is an empty list when the folder does not exist', async () => {
    expect(await list()).toEqual([]);
  });

  it('never serves a file the manifest does not name', async () => {
    makeSet('mine', { files: { 'extra.svg': svg(99), 'notes.txt': 'hello' } });
    expect((await list()).map((x) => x.id)).toEqual(['mine']);
    for (const key of ['extra', 'notes', 'set', 'tzolkin-imix.svg', 'set.yaml', 'tzolkin-nope'])
      expect([404, 422], key).toContain((await file('mine', key)).status);
    expect((await file('mine', 'extra')).status).toBe(404);
  });

  it('re-checks a file that changes after it was served', async () => {
    const dir = makeSet('mine');
    expect((await file('mine')).status).toBe(200);
    writeFileSync(join(dir, 'tzolkin-imix.svg'), `${svg()}<script>alert(1)</script>`);
    expect((await file('mine')).status).toBe(404);
    expect((await file('mine', 'tzolkin-ik')).status).toBe(404); // the whole set fails, not only the file
    expect(await list()).toEqual([]);
    writeFileSync(join(dir, 'tzolkin-imix.svg'), svg(7));
    expect((await file('mine')).status).toBe(200);
    expect((await list()).map((x) => x.id)).toEqual(['mine']);
    unlinkSync(join(dir, 'tzolkin-imix.svg'));
    expect((await file('mine')).status).toBe(404);
  });
});

describe('a hostile set is not listed and never served', () => {
  const other = () => join(s.dir, 'elsewhere');
  const bad =
    (id: string, o: Make = {}) =>
    () =>
      makeSet(id, o);
  const CASES: [string, () => void][] = [
    [
      'a symlinked folder',
      () => {
        makeSet('bad', { base: other() });
        mkdirSync(root(), { recursive: true });
        symlinkSync(join(other(), 'bad'), join(root(), 'bad'));
      },
    ],
    [
      'a symlinked file',
      () => {
        const dir = makeSet('bad');
        makeSet('real', { base: other() });
        unlinkSync(join(dir, 'tzolkin-imix.svg'));
        symlinkSync(join(other(), 'real', 'tzolkin-ik.svg'), join(dir, 'tzolkin-imix.svg'));
      },
    ],
    [
      'a symlinked manifest',
      () => {
        const dir = makeSet('bad');
        const real = makeSet('real', { base: other(), manifest: manifest('bad') });
        unlinkSync(join(dir, 'set.yaml'));
        symlinkSync(join(real, 'set.yaml'), join(dir, 'set.yaml'));
      },
    ],
    [
      'a slash in a manifest file name',
      bad('bad', {
        manifest: manifest('bad', (k) => (k === 'tzolkin-imix' ? 'a/b.svg' : `${k}.svg`)),
      }),
    ],
    [
      'a .. in a manifest file name',
      bad('bad', {
        manifest: manifest('bad', (k) => (k === 'tzolkin-imix' ? '../set.yaml' : `${k}.svg`)),
      }),
    ],
    [
      'a .. inside a manifest file name',
      bad('bad', {
        manifest: manifest('bad', (k) => (k === 'tzolkin-imix' ? 'a..b.svg' : `${k}.svg`)),
      }),
    ],
    ['a manifest id that differs from the folder', bad('bad', { manifest: manifest('other') })],
    ['a manifest id of none', bad('bad', { manifest: manifest('none') })],
    [
      'a __proto__ key',
      bad('bad', { manifest: manifest('bad', undefined, ['  __proto__: x.svg']) }),
    ],
    [
      'a constructor key',
      bad('bad', { manifest: manifest('bad', undefined, ['  constructor: x.svg']) }),
    ],
    [
      'a key the pack does not know',
      bad('bad', { manifest: manifest('bad', undefined, ['  tzolkin-extra: x.svg']) }),
    ],
    [
      'a missing key',
      bad('bad', { manifest: manifest('bad').replace('  tzolkin-ajaw: tzolkin-ajaw.svg', '') }),
    ],
    ['a manifest that is not YAML', bad('bad', { manifest: 'id: [unclosed' })],
    [
      'a manifest over 16 KiB',
      bad('bad', { manifest: `${manifest('bad')}\n# ${'x'.repeat(GLYPH_LIMITS.manifest_bytes)}` }),
    ],
    [
      'a file that is not listed in the folder',
      () => {
        makeSet('bad', { skip: ['tzolkin-ik.svg'] });
      },
    ],
    [
      'a directory in place of a file',
      () => {
        const dir = makeSet('bad', { skip: ['tzolkin-ik.svg'] });
        mkdirSync(join(dir, 'tzolkin-ik.svg'));
      },
    ],
    [
      'an SVG with a script',
      bad('bad', { files: { 'tzolkin-imix.svg': `${svg()}<script>alert(1)</script>` } }),
    ],
    [
      'an SVG with an on* attribute',
      bad('bad', {
        files: {
          'tzolkin-imix.svg':
            '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><path d="M0 0h1z"/></svg>',
        },
      }),
    ],
    [
      'an SVG with an external href',
      bad('bad', {
        files: {
          'tzolkin-imix.svg':
            '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/x.png"/></svg>',
        },
      }),
    ],
    [
      'an SVG with an external xlink:href',
      bad('bad', {
        files: {
          'tzolkin-imix.svg':
            '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="//evil.example/x.svg#a"/></svg>',
        },
      }),
    ],
    [
      'an SVG with a foreignObject',
      bad('bad', {
        files: {
          'tzolkin-imix.svg':
            '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div/></foreignObject></svg>',
        },
      }),
    ],
    [
      'an SVG that is not an SVG',
      bad('bad', { files: { 'tzolkin-imix.svg': '<html><body>hi</body></html>' } }),
    ],
    [
      'a PNG that is a text file',
      bad('bad', {
        manifest: manifest('bad', (k) => (k === 'tzolkin-imix' ? 'a.png' : `${k}.svg`)),
        files: { 'a.png': 'this is not a png at all' },
      }),
    ],
    ['an SVG that is a PNG', bad('bad', { files: { 'tzolkin-imix.svg': PNG } })],
    ['an empty file', bad('bad', { files: { 'tzolkin-imix.svg': '' } })],
    [
      'an oversized file',
      bad('bad', {
        files: { 'tzolkin-imix.svg': `${svg()}<!--${'x'.repeat(GLYPH_LIMITS.file_bytes)}-->` },
      }),
    ],
    [
      'a folder of 41 files',
      () => {
        const dir = makeSet('bad');
        for (let i = 0; i < GLYPH_LIMITS.files_per_set - 20; i++)
          writeFileSync(join(dir, `more-${i}.txt`), 'x'); // 21 + 20 = 41 entries
      },
    ],
    [
      'a set under the built-in id',
      bad('mesoamerican-daysign', { manifest: manifest('mesoamerican-daysign') }),
    ],
    ['a folder named none', bad('none', { manifest: manifest('none') })],
    ['a folder name that is not an id', bad('Bad_Set', { manifest: manifest('bad') })],
  ];
  const IDS = ['bad', 'mesoamerican-daysign', 'none', 'Bad_Set'];

  it.each(CASES)('%s', async (_name, build) => {
    build();
    expect(await list()).toEqual([]);
    const unknown = await (await file('nothere')).json();
    for (const id of IDS.filter((x) => /^[a-z][a-z0-9-]*$/.test(x)))
      for (const key of ['tzolkin-imix', 'tzolkin-ik', 'tzolkin-ajaw']) {
        const res = await file(id, key);
        expect(res.status, `${id}/${key}`).toBe(404);
        expect(await res.json()).toEqual(unknown);
      }
  });

  it('an unknown set or key is the plain 404, with no detail', async () => {
    makeSet('mine');
    for (const [set, key] of [
      ['nothere', 'tzolkin-imix'],
      ['mine', 'tzolkin-nope'],
      ['mine', 'x'],
    ]) {
      const res = await file(set as string, key as string);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({
        type: expect.any(String),
        title: 'Not found.',
        status: 404,
        code: 'NOT_FOUND',
      });
    }
  });

  it('a .. or a slash in the key reaches no file', async () => {
    makeSet('mine');
    for (const key of [
      '..',
      '%2e%2e',
      '..%2Fset.yaml',
      'a%2Fb',
      '%2e%2e%2Fset.yaml',
      '__proto__',
      'set.yaml',
    ]) {
      const res = await c.get(`/api/glyph-sets/mine/${key}`);
      expect([404, 422], key).toContain(res.status);
      expect(await res.text(), key).not.toMatch(/Secret Set Name|adapter:/);
    }
  });
});

describe('the session and the log', () => {
  it('both routes answer 401 without a session', async () => {
    makeSet('mine');
    const anon = s.newClient();
    await anon.get('/api/session');
    expect((await anon.get('/api/glyph-sets')).status).toBe(401);
    expect((await anon.get('/api/glyph-sets/mine/tzolkin-imix')).status).toBe(401);
  });

  it('logs nothing about a person set: no id, no name, no file name, no path', async () => {
    const dir = makeSet('secretfolder');
    makeSet('hostilefolder', { files: { 'tzolkin-imix.svg': `${svg()}<script/>` } });
    await list();
    await file('secretfolder');
    await file('hostilefolder');
    await file('nothere');
    writeFileSync(join(dir, 'tzolkin-ik.svg'), 'broken');
    await list();
    const log = lines.join('\n');
    expect(lines.length).toBeGreaterThan(0); // the request lines are there ...
    for (const secret of [
      'secretfolder',
      'hostilefolder',
      'Secret Set Name',
      'tzolkin-imix.svg',
      'set.yaml',
      s.dir,
    ])
      expect(log, secret).not.toContain(secret);
    // ... and a request line names the route, not the folder
    expect(log).toContain('/api/glyph-sets/:set/:key');
  });
});
