// The upload of a glyph set (CP-3, T1): `POST /api/glyph-sets/validate`, `POST /api/glyph-sets` and `DELETE /api/glyph-sets/:id`.
// The zip and every file in it are hostile, and so is the part of the request that says "I read the review". Every refusal here
// is built in memory and sent once; none of them may write a byte, leave a folder behind, echo a name or a file's content, or
// reach the logs. Sets are instance-wide: what one account installs, every account sees (and no account has a set of its own).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  GLYPH_KEYS,
  GLYPH_LIMITS,
  GLYPH_ZIP_LIMITS,
  type GlyphReview,
  type GlyphSetList,
} from '@seshatlas/core';
import { type Zippable, zipSync } from 'fflate';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditEvents } from '../db/schema.js';
import { createLogger } from '../log.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

const CANARY = 'CANARY-5d2e8c';
const lines: string[] = [];
let s: TestServer;
let admin: TestClient;
let member: TestClient;
const root = () => s.ctx.paths.glyphSets;
const enc = (t: string) => new TextEncoder().encode(t);

const svg = (n = 0) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 ${n}h10v1z"/></svg>`;
const manifest = (over: Record<string, string> = {}) =>
  [
    ...Object.entries({
      id: 'mine',
      name: '"My signs"',
      adapter: 'mesoamerican',
      kind: 'tzolkin-day-signs',
      licence: '"CC-BY-4.0"',
      attribution: '"My own drawings"',
      monochrome: 'true',
      ...over,
    }).map(([k, v]) => `${k}: ${v}`),
    'glyphs:',
    ...GLYPH_KEYS.map((k) => `  ${k}: ${k}.svg`),
  ].join('\n');
const good = (
  seed = 0,
  over: Record<string, string> = {},
): Record<string, Uint8Array | string> => ({
  'set.yaml': manifest(over),
  ...Object.fromEntries(GLYPH_KEYS.map((k, i) => [`${k}.svg`, svg(seed + i)])),
});
const without = <T extends object>(o: T, k: string): T => {
  const { [k]: _drop, ...rest } = o as Record<string, unknown>;
  return rest as T;
};
const zip = (f: Record<string, Uint8Array | string | [Uint8Array, object]>): Uint8Array =>
  zipSync(
    Object.fromEntries(
      Object.entries(f).map(([k, v]) => [k, typeof v === 'string' ? enc(v) : v]),
    ) as Zippable,
    { mtime: new Date(2020, 0, 1) },
  );

