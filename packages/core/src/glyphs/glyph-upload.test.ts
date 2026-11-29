// The upload of a glyph set: the zip and every file in it are hostile. Each refusal is built in memory, once, and the review
// never echoes a file's content or a hostile name. (The built-in set is the one real file set the reject-list must let through.)
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type ZipOptions, type Zippable, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { routes } from '../api/routes.js';
import { accessOf } from '../api/spec.js';
import { BUILTIN_GLYPH_SET_ID, GLYPH_KEYS, GLYPH_LIMITS } from './glyph-set.js';
import {
  GLYPH_ACK_SENTENCE,
  GLYPH_FINDING_CODES,
  GLYPH_ZIP_LIMITS,
  GlyphInstallBody,
  GlyphReview,
  readGlyphZip,
} from './glyph-upload.js';

const enc = (s: string) => new TextEncoder().encode(s);
const REPO = join(import.meta.dirname, '../../../..');
const BUILTIN_DIR = join(REPO, 'apps/web/static/glyphs', BUILTIN_GLYPH_SET_ID);
const CANARY = 'CANARY-7f3a91';

const svg = (n = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 ${n}h10v1z"/></svg>`;
const manifest = (over: Record<string, string> = {}, file = (k: string) => `${k}.svg`) =>
  [
    ...Object.entries({
      id: 'mine',
      name: '"My signs"',
      adapter: 'mesoamerican',
      kind: 'tzolkin-day-signs',
      licence: '"CC0-1.0"',
      attribution: '"My own drawings"',
      source: '"https://example.org/signs"',
      monochrome: 'true',
      ...over,
    }).map(([k, v]) => `${k}: ${v}`),
    'glyphs:',
    ...GLYPH_KEYS.map((k) => `  ${k}: ${file(k)}`),
  ].join('\n');

/** The files of a good set, with `edit` applied (a name set to null is dropped). */
const files = (edit: Record<string, Uint8Array | string | null> = {}) => {
  const out: Record<string, Uint8Array | string> = {
    'set.yaml': manifest(),
    ...Object.fromEntries(GLYPH_KEYS.map((k, i) => [`${k}.svg`, svg(i)])),
  };
  for (const [k, v] of Object.entries(edit))
    if (v === null) delete out[k];
    else out[k] = v;
  return out;
};
const zip = (
  f: Record<string, Uint8Array | string | [Uint8Array, ZipOptions]>,
  opts: ZipOptions = {},
) =>
  zipSync(
    Object.fromEntries(
      Object.entries(f).map(([k, v]) => [k, typeof v === 'string' ? enc(v) : v]),
    ) as Zippable,
    { mtime: new Date(2020, 0, 1), ...opts },
  );
const read = (f: Parameters<typeof zip>[0], opts?: ZipOptions) => readGlyphZip(zip(f, opts));
const codes = (r: ReturnType<typeof readGlyphZip>) => r.review.findings.map((f) => f.code);
/** The review is a typed, bounded answer and says nothing about the canary. */
const clean = (r: ReturnType<typeof readGlyphZip>) => {
  expect(GlyphReview.safeParse(r.review).success).toBe(true);
  expect(JSON.stringify(r.review)).not.toContain(CANARY);
  expect(r.set).toBeNull();
  expect(r.review.ok).toBe(false);
  return codes(r);
};

describe('a good set', () => {
  it('reviews with its credits, the file count and the bytes, and hands over exactly what an install writes', () => {
    const r = read(files());
    expect(r.review).toEqual({
      ok: true,
      id: 'mine',
      name: 'My signs',
      licence: 'CC0-1.0',
      attribution: 'My own drawings',
      source: 'https://example.org/signs',
      files: 21,
      bytes: enc(manifest()).length + GLYPH_KEYS.reduce((n, _k, i) => n + enc(svg(i)).length, 0),
      findings: [],
      needs_ack: true,
    });
    expect(r.set?.manifest.id).toBe('mine');
    expect([...(r.set?.files.keys() ?? [])]).toHaveLength(20);
    expect(new TextDecoder().decode(r.set?.manifestBytes)).toBe(manifest());
  });

  it('passes the real art of the built-in set (its xmlns addresses are not links), under another id', () => {
    const f: Record<string, Uint8Array | string> = {};
    for (const n of readdirSync(BUILTIN_DIR))
      if (n !== 'ATTRIBUTION.md') f[n] = readFileSync(join(BUILTIN_DIR, n));
    f['set.yaml'] = readFileSync(join(BUILTIN_DIR, 'set.yaml'), 'utf8').replace(
      `id: ${BUILTIN_GLYPH_SET_ID}`,
      'id: copy-of-builtin',
    );
    const r = read(f);
    expect(r.review.findings).toEqual([]);
    expect([r.review.ok, r.review.id, r.review.files]).toEqual([true, 'copy-of-builtin', 21]);
  });

  it('may list one file for several keys', () => {
    const f = files();
    for (const k of GLYPH_KEYS) delete f[`${k}.svg`];
    f['set.yaml'] = manifest({}, () => 'one.svg');
    f['one.svg'] = svg(1);
    expect(read(f).review.findings).toEqual([]);
  });

  it('refuses the built-in set zipped as it is: its ATTRIBUTION.md is not a name a set may hold (a strict reading, flagged to the owner)', () => {
    const f: Record<string, Uint8Array> = {};
    for (const n of readdirSync(BUILTIN_DIR)) f[n] = readFileSync(join(BUILTIN_DIR, n));
    expect(codes(readGlyphZip(zip(f)))).toEqual(['NAME_INVALID']);
  });
});

describe('entry names', () => {
  it.each([
    ['a parent folder', `../${CANARY}.svg`],
    ['a folder', `sub/${CANARY}.svg`],
    ['a folder of the macOS kind', `__MACOSX/._${CANARY}.svg`],
    ['a leading dot', `.${CANARY}.svg`],
    ['a backslash', `a\\${CANARY}.svg`],
    ['a drive letter', `c:${CANARY}.svg`],
    ['an absolute path', `/${CANARY}.svg`],
    ['two dots in a name', `${CANARY.toLowerCase()}..svg`],
    ['capital letters', `${CANARY}.svg`],
    ['a name over 64 characters', `${CANARY.toLowerCase()}${'a'.repeat(60)}.svg`],
    ['a folder entry', `${CANARY}/`],
  ])('refuses %s, and never echoes the name', (_what, name) => {
    const r = read({ ...files(), [name]: svg() });
    expect(clean(r)).toEqual(['NAME_INVALID']);
    expect(r.review.findings[0]?.file).toBeNull();
  });

  it('refuses a symlink entry (its name is fine, so only the link is wrong)', () => {
    const r = read({
      ...files({ 'tzolkin-imix.svg': null }),
      'tzolkin-imix.svg': [enc('../../etc/passwd'), { os: 3, attrs: 0o120777 * 65536 }],
    });
    expect(clean(r)).toEqual(['SYMLINK']);
    expect(r.review.findings[0]?.file).toBe('tzolkin-imix.svg');
  });

  it('refuses a name that is used twice (the zip is patched: a zip writer cannot make this)', () => {
    const out = zip({ 'aa.svg': svg(1), 'bb.svg': svg(2) }).slice();
    // both occurrences of `bb.svg` (local header, central directory) become `aa.svg`
    const name = enc('bb.svg');
    const at: number[] = [];
    for (let i = 0; i < out.length - name.length; i++)
      if (name.every((b, j) => out[i + j] === b)) at.push(i);
    expect(at).toHaveLength(2);
    for (const i of at) out.set(enc('aa.svg'), i);
    expect(clean(readGlyphZip(out))).toEqual(['NAME_DUPLICATE']);
  });
});

describe('the zip itself', () => {
  it.each([
    ['text', enc('not a zip')],
    ['nothing', new Uint8Array()],
    ['a truncated zip', zip(files()).slice(0, 400)],
  ])('is refused when it is %s', (_what, bytes) => {
    expect(clean(readGlyphZip(bytes))).toEqual(['ZIP_INVALID']);
  });

  it('refuses an oversize file (stored, so the size and not the ratio is what is wrong)', () => {
    const big = `${svg()}${' '.repeat(GLYPH_LIMITS.file_bytes)}`;
    const r = read({ ...files(), 'tzolkin-imix.svg': [enc(big), { level: 0 }] });
    expect(clean(r)).toEqual(['FILE_TOO_LARGE']);
  });

  it('refuses a manifest over 16 KiB', () => {
    const r = read({
      ...files(),
      'set.yaml': [enc(`${manifest()}\n# ${'x'.repeat(17_000)}`), { level: 0 }],
    });
    expect(clean(r)).toEqual(['FILE_TOO_LARGE']);
  });

  it('refuses a zip bomb: one file that expands too much', () => {
    const zeros = new Uint8Array(250 * 1024);
    const r = read({ ...files(), 'tzolkin-imix.svg': zeros });
    expect(clean(r)).toEqual(['ZIP_RATIO']);
  });

  it('refuses a zip bomb of many small files, each under the per-file floor (the total ratio)', () => {
    const small = new Uint8Array(GLYPH_ZIP_LIMITS.ratio_min_bytes - 1024);
    const f: Record<string, Uint8Array | string> = { 'set.yaml': manifest() };
    for (const k of GLYPH_KEYS) f[`${k}.svg`] = small;
    expect(clean(read(f))).toEqual(['ZIP_RATIO']);
  });

  it('refuses more files than a set may hold, and files together over the total cap', () => {
    const f = files();
    for (let i = 0; i < GLYPH_LIMITS.files_per_set; i++) f[`extra${i}.svg`] = svg(i);
    expect(clean(read(f))).toEqual(['TOO_MANY_FILES']);
    const noise = (n: number) =>
      Uint8Array.from({ length: n }, (_x, i) => (i * 7919 + (i >> 3)) & 255);
    const total = GLYPH_ZIP_LIMITS.total_bytes;
    const big: Record<string, [Uint8Array, ZipOptions]> = {};
    for (let i = 0; i < 25; i++) big[`f${i}.png`] = [noise(Math.ceil(total / 24)), { level: 0 }];
    // the zip itself is already over the cap: refused before a single entry is read
    expect(clean(read(big))).toEqual(['ZIP_TOO_LARGE']);
  });

  it('refuses a file that is not set.yaml, an svg, a png or a webp', () => {
    expect(clean(read({ ...files(), 'readme.txt': 'hello' }))).toEqual(['FILE_EXTENSION']);
    expect(clean(read({ ...files(), 'credits.md': 'hello' }))).toEqual(['FILE_EXTENSION']);
  });
});

describe('the manifest', () => {
  it('is required', () => {
    expect(clean(read(files({ 'set.yaml': null })))).toContain('MANIFEST_MISSING');
  });

  it.each([
    ['an id with capitals and a dash', { id: 'Bad_ID' }],
    ['the id none', { id: 'none' }],
    ['a name that is too long', { name: `"${'n'.repeat(121)}"` }],
    ['a licence that is empty', { licence: '""' }],
    ['a source that is not https', { source: '"http://example.org"' }],
    ['the wrong adapter', { adapter: 'maya' }],
  ])('refuses %s, with no id shown', (_what, over) => {
    const r = read(files({ 'set.yaml': manifest(over) }));
    expect(clean(r)).toContain('MANIFEST_INVALID');
    expect(r.review.id).toBeNull();
  });

  it('refuses the id of the built-in set (it would never be listed)', () => {
    const r = read(files({ 'set.yaml': manifest({ id: BUILTIN_GLYPH_SET_ID }) }));
    expect(clean(r)).toEqual(['ID_RESERVED']);
    expect(r.review.id).toBe(BUILTIN_GLYPH_SET_ID);
  });

  it('refuses text that is not YAML, a reserved key and bytes that are not UTF-8, and echoes none of it', () => {
    for (const text of [
      `id: [${CANARY}`,
      `${manifest()}\n__proto__: ${CANARY}`,
      `\t- ${CANARY}: {`,
    ])
      expect(clean(read(files({ 'set.yaml': text })))).toEqual(['MANIFEST_INVALID']);
    const bad = Uint8Array.from([0x69, 0x64, 0x3a, 0x20, 0xff, 0xfe]);
    expect(clean(read({ ...files(), 'set.yaml': bad }))).toEqual(['MANIFEST_INVALID']);
  });

  it('must agree with the zip: a listed file that is missing, and a file nobody lists', () => {
    const r = read({ ...files({ 'tzolkin-imix.svg': null }), 'spare.svg': svg() });
    expect(codes(r).sort()).toEqual(['FILE_MISSING', 'FILE_NOT_LISTED']);
    expect(r.review.findings.map((f) => f.file).sort()).toEqual(['spare.svg', 'tzolkin-imix.svg']);
    // the review still shows what the set says about itself
    expect([r.review.id, r.review.licence]).toEqual(['mine', 'CC0-1.0']);
  });

  it('must hold exactly the twenty keys of the pack', () => {
    const text = manifest()
      .replace('  tzolkin-ajaw: tzolkin-ajaw.svg\n', '')
      .replace(/tzolkin-ajaw.svg$/, '');
    expect(clean(read(files({ 'set.yaml': `${text}\n  nope: tzolkin-imix.svg` })))).toContain(
      'MANIFEST_INVALID',
    );
  });
});

describe('the pictures', () => {
  const imix = 'tzolkin-imix.svg';
  it.each([
    [
      'a script element',
      `<svg xmlns="http://www.w3.org/2000/svg"><script>${CANARY}</script></svg>`,
    ],
    [
      'an onload attribute',
      `<svg xmlns="http://www.w3.org/2000/svg" onload="${CANARY}()"><path d="M0 0"/></svg>`,
    ],
    [
      'a foreignObject',
      `<svg xmlns="http://www.w3.org/2000/svg"><foreignObject>${CANARY}</foreignObject></svg>`,
    ],
    [
      'an https href',
      `<svg xmlns="http://www.w3.org/2000/svg"><a href="https://${CANARY}.example/x"><path d="M0 0"/></a></svg>`,
    ],
    [
      'an xlink:href',
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="//${CANARY}.example/x#a"/></svg>`,
    ],
    [
      'a data: href',
      `<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/png;base64,${CANARY}"/></svg>`,
    ],
    [
      'an entity',
      `<!DOCTYPE svg [<!ENTITY ${CANARY} "x">]><svg xmlns="http://www.w3.org/2000/svg">&${CANARY};</svg>`,
    ],
    [
      'a DOCTYPE',
      `<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://${CANARY}.example/x.dtd"><svg xmlns="http://www.w3.org/2000/svg"/>`,
    ],
    [
      'a style with @import',
      `<svg xmlns="http://www.w3.org/2000/svg"><style>@import "https://${CANARY}.example/a.css";</style></svg>`,
    ],
    [
      'a style with an external url()',
      `<svg xmlns="http://www.w3.org/2000/svg"><style>path{fill:url(https://${CANARY}.example/a)}</style></svg>`,
    ],
    [
      'a javascript: address',
      `<svg xmlns="http://www.w3.org/2000/svg"><a href="java&#115;cript:${CANARY}"><path d="M0 0"/></a></svg>`,
    ],
  ])('refuses an SVG with %s, and never echoes it', (_what, body) => {
    const r = read(files({ [imix]: body }));
    expect([...new Set(clean(r))]).toEqual(['SVG_UNSAFE']);
    expect(r.review.findings[0]?.file).toBe(imix);
  });

  it('lets a #fragment link and a #fragment url() through (they are what real art uses)', () => {
    const ok = `<svg xmlns="http://www.w3.org/2000/svg"><defs><path id="a" d="M0 0h1v1z"/></defs><use href="#a" style="fill:url(#g)"/></svg>`;
    expect(read(files({ [imix]: ok })).review.findings).toEqual([]);
  });

  it('refuses a PNG whose bytes are not a PNG (wrong magic bytes) and a file that is not the kind its name says', () => {
    const f = files({
      'set.yaml': manifest({}, (k) => (k === 'tzolkin-imix' ? 'imix.png' : `${k}.svg`)),
      [imix]: null,
    });
    const fake = Uint8Array.from([
      0x89,
      0x50,
      0x4e,
      0x47,
      0x00,
      0x0a,
      0x1a,
      0x0a,
      ...enc(CANARY),
      ...new Uint8Array(40),
    ]);
    expect(clean(read({ ...f, 'imix.png': fake }))).toEqual(['FILE_NOT_IMAGE']);
    expect(clean(read({ ...f, 'imix.png': svg() }))).toEqual(['FILE_TYPE_MISMATCH']);
    expect(clean(read({ ...f, 'imix.png': new Uint8Array() }))).toEqual(['FILE_EMPTY']);
  });

  it('accepts a PNG and a WebP by their magic bytes and size', () => {
    const png = Uint8Array.from([
      0x89,
      0x50,
      0x4e,
      0x47,
      0x0d,
      0x0a,
      0x1a,
      0x0a,
      0,
      0,
      0,
      13,
      ...enc('IHDR'),
      ...new Uint8Array(17),
    ]);
    const webp = Uint8Array.from([
      ...enc('RIFF'),
      0,
      0,
      0,
      0,
      ...enc('WEBPVP8 '),
      ...new Uint8Array(8),
    ]);
    const f = files({
      'set.yaml': manifest({}, (k) =>
        k === 'tzolkin-imix' ? 'a.png' : k === 'tzolkin-ik' ? 'b.webp' : `${k}.svg`,
      ),
      'tzolkin-imix.svg': null,
      'tzolkin-ik.svg': null,
    });
    expect(read({ ...f, 'a.png': png, 'b.webp': webp }).review.findings).toEqual([]);
  });
});

describe('every finding is typed and fixed', () => {
  it('has a code from the list and a sentence that holds neither the canary nor a path', () => {
    const r = read({
      ...files({ [`tzolkin-imix.svg`]: `<svg><script>${CANARY}</script></svg>` }),
      '../x.svg': svg(),
    });
    for (const f of r.review.findings) expect(GLYPH_FINDING_CODES).toContain(f.code);
    expect(JSON.stringify(r.review)).not.toMatch(/CANARY|\.\.\//);
  });
});

describe('the routes', () => {
  it('are for an administrator, state-changing, and the uploads are multipart', () => {
    for (const [key, multipart] of [
      ['POST /api/glyph-sets/validate', true],
      ['POST /api/glyph-sets', true],
      ['DELETE /api/glyph-sets/:id', false],
    ] as const) {
      const r = routes[key];
      expect(
        [r.auth, r.csrf, accessOf(r), 'bodyType' in r && r.bodyType === 'multipart'],
        key,
      ).toEqual(['session', true, 'admin', multipart]);
    }
  });

  it("need the acknowledgement: `ack=true` is required, nothing else passes, and the sentence is the owner's", () => {
    const file = new File([new Uint8Array(1)], 'set.zip');
    expect(GlyphInstallBody.safeParse({ file, ack: 'true' }).success).toBe(true);
    expect(GlyphInstallBody.safeParse({ file, ack: 'true', replace: 'true' }).success).toBe(true);
    for (const bad of [
      { file },
      { file, ack: 'false' },
      { file, ack: '' },
      { file, ack: true },
      { file, ack: 'true', replace: 'yes' },
      { file, ack: 'true', x: 1 },
    ])
      expect(GlyphInstallBody.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    expect(GLYPH_ACK_SENTENCE).toBe(
      'the importer is responsible for having the right to use and store it',
    );
  });
});