const form = (bytes: Uint8Array, fields: Record<string, string> = {}) => {
  const f = new FormData();
  f.set(
    'file',
    new File([bytes as Uint8Array<ArrayBuffer>], 'set.zip', { type: 'application/zip' }),
  );
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const post = (c: TestClient, path: string, bytes: Uint8Array, fields?: Record<string, string>) =>
  c.request('POST', path, { form: form(bytes, fields) });
const validate = (bytes: Uint8Array, c = admin) => post(c, '/api/glyph-sets/validate', bytes);
const install = (bytes: Uint8Array, fields: Record<string, string> = { ack: 'true' }, c = admin) =>
  post(c, '/api/glyph-sets', bytes, fields);

const audit = /*@m11*/async () =>
  (await s.ctx.db.rows(s.ctx.db
    .select()
    .from(auditEvents)))
    .filter((r) => r.target_type === 'glyph_set');
const listed = async (c = admin) => (await c.ok<GlyphSetList>(c.get('/api/glyph-sets'))).items;
/** What is in the glyph-sets folder: nothing at all (not even a staging folder) when the folder is absent or empty. */
const onDisk = () => (existsSync(root()) ? readdirSync(root()).sort() : []);

interface Problem {
  code: string;
  errors?: { code: string; detail: string; pointer?: string; file?: string }[];
}

beforeAll(async () => {
  s = await testServer({}, { log: createLogger('trace', { write: (l: string) => lines.push(l) }) });
  admin = s.client;
  await admin.setup();
  member = await s.addUser({ name: 'Bea' });
}, 60_000);
afterAll(() => s.close());
beforeEach(/*@m11*/async () => {
  rmSync(root(), { recursive: true, force: true });
  await s.ctx.db.exec(s.ctx.db.delete(auditEvents));
  lines.length = 0;
});

describe('who may use the routes', () => {
  const routes = [
    ['POST', '/api/glyph-sets/validate'],
    ['POST', '/api/glyph-sets'],
    ['DELETE', '/api/glyph-sets/mine'],
  ] as const;

  it.each(routes)(
    '%s %s: an anonymous caller gets 401, a member 403 ADMIN_ONLY, and nothing is written',
    async (method, path) => {
      const body = { form: form(zip(good()), { ack: 'true' }) };
      const anon = s.newClient();
      await anon.get('/api/session');
      expect((await anon.request(method, path, body)).status).toBe(401);
      const res = await member.request(method, path, body);
      expect(res.status).toBe(403);
      expect(((await res.json()) as Problem).code).toBe('ADMIN_ONLY');
      expect(onDisk()).toEqual([]);
      expect(await audit()).toEqual([]);
    },
  );

  it('a member cannot reach the install even with a good zip and the acknowledgement', async () => {
    mkdirSync(join(root(), 'mine'), { recursive: true });
    writeFileSync(join(root(), 'mine', 'keep.txt'), 'x');
    expect((await install(zip(good()), { ack: 'true', replace: 'true' }, member)).status).toBe(403);
    expect((await member.delete('/api/glyph-sets/mine')).status).toBe(403);
    expect(readdirSync(join(root(), 'mine'))).toEqual(['keep.txt']);
  });

  it('sets are instance-wide: what the administrator installs, a member lists and fetches, and that is by design', async () => {
    expect((await install(zip(good()))).status).toBe(201);
    const items = await listed(member);
    expect(items.map((x) => [x.id, x.licence, x.attribution])).toEqual([
      ['mine', 'CC-BY-4.0', 'My own drawings'],
    ]);
    expect((await member.get('/api/glyph-sets/mine/tzolkin-imix')).status).toBe(200);
    // and no account has a set that another cannot see: the lists are the same
    expect(await listed(admin)).toEqual(items);
  });
});

describe('POST /api/glyph-sets/validate', () => {
  it('reviews a good zip: the credits, the count and the bytes, needs_ack, and writes nothing', async () => {
    const z = zip(good());
    const res = await validate(z);
    expect(res.status).toBe(200);
    const r = (await res.json()) as GlyphReview;
    expect(r).toMatchObject({
      ok: true,
      id: 'mine',
      name: 'My signs',
      licence: 'CC-BY-4.0',
      attribution: 'My own drawings',
      source: null,
      files: 21,
      findings: [],
      needs_ack: true,
    });
    expect(r.bytes).toBeGreaterThan(0);
    expect(onDisk()).toEqual([]);
    expect(await audit()).toEqual([]);
  });

  it('answers 200 with typed findings for a refused zip, never echoing the content or the name', async () => {
    const z = zip({
      ...good(),
      'tzolkin-imix.svg': `<svg xmlns="http://www.w3.org/2000/svg"><script>${CANARY}</script></svg>`,
      [`sub/${CANARY}.svg`]: svg(),
    });
    const res = await validate(z);
    expect(res.status).toBe(200);
    const text = await res.text();
    const r = JSON.parse(text) as GlyphReview;
    expect(r.ok).toBe(false);
    expect(r.findings.map((f) => f.code)).toContain('NAME_INVALID');
    expect(text).not.toContain(CANARY);
    expect(lines.join('\n')).not.toContain(CANARY);
    expect(onDisk()).toEqual([]);
  });

  it('is refused for a file that is not multipart, and for an extra field', async () => {
    expect((await admin.post('/api/glyph-sets/validate', { x: 1 })).status).toBe(415);
    expect(
      (await post(admin, '/api/glyph-sets/validate', zip(good()), { ack: 'true' })).status,
    ).toBe(422);
  });
});

describe('POST /api/glyph-sets: the acknowledgement', () => {
  it.each([
    ['no ack field', {}],
    ['ack=false', { ack: 'false' }],
    ['an empty ack', { ack: '' }],
    ['ack=yes', { ack: 'yes' }],
  ])('refuses %s with 422 pointing at ack, before the zip is read', async (_what, fields) => {
    // the zip is garbage on purpose: the answer is about `ack`, not about the zip
    const res = await install(enc('not a zip'), fields);
    expect(res.status).toBe(422);
    const p = (await res.json()) as Problem;
    expect(p.code).toBe('VALIDATION_FAILED');
    expect(p.errors?.map((e) => e.pointer)).toContain('/body/ack');
    expect(onDisk()).toEqual([]);
    expect(await audit()).toEqual([]);
  });
});

describe('POST /api/glyph-sets: the zip is hostile', () => {
  const noPng = Uint8Array.from([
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
  // a symlink entry has a good name: only the link itself is wrong
  const link: [Uint8Array, object] = [enc('../../etc/passwd'), { os: 3, attrs: 0o120777 * 65536 }];
  const dup = (() => {
    const out = zip({ 'aa.svg': svg(1), 'bb.svg': svg(2) }).slice();
    const name = enc('bb.svg');
    for (let i = 0; i < out.length - name.length; i++)
      if (name.every((b, j) => out[i + j] === b)) out.set(enc('aa.svg'), i);
    return out;
  })();
  const cases: [string, Uint8Array, string][] = [
    ['an entry with ..', zip({ ...good(), [`../${CANARY}.svg`]: svg() }), 'NAME_INVALID'],
    ['an entry in a folder', zip({ ...good(), [`${CANARY}/x.svg`]: svg() }), 'NAME_INVALID'],
    ['a symlink entry', zip({ ...good(), 'tzolkin-imix.svg': link }), 'SYMLINK'],
    ['a zip bomb', zip({ ...good(), 'tzolkin-imix.svg': new Uint8Array(250 * 1024) }), 'ZIP_RATIO'],
    [
      'a file over 256 KiB',
      zip({
        ...good(),
        'tzolkin-imix.svg': [enc(svg() + ' '.repeat(GLYPH_LIMITS.file_bytes)), { level: 0 }],
      }),
      'FILE_TOO_LARGE',
    ],
    ['a duplicate name', dup, 'NAME_DUPLICATE'],
    [
      'a script SVG',
      zip({
        ...good(),
        'tzolkin-imix.svg': `<svg xmlns="http://www.w3.org/2000/svg"><script>${CANARY}</script></svg>`,
      }),
      'SVG_UNSAFE',
    ],
    [
      'an onload SVG',
      zip({
        ...good(),
        'tzolkin-imix.svg': `<svg xmlns="http://www.w3.org/2000/svg" onload="${CANARY}()"><path d="M0 0"/></svg>`,
      }),
      'SVG_UNSAFE',
    ],
    [
      'a PNG with the wrong magic bytes',
      zip({
        ...without(good(0, {}), 'tzolkin-imix.svg'),
        'imix.png': noPng,
        'set.yaml': manifest().replace('tzolkin-imix.svg', 'imix.png'),
      }),
      'FILE_NOT_IMAGE',
    ],
    ['a manifest with a bad id', zip(good(0, { id: 'Bad_ID' })), 'MANIFEST_INVALID'],
    ['the id of the built-in set', zip(good(0, { id: 'mesoamerican-daysign' })), 'ID_RESERVED'],
    ['something that is not a zip', enc(`hello ${CANARY}`), 'ZIP_INVALID'],
  ];

  it.each(cases.map(([what, z, code]) => [what, z, code] as const))(
    'refuses %s with 422 and %s, writes nothing and echoes nothing',
    async (_what, z, code) => {
      const res = await install(z);
      const text = await res.text();
      expect(res.status, text).toBe(422);
      const p = JSON.parse(text) as Problem;
      expect(p.code).toBe('VALIDATION_FAILED');
      expect(p.errors?.map((e) => e.code)).toContain(code);
      // the same fixture, shown by the validate route, says the same
      const review = (await (await validate(z)).json()) as GlyphReview;
      expect(review.findings.map((f) => f.code)).toContain(code);
      expect(text).not.toContain(CANARY);
      expect(lines.join('\n')).not.toContain(CANARY);
      expect(onDisk()).toEqual([]);
      expect(await audit()).toEqual([]);
    },
  );

  it('refuses a body over the zip cap with 413 on both routes, before a byte of it is read', async () => {
    const declared = String(GLYPH_ZIP_LIMITS.zip_bytes + 128 * 1024);
    for (const path of ['/api/glyph-sets', '/api/glyph-sets/validate']) {
      const res = await admin.request('POST', path, {
        body: 'x',
        headers: { 'content-type': 'multipart/form-data; boundary=x', 'content-length': declared },
      });
      expect(res.status, path).toBe(413);
    }
    // the cap is the pictures' own: a set of twenty 256 KiB files and a manifest fits, with room to spare
    expect(GLYPH_ZIP_LIMITS.zip_bytes).toBeGreaterThan(
      20 * GLYPH_LIMITS.file_bytes + GLYPH_LIMITS.manifest_bytes,
    );
  });
});

describe('POST /api/glyph-sets: the install', () => {
  it('writes the manifest and the twenty pictures, lists the set, and serves a picture with the headers of an image', async () => {
    const z = zip(good());
    const res = await install(z);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: 'mine', replaced: false });
    expect(onDisk()).toEqual(['mine']);
    expect(readdirSync(join(root(), 'mine')).sort()).toEqual(
      ['set.yaml', ...GLYPH_KEYS.map((k) => `${k}.svg`)].sort(),
    );
    expect(readFileSync(join(root(), 'mine', 'set.yaml'), 'utf8')).toBe(manifest());
    const items = await listed();
    expect(items).toEqual([
      {
        id: 'mine',
        name: 'My signs',
        licence: 'CC-BY-4.0',
        attribution: 'My own drawings',
        source: null,
        monochrome: true,
        files: 20,
      },
    ]);
    const pic = await admin.get('/api/glyph-sets/mine/tzolkin-ik');
    expect(pic.status).toBe(200);
    expect(await pic.text()).toBe(svg(1));
    // the headers of a picture from a person's own set: nothing may run, load or be guessed (instance-wide, to any session)
    for (const c of [admin, member]) {
      const h = (await c.get('/api/glyph-sets/mine/tzolkin-imix')).headers;
      expect(h.get('content-type')).toBe('image/svg+xml');
      expect(h.get('x-content-type-options')).toBe('nosniff');
      expect(h.get('content-security-policy')).toBe(
        "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      );
      expect(h.get('content-disposition')).toBe('inline');
      expect(h.get('cache-control')).toBe('private, max-age=3600');
    }
  });

  it('takes a set whose zip is over 2 MiB (the JSON body default): twenty pictures of 200 KiB, stored', async () => {
    const f: Record<string, Uint8Array | string | [Uint8Array, object]> = {
      'set.yaml': manifest(),
    };
    for (const [i, k] of GLYPH_KEYS.entries())
      f[`${k}.svg`] = [
        enc(`${svg(i).slice(0, -6)}<desc>${'x'.repeat(200 * 1024)}</desc></svg>`),
        { level: 0 },
      ];
    const z = zip(f);
    expect(z.length).toBeGreaterThan(2 * 1024 * 1024);
    expect(((await (await validate(z)).json()) as GlyphReview).findings).toEqual([]);
    expect((await install(z)).status).toBe(201);
  });

  it('types a PNG and a WebP by their bytes, whatever the zip said', async () => {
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
    const f = good();
    delete f['tzolkin-imix.svg'];
    delete f['tzolkin-ik.svg'];
    f['set.yaml'] = manifest()
      .replace('tzolkin-imix.svg', 'a.png')
      .replace('tzolkin-ik.svg', 'b.webp');
    expect((await install(zip({ ...f, 'a.png': png, 'b.webp': webp }))).status).toBe(201);
    const type = async (k: string) =>
      (await admin.get(`/api/glyph-sets/mine/${k}`)).headers.get('content-type');
    expect([await type('tzolkin-imix'), await type('tzolkin-ik')]).toEqual([
      'image/png',
      'image/webp',
    ]);
  });

  it('writes one audit event: the set id, the licence, the sha256 of the zip and acknowledged, and nothing else', async () => {
    const z = zip(good());
    await install(z);
    const rows = await audit();
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect([row?.action, row?.target_type, row?.target_id, row?.actor]).toEqual([
      'glyph_set.install',
      'glyph_set',
      'mine',
      'user',
    ]);
    expect(row?.details).toEqual({
      set_id: 'mine',
      licence: 'CC-BY-4.0',
      sha256: createHash('sha256').update(z).digest('hex'),
      acknowledged: true,
    });
    // the name and the attribution of the set, and the file names, are not in it
    expect(JSON.stringify(row)).not.toMatch(/My signs|My own drawings|tzolkin|\.svg/);
  });

  it('refuses an id that exists unless replace=true, and a refusal changes nothing', async () => {
    await install(zip(good(0)));
    for (const fields of [{ ack: 'true' }, { ack: 'true', replace: 'false' }]) {
      const res = await install(zip(good(100)), fields);
      expect(res.status).toBe(422);
      const p = (await res.json()) as Problem;
      expect([p.code, p.errors?.[0]?.code, p.errors?.[0]?.pointer]).toEqual([
        'VALIDATION_FAILED',
        'GLYPH_SET_EXISTS',
        '/body/replace',
      ]);
    }
    expect(await (await admin.get('/api/glyph-sets/mine/tzolkin-imix')).text()).toBe(svg(0));
    expect(onDisk()).toEqual(['mine']);
    expect((await audit()).map((r) => r.action)).toEqual(['glyph_set.install']);
  });

  it('replaces the set when replace=true: the new pictures, one folder, a replace audit event', async () => {
    await install(zip(good(0)));
    const z = zip(good(100));
    const res = await install(z, { ack: 'true', replace: 'true' });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: 'mine', replaced: true });
    expect(await (await admin.get('/api/glyph-sets/mine/tzolkin-imix')).text()).toBe(svg(100));
    expect(onDisk()).toEqual(['mine']);
    const actions = (await audit())
      .map((r) => r.action)
      .sort();
    expect(actions).toEqual(['glyph_set.install', 'glyph_set.replace']);
    expect((await audit()).find((r) => r.action === 'glyph_set.replace')?.details).toMatchObject({
      sha256: createHash('sha256').update(z).digest('hex'),
      acknowledged: true,
    });
  });

  it('replace=true on an id that is not there is a plain install', async () => {
    const res = await install(zip(good()), { ack: 'true', replace: 'true' });
    expect(await res.json()).toEqual({ id: 'mine', replaced: false });
  });
});

describe('DELETE /api/glyph-sets/:id', () => {
  it('deletes an installed set, lists it no more, and writes an audit event', async () => {
    await install(zip(good()));
    const res = await admin.delete('/api/glyph-sets/mine');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'mine', deleted: true });
    expect(await listed()).toEqual([]);
    expect(onDisk()).toEqual([]);
    expect((await admin.get('/api/glyph-sets/mine/tzolkin-imix')).status).toBe(404);
    const del = (await audit()).find((r) => r.action === 'glyph_set.delete');
    expect([del?.target_id, del?.details]).toEqual(['mine', { set_id: 'mine' }]);
  });

  it('cannot delete the built-in set, and a set that is not there is a plain 404', async () => {
    const res = await admin.delete('/api/glyph-sets/mesoamerican-daysign');
    expect(res.status).toBe(422);
    expect(((await res.json()) as Problem).errors?.[0]?.code).toBe('GLYPH_SET_BUILTIN');
    expect((await admin.delete('/api/glyph-sets/nothing-here')).status).toBe(404);
    expect(await audit()).toEqual([]);
  });

  it('cleans up a folder that fails its checks (it is not listed, but it is there)', async () => {
    mkdirSync(join(root(), 'broken'), { recursive: true });
    writeFileSync(join(root(), 'broken', 'set.yaml'), 'nonsense');
    expect(await listed()).toEqual([]);
    expect((await admin.delete('/api/glyph-sets/broken')).status).toBe(200);
    expect(onDisk()).toEqual([]);
  });

  it('only ever deletes inside the glyph-sets folder: an id that could be a path is refused', async () => {
    mkdirSync(join(root(), 'keep'), { recursive: true });
    writeFileSync(join(s.dir, 'precious.txt'), 'x');
    for (const id of ['..', '.', '%2e%2e', 'a%2Fb', '..%2F..%2Fx', 'Mine', '.incoming-x']) {
      const res = await admin.delete(`/api/glyph-sets/${id}`);
      expect(res.status, id).toBeGreaterThanOrEqual(400);
      expect(res.status, id).toBeLessThan(500);
    }
    expect(onDisk()).toEqual(['keep']);
    expect(existsSync(join(s.dir, 'precious.txt'))).toBe(true);
  });
});

describe('what the logs hold', () => {
  it('nothing about a set: not its name, its credits, an id or a file name', async () => {
    await install(zip(good(0, { name: `"${CANARY} Secret"` })));
    await admin.get('/api/glyph-sets/mine/tzolkin-imix');
    await install(zip(good(0)));
    await admin.delete('/api/glyph-sets/mine');
    const text = lines.join('\n');
    expect(text).not.toMatch(new RegExp(`${CANARY}|Secret|My signs|\\bmine\\b|tzolkin|set\\.yaml`));
  });
});
