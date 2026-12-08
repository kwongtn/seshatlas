// Diagram packs on the server (CP-3, ADR-0134 items 6, 7, 9): the instance-wide list and file routes, the review of a zip, the import with
// its acknowledgement and audit event, and the person's own choice (`chart_diagrams`). The three reference packs are installed through the
// real install path; every hostile zip is built in memory. A pack is data of the instance, a choice is data of one account.
import { join } from 'node:path';
import type { DiagramImportReview, DiagramPackFiles, DiagramPackList } from '@seshatlas/core';
import { AppError, DiagramAck, type LoadedMethod } from '@seshatlas/core';
import { DIAGRAM_RESPONSIBILITY_KEY } from '@seshatlas/core/chartviz';
import { readPackDir } from '@seshatlas/core/node';
import { eq } from 'drizzle-orm';
import { strToU8, zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, packs } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { installedDiagrams, resolveDiagramKind } from './installed.js';
import { diagramGate } from './review.js';

const EX = join(import.meta.dirname, '../../../../packages/packs/examples/diagram');
const GUIDES = join(import.meta.dirname, '../../../../packages/packs/guides');
const CANARY = 'CANARY-7f3a';
const SECTORS = 'diagram-eight-sectors';
const CENTRES = 'diagram-nine-centres';
const NUMERALS = 'diagram-maya-numerals';
const KIND = {
  [SECTORS]: 'pack:diagram-eight-sectors/eight-sectors',
  [CENTRES]: 'pack:diagram-nine-centres/nine-centres',
  [NUMERALS]: 'pack:diagram-maya-numerals/long-count-numerals',
} as const;
const DIRS = {
  [SECTORS]: 'feng-shui-compass',
  [CENTRES]: 'human-design-centres',
  [NUMERALS]: 'maya-numerals',
} as const;

type Files = Map<string, Uint8Array>;
const text = (b: Uint8Array | undefined) => new TextDecoder().decode(b);
const source = (id: keyof typeof DIRS): Promise<Files> => readPackDir(join(EX, DIRS[id]));
/** A copy of a pack with one text file rewritten. */
const edited = (files: Files, path: string, fn: (t: string) => string): Files =>
  new Map(files).set(path, strToU8(fn(text(files.get(path)))));
const zip = (files: Files | Record<string, Uint8Array>): Uint8Array =>
  zipSync(files instanceof Map ? Object.fromEntries(files) : files, {
    mtime: new Date(2020, 0, 1),
  });
const form = (bytes: Uint8Array, fields: Record<string, string> = {}) => {
  const f = new FormData();
  f.set(
    'file',
    new File([bytes as Uint8Array<ArrayBuffer>], 'pack.zip', { type: 'application/zip' }),
  );
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

interface Problem {
  code: string;
  errors?: { code: string; detail?: string; pointer?: string }[];
}

let s: TestServer;
let admin: TestClient;
let bea: TestClient;
let cy: TestClient;
const validate = (bytes: Uint8Array, c = admin) =>
  c.request('POST', '/api/chart-diagrams/validate', { form: form(bytes) });
const importZip = (
  bytes: Uint8Array,
  fields: Record<string, string> = { ack: 'true' },
  c = admin,
) => c.request('POST', '/api/packs/import', { form: form(bytes, fields) });
const list = async (c = admin) => (await c.ok<DiagramPackList>(c.get('/api/chart-diagrams'))).items;
const review = async (bytes: Uint8Array) =>
  (await admin.ok<DiagramImportReview>(validate(bytes))) as DiagramImportReview;
const rows = /*@m11*/async () => await s.ctx.db.rows(s.ctx.db.select().from(packs));
const audits = /*@m11*/async () => await s.ctx.db.rows(s.ctx.db.select().from(auditEvents));
const diagramAudits = /*@m11*/async () => (await audits()).filter((a) => a.action.startsWith('pack.'));
const install = async (id: keyof typeof DIRS) => {
  const res = await importZip(zip(await source(id)));
  expect(res.status, await res.clone().text()).toBe(201);
};
const settingsOf = async (c: TestClient) =>
  c.ok<Record<string, unknown> & { chart_diagrams?: { kinds: string[] } }>(c.get('/api/settings'));
/** The whole settings document back with the diagram choice replaced (the PUT takes the whole document). */
async function putKinds(c: TestClient, kinds: string[] | undefined, status = 200) {
  const cur = await settingsOf(c);
  const { ics_feed_url: _i, updated_at: _u, providers: _p, chart_diagrams: _d, ...doc } = cur;
  const res = await c.put('/api/settings', {
    ...doc,
    ...(kinds ? { chart_diagrams: { kinds } } : {}),
  });
  expect(res.status, await res.clone().text()).toBe(status);
  return res;
}
const reload = async () => await s.ctx.packs.reload();

beforeAll(async () => {
  s = await testServer();
  admin = s.client;
  await admin.setup();
  bea = await s.addUser({ name: 'Bea' });
  cy = await s.addUser({ name: 'Cy' });
}, 60_000);
afterAll(() => s.close());

describe('who may use the routes', () => {
  it('the list and the files need a session; the review is for an administrator; the import too', async () => {
    const anon = s.newClient();
    await anon.get('/api/session');
    expect((await anon.get('/api/chart-diagrams')).status).toBe(401);
    expect((await anon.get(`/api/chart-diagrams/${SECTORS}`)).status).toBe(401);
    expect((await validate(zip({ 'a.txt': strToU8('x') }), anon)).status).toBe(401);
    expect((await importZip(zip({ 'a.txt': strToU8('x') }), { ack: 'true' }, anon)).status).toBe(
      401,
    );
    for (const res of [
      await validate(zip({ 'a.txt': strToU8('x') }), bea),
      await importZip(zip(await source(SECTORS)), { ack: 'true' }, bea),
    ]) {
      expect(res.status).toBe(403);
      expect(((await res.json()) as Problem).code).toBe('ADMIN_ONLY');
    }
    expect((await rows()).filter((r) => r.pack_id.startsWith('diagram-'))).toEqual([]);
  });

  it('with nothing installed the list is empty and a ref is a plain 404', async () => {
    expect(await list(bea)).toEqual([]);
    for (const ref of [SECTORS, `${SECTORS}%401.0.0`, 'nope', 'iching-default'])
      expect((await bea.get(`/api/chart-diagrams/${ref}`)).status, ref).toBe(404);
  });
});

describe('the review of a zip', () => {
  it.each([SECTORS, CENTRES, NUMERALS] as const)(
    '%s: the credits, the options and the sentence, and nothing is written',
    async (id) => {
      const before = { packs: (await rows()).length, audit: (await audits()).length };
      const r = await review(zip(await source(id)));
      expect(r).toMatchObject({
        ok: true,
        id,
        diagram: true,
        problems: [],
        responsibility: DIAGRAM_RESPONSIBILITY_KEY,
        needs_ack: true,
      });
      expect(r.summary).toMatchObject({
        id,
        version: '1.0.0',
        installed_at: null,
        enabled: false,
        use: 'shared',
        shareable: true,
        has_guide: false,
      });
      expect(r.summary?.kinds.map((k) => k.kind)).toEqual([KIND[id]]);
      expect(r.summary?.credits.length).toBeGreaterThan(0);
      expect(r.summary?.credits[0]).toMatchObject({
        what: 'layout',
        licence: 'CC0-1.0',
        author: 'The Seshatlas project',
        use: 'shared',
      });
      expect({ packs: (await rows()).length, audit: (await audits()).length }).toEqual(before);
    },
  );

  it('shows the P2 lint of the pack strings as warnings, by place and word and never the string, and does not refuse', async () => {
    const files = edited(await source(SECTORS), 'diagram.yaml', (t) =>
      t
        .replace('text: "South at top"', 'text: "you will find luck"')
        .replace('"South at top"', '"you will find luck"'),
    );
    const r = await review(zip(files));
    expect(r.ok).toBe(true);
    expect(r.warnings.length).toBeGreaterThan(0);
    for (const w of r.warnings) {
      expect(w).toMatchObject({ code: 'DIAGRAM_P2_LINT', file: './diagram.yaml' });
      expect(JSON.stringify(w)).not.toContain('you will find luck');
    }
    expect(r.warnings.map((w) => w.category)).toContain('second-person');
  });

  it('a pack that shows its personal-use credit is listed as not shareable', async () => {
    const files = edited(await source(SECTORS), 'diagram.yaml', (t) =>
      t.replace('CC0", use: shared }', 'CC0", use: personal }'),
    );
    const r = await review(zip(files));
    expect(r.summary).toMatchObject({ use: 'personal', shareable: false });
  });

  it('takes a zip as large as the pack import does (3 MiB here, more than the default body limit), and no larger', async () => {
    const big = new Map(await source(SECTORS)).set(
      'ATTRIBUTION.md',
      strToU8('a'.repeat(3 * 1024 * 1024)),
    );
    const bytes = zipSync(Object.fromEntries(big), { level: 0 });
    expect(bytes.byteLength).toBeGreaterThan(3 * 1024 * 1024);
    expect((await validate(bytes)).status).toBe(200);
    // over the limit by its declared length: refused before the body is read
    const huge = await admin.request('POST', '/api/chart-diagrams/validate', {
      body: 'x',
      headers: {
        'content-type': 'multipart/form-data; boundary=x',
        'content-length': String(129 * 1024 * 1024),
      },
    });
    expect(huge.status).toBe(413);
  });

  it('a zip that is not one diagram pack is a review with a problem, never an install', async () => {
    const deck = await readPackDir(
      join(import.meta.dirname, '../../../../fixtures/packs/valid/round-deck'),
    );
    const r = await review(zip(deck));
    expect(r).toMatchObject({ ok: false, summary: null, diagram: false });
    expect(r.problems[0]?.message).toMatch(/not one diagram pack/);
    // A deck that does not read at all is not a diagram pack either: the ordinary import flow shows its report.
    const broken = new Map(deck);
    broken.set('deck.yaml', new TextEncoder().encode('not: [valid'));
    expect(await review(zip(broken))).toMatchObject({ ok: false, diagram: false });
    // A zip whose method.yaml names the diagram adapter but does not read is still a diagram pack's problem.
    const bad = await source(SECTORS);
    bad.set('diagram.yaml', new TextEncoder().encode('schema: [broken'));
    expect(await review(zip(bad))).toMatchObject({ ok: false, diagram: true });
    const two = new Map<string, Uint8Array>();
    for (const [id, dir] of [
      [SECTORS, 'a'],
      [CENTRES, 'b'],
    ] as const)
      for (const [p, b] of await source(id)) two.set(`${dir}/${p}`, b);
    expect((await review(zip(two))).ok).toBe(false);
  });
});

describe('every refusal, once, with a hostile zip', () => {
  const deep = `${'{ fn: add, args: [1, '.repeat(100)}1${']}'.repeat(100)}`;
  const cases: [string, (f: Files) => Files, RegExp][] = [
    [
      'a pointer outside `reads`',
      (f) =>
        edited(f, 'diagram.yaml', (t) =>
          t.replace('{ ptr: /kua/number }', `{ ptr: /kua/${CANARY} }`),
        ),
      /reads/,
    ],
    [
      'a golden SVG file',
      (f) =>
        new Map(f).set('golden/eight.svg', strToU8('<svg xmlns="http://www.w3.org/2000/svg"/>')),
      /not a file type/,
    ],
    [
      'a non-ASCII attribution',
      (f) =>
        edited(f, 'diagram.yaml', (t) =>
          t.replace('Layout by the Seshatlas project, CC0', `Layout by Sésame 😀 ${CANARY}`),
        ),
      /attribution/,
    ],
    [
      'an expression 100 levels deep',
      (f) =>
        edited(f, 'diagram.yaml', (t) =>
          t.replace(
            'size: 10, tone: muted, anchor: start }',
            `size: ${deep}, tone: muted, anchor: start }`,
          ),
        ),
      /nested deeper/,
    ],
    [
      'a duplicate YAML key',
      (f) =>
        edited(f, 'diagram.yaml', (t) =>
          t.replace('kind: eight-sectors', `kind: eight-sectors\nkind: ${CANARY}`),
        ),
      /unique/,
    ],
    [
      'a colour where a tone belongs',
      (f) =>
        edited(f, 'diagram.yaml', (t) =>
          t.replace('tone: line.strong, width: 1.5 }', 'tone: "#ff0000", width: 1.5 }'),
        ),
      /tone/,
    ],
    [
      'an address field',
      (f) =>
        edited(f, 'diagram.yaml', (t) =>
          t.replace('key: "ring.outer"', `key: "ring.outer", href: "https://${CANARY}.example/x"`),
        ),
      /address/,
    ],
    ['a zip bomb', () => new Map([['diagram.yaml', new Uint8Array(4 * 1024 * 1024)]]), /zip bomb/],
  ];

  it.each(cases)(
    '%s: a review with a finding and no summary; the import is 422 and installs nothing',
    async (_n, make, message) => {
      const bytes = zip(make(await source(SECTORS)));
      const before = { packs: (await rows()).length, audit: (await audits()).length };
      const res = await validate(bytes);
      expect(res.status).toBe(200);
      const body = await res.text();
      const r = JSON.parse(body) as DiagramImportReview;
      expect(r).toMatchObject({
        ok: false,
        summary: null,
        warnings: [],
        diagram: true,
        needs_ack: true,
      });
      expect(r.problems.length).toBeGreaterThan(0);
      expect(r.problems.map((p) => p.message).join(' ')).toMatch(message);
      for (const p of r.problems) expect(p.code).toBe('SCHEMA');
      // the values of the pack are never echoed
      expect(body).not.toContain(CANARY);
      expect(body).not.toContain('Sésame');
      const imp = await importZip(bytes);
      expect(imp.status).toBe(422);
      const err = (await imp.json()) as Problem;
      expect(err.code).toBe('PACK_INVALID');
      expect(JSON.stringify(err)).not.toContain(CANARY);
      expect({ packs: (await rows()).length, audit: (await audits()).length }).toEqual(before);
      expect(await list(bea)).toEqual([]);
    },
  );
});

describe('the import', () => {
  it('needs the acknowledgement: without it, or with anything but "true", nothing is installed', async () => {
    const bytes = zip(await source(SECTORS));
    const res = await importZip(bytes, {});
    expect(res.status).toBe(422);
    const err = (await res.json()) as Problem;
    expect(err.code).toBe('DIAGRAM_ACK_REQUIRED');
    expect(err.errors).toEqual([
      { code: 'DIAGRAM_ACK_REQUIRED', detail: DIAGRAM_RESPONSIBILITY_KEY, pointer: '/body/ack' },
    ]);
    for (const ack of ['false', 'yes', '1', ''])
      expect((await importZip(bytes, { ack })).status, ack).toBe(422);
    expect((await rows()).filter((r) => r.pack_id === SECTORS)).toEqual([]);
    expect(await diagramAudits()).toEqual([]);
  });

  it('a pack that is not a diagram pack needs no acknowledgement', async () => {
    const deck = await readPackDir(
      join(import.meta.dirname, '../../../../fixtures/packs/valid/round-deck'),
    );
    const res = await importZip(zip(deck), {});
    expect(res.status).toBe(201);
    const last = (await diagramAudits()).at(-1);
    expect(last?.details).toMatchObject({ kind: 'deck', source: 'import' });
    expect(last?.details).not.toHaveProperty('acknowledged');
  });

  it('installs the three reference packs; the audit event holds the acknowledgement and nothing else of the pack', async () => {
    for (const id of [SECTORS, CENTRES, NUMERALS] as const) {
      const before = (await diagramAudits()).length;
      await install(id);
      const event = (await diagramAudits()).slice(before);
      expect(event).toHaveLength(1);
      const row = (await rows()).find((r) => r.pack_id === id);
      const a = event[0];
      expect(a).toMatchObject({
        action: 'pack.import',
        target_type: 'pack',
        target_id: `${id}@1.0.0`,
      });
      expect(Object.keys(a?.details ?? {}).sort()).toEqual(
        ['acknowledged', 'credits', 'hash', 'id', 'version'].sort(),
      );
      expect(DiagramAck.parse(a?.details)).toMatchObject({
        id,
        version: '1.0.0',
        hash: row?.checksum,
        acknowledged: true,
      });
      for (const c of DiagramAck.parse(a?.details).credits)
        expect(Object.keys(c).sort()).toEqual(['licence', 'use', 'what']);
      // no pack text in the event
      expect(JSON.stringify(a?.details)).not.toMatch(/Seshatlas project|diagram\.yaml|nodes/);
    }
  });

  it('lists the packs to every account, newest version first by id, with the flag a picker shows', async () => {
    const mine = await list(admin);
    expect(mine.map((p) => p.id)).toEqual([NUMERALS, CENTRES, SECTORS].sort());
    expect(await list(bea)).toEqual(mine);
    expect(await list(cy)).toEqual(mine);
    for (const p of mine)
      expect(p).toMatchObject({
        enabled: true,
        use: 'shared',
        shareable: true,
        has_guide: false,
        version: '1.0.0',
      });
    expect(mine.every((p) => p.installed_at !== null)).toBe(true);
    // an installed pack is also what the review says it will be, apart from the two fields that mark an installed one
    for (const id of [SECTORS, CENTRES, NUMERALS] as const) {
      const r = await review(zip(await source(id)));
      expect({ ...r.summary, installed_at: null, enabled: false }).toEqual({
        ...mine.find((p) => p.id === id),
        installed_at: null,
        enabled: false,
      });
    }
  });

  it('serves the pack files as text with the checksum, by id or by pinned ref, to any account', async () => {
    const row = (await rows()).find((r) => r.pack_id === NUMERALS);
    for (const ref of [NUMERALS, `${NUMERALS}%401.0.0`]) {
      const f = await bea.ok<DiagramPackFiles>(bea.get(`/api/chart-diagrams/${ref}`));
      expect(f.hash).toBe(row?.checksum);
      expect(f.summary.id).toBe(NUMERALS);
      expect(Object.keys(f.files).sort()).toEqual([
        './art.yaml',
        './diagram.yaml',
        './samples/extremes.json',
        './samples/typical.json',
      ]);
      const src = await source(NUMERALS);
      expect(f.files['./diagram.yaml']).toBe(text(src.get('diagram.yaml')));
      expect(f.files['./samples/typical.json']).toBe(text(src.get('samples/typical.json')));
    }
    expect((await bea.get(`/api/chart-diagrams/${NUMERALS}%409.9.9`)).status).toBe(404);
    expect((await bea.get('/api/chart-diagrams/iching-default')).status).toBe(404);
  });

  it('an identical second import is a conflict-free 409 and writes no second event', async () => {
    const before = (await diagramAudits()).length;
    const res = await importZip(zip(await source(SECTORS)));
    expect(res.status).toBe(409);
    expect(((await res.json()) as Problem).code).toBe('PACK_ALREADY_INSTALLED');
    expect(await diagramAudits()).toHaveLength(before);
  });

  it('refuses on_conflict=rename for a diagram pack (its kind ids carry its id) and installs nothing', async () => {
    const files = edited(await source(SECTORS), 'diagram.yaml', (t) => `${t}\n# changed\n`);
    const before = { packs: (await rows()).length, audit: (await audits()).length };
    const res = await importZip(zip(files), { ack: 'true', on_conflict: 'rename' });
    expect(res.status).toBe(422);
    const err = (await res.json()) as Problem;
    expect(err.code).toBe('VALIDATION_FAILED');
    expect(err.errors).toEqual([
      expect.objectContaining({ code: 'DIAGRAM_PACK_RENAME', pointer: '/body/on_conflict' }),
    ]);
    expect({ packs: (await rows()).length, audit: (await audits()).length }).toEqual(before);
  });

  it('a different file under the same id and version is a PACK_CONFLICT until the importer says replace, and a replace keeps the acknowledgement', async () => {
    const files = edited(await source(SECTORS), 'ATTRIBUTION.md', (t) => `${t}\nSecond edition.\n`);
    const res = await importZip(zip(files));
    expect(res.status).toBe(409);
    expect(((await res.json()) as Problem).code).toBe('PACK_CONFLICT');
    const ok = await importZip(zip(files), { ack: 'true', on_conflict: 'replace' });
    expect(ok.status, await ok.clone().text()).toBe(201);
    const a = (await diagramAudits()).at(-1);
    expect(a?.action).toBe('pack.replace');
    expect(DiagramAck.parse(a?.details).hash).toBe(
      (await rows()).find((r) => r.pack_id === SECTORS)?.checksum,
    );
    expect((await importZip(zip(files), { on_conflict: 'replace' })).status).toBe(422);
  });
});

describe('the gate of the import, on its own', () => {
  it('asks again for the acknowledgement and reviews the pack again, whatever the reader said', /*@m11*/async () => {
    const good = (await rows()).find((r) => r.pack_id === SECTORS)?.loaded as LoadedMethod;
    const bad = structuredClone(good);
    bad.data['./diagram.yaml'] = { ...(bad.data['./diagram.yaml'] as object), nodes: 'not a list' };
    const code = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        return e instanceof AppError ? e.code : 'other';
      }
      return 'none';
    };
    const opts = { ack: true, rename: false };
    expect(code(() => diagramGate(s.ctx, [good], { ...opts, ack: undefined }))).toBe(
      'DIAGRAM_ACK_REQUIRED',
    );
    expect(code(() => diagramGate(s.ctx, [bad], opts))).toBe('PACK_INVALID');
    expect(code(() => diagramGate(s.ctx, [good], { ...opts, rename: true }))).toBe(
      'VALIDATION_FAILED',
    );
    expect(code(() => diagramGate(s.ctx, [good], opts))).toBe('none');
    // no diagram pack in the zip: nothing to ask, whatever the flags say
    expect(code(() => diagramGate(s.ctx, [], { ack: undefined, rename: true }))).toBe('none');
  });
});

describe('the person chooses; installing adds nothing', () => {
  it("a new pack is in nobody's choice, and each account keeps its own", async () => {
    for (const c of [admin, bea, cy]) expect((await settingsOf(c)).chart_diagrams).toBeUndefined();
    await putKinds(bea, [KIND[SECTORS], KIND[NUMERALS]]);
    await putKinds(cy, [KIND[CENTRES]]);
    expect((await settingsOf(bea)).chart_diagrams).toEqual({
      kinds: [KIND[SECTORS], KIND[NUMERALS]],
    });
    expect((await settingsOf(cy)).chart_diagrams).toEqual({ kinds: [KIND[CENTRES]] });
    expect((await settingsOf(admin)).chart_diagrams).toBeUndefined();
    // the list is the same for all three
    expect(await list(admin)).toEqual(await list(bea));
    // a whole-document save that leaves the group out keeps the stored choice (N12)
    const cur = await settingsOf(bea);
    const { ics_feed_url: _i, updated_at: _u, providers: _p, chart_diagrams: _d, ...doc } = cur;
    await bea.ok(bea.put('/api/settings', doc));
    expect((await settingsOf(bea)).chart_diagrams?.kinds).toHaveLength(2);
  });

  it("installing a further pack or a newer version changes nobody's choice", async () => {
    const before = await Promise.all(
      [admin, bea, cy].map(async (c) => (await settingsOf(c)).chart_diagrams),
    );
    const v2 = edited(await source(SECTORS), 'method.yaml', (t) =>
      t.replace('version: 1.0.0', 'version: 1.0.1'),
    );
    expect((await importZip(zip(v2))).status).toBe(201);
    const after = await Promise.all(
      [admin, bea, cy].map(async (c) => (await settingsOf(c)).chart_diagrams),
    );
    expect(after).toEqual(before);
    // the newest version is the one listed, and the choice (a kind id, not a version) still points at it
    const sectors = (await list(bea)).filter((p) => p.id === SECTORS);
    expect(sectors.map((p) => p.version)).toEqual(['1.0.1']);
    expect(sectors[0]?.kinds.map((k) => k.kind)).toEqual([KIND[SECTORS]]);
    expect((await settingsOf(bea)).chart_diagrams?.kinds).toContain(KIND[SECTORS]);
    // a pinned older version is still served until it is disabled
    expect((await bea.get(`/api/chart-diagrams/${SECTORS}%401.0.0`)).status).toBe(200);
  });

  it('refuses a kind that no installed, enabled pack draws, with the one reason, and nothing is saved', async () => {
    const before = (await settingsOf(admin)).chart_diagrams;
    for (const [kind, reason] of [
      ['pack:not-installed/anything', 'not_installed'],
      [`pack:${SECTORS}/no-such-picture`, 'not_installed'],
      ['pack:iching-default/x', 'not_installed'],
    ] as const) {
      const res = await putKinds(admin, [KIND[CENTRES], kind], 422);
      const err = (await res.json()) as Problem;
      expect(err.code).toBe('VALIDATION_FAILED');
      expect(err.errors).toEqual([
        { code: 'DIAGRAM_PACK_UNKNOWN', detail: reason, pointer: '/body/chart_diagrams/kinds/1' },
      ]);
    }
    // a word that is not a kind id at all is a schema refusal, not a lookup
    const cur = await settingsOf(admin);
    const { ics_feed_url: _i, updated_at: _u, providers: _p, chart_diagrams: _d, ...doc } = cur;
    expect(
      (await admin.put('/api/settings', { ...doc, chart_diagrams: { kinds: ['western'] } })).status,
    ).toBe(422);
    expect((await settingsOf(admin)).chart_diagrams).toEqual(before);
  });

  it('a disabled, an invalid and an incompatible pack are each refused with their own reason; one already chosen stays', async () => {
    const set = /*@m11*/async (pack: string, patch: Partial<typeof packs.$inferInsert>) => {
      await s.ctx.db.exec(s.ctx.db.update(packs).set(patch).where(eq(packs.pack_id, pack)));
      await reload();
    };
    // disabled
    await set(CENTRES, { enabled: false });
    expect(resolveDiagramKind(s.ctx, KIND[CENTRES], () => '1')).toEqual({
      ok: false,
      reason: 'disabled',
    });
    let err = (await (await putKinds(admin, [KIND[CENTRES]], 422)).json()) as Problem;
    expect(err.errors?.[0]).toMatchObject({
      detail: 'disabled',
      pointer: '/body/chart_diagrams/kinds/0',
    });
    expect((await list(bea)).map((p) => p.id)).not.toContain(CENTRES);
    expect((await bea.get(`/api/chart-diagrams/${CENTRES}`)).status).toBe(404);
    // the choice Cy made earlier is kept, and saving the same choice again is accepted
    expect((await settingsOf(cy)).chart_diagrams).toEqual({ kinds: [KIND[CENTRES]] });
    await putKinds(cy, [KIND[CENTRES]]);
    // ... but adding it to another account is not
    await putKinds(admin, [KIND[CENTRES]], 422);
    await set(CENTRES, { enabled: true });
    await putKinds(admin, [KIND[CENTRES]]);
    await putKinds(admin, []);
    // incompatible: the build's provider version is not the one the pack was written for
    expect(resolveDiagramKind(s.ctx, KIND[CENTRES], () => '99')).toEqual({
      ok: false,
      reason: 'incompatible',
    });
    expect(resolveDiagramKind(s.ctx, KIND[CENTRES], () => undefined)).toEqual({
      ok: false,
      reason: 'incompatible',
    });
    expect(resolveDiagramKind(s.ctx, KIND[CENTRES], () => '1')).toMatchObject({
      ok: true,
      name: 'nine-centres',
    });
    // invalid: the stored form no longer parses clean
    const row = (await rows()).find((r) => r.pack_id === CENTRES);
    const loaded = structuredClone(row?.loaded) as {
      data: Record<string, Record<string, unknown>>;
    };
    loaded.data['./diagram.yaml'] = { ...loaded.data['./diagram.yaml'], kind: 'Not A Kind' };
    await set(CENTRES, { loaded: loaded as never });
    expect(resolveDiagramKind(s.ctx, KIND[CENTRES], () => '1')).toEqual({
      ok: false,
      reason: 'invalid',
    });
    err = (await (await putKinds(admin, [KIND[CENTRES]], 422)).json()) as Problem;
    expect(err.errors?.[0]).toMatchObject({ detail: 'invalid' });
    expect((await list(bea)).map((p) => p.id)).not.toContain(CENTRES);
    // put the row back for the tests that follow
    await set(CENTRES, { loaded: row?.loaded as never });
    expect(resolveDiagramKind(s.ctx, KIND[CENTRES], () => '1').ok).toBe(true);
  });

  it('a pack that is removed leaves the stored choice alone (the page falls back with a note)', async () => {
    await s.ctx.db.exec(s.ctx.db.delete(packs).where(eq(packs.pack_id, NUMERALS)));
    await reload();
    expect((await list(admin)).map((p) => p.id)).not.toContain(NUMERALS);
    expect(resolveDiagramKind(s.ctx, KIND[NUMERALS], () => '1')).toEqual({
      ok: false,
      reason: 'not_installed',
    });
    expect((await settingsOf(bea)).chart_diagrams?.kinds).toContain(KIND[NUMERALS]);
    await putKinds(bea, [KIND[SECTORS], KIND[NUMERALS]]);
    await putKinds(admin, [KIND[NUMERALS]], 422);
  });

  it('a method pack of another adapter that holds diagram files is not a diagram pack', async () => {
    const files = edited(await source(NUMERALS), 'method.yaml', (t) =>
      t
        .replace('id: diagram-maya-numerals', 'id: not-a-diagram')
        .replace('adapter: chart-diagram', 'adapter: freeform'),
    );
    const res = await importZip(zip(files), {});
    expect(res.status, await res.clone().text()).toBe(201);
    expect((await rows()).some((r) => r.pack_id === 'not-a-diagram')).toBe(true);
    expect((await list(bea)).map((p) => p.id)).not.toContain('not-a-diagram');
    expect((await bea.get('/api/chart-diagrams/not-a-diagram')).status).toBe(404);
    expect(resolveDiagramKind(s.ctx, 'pack:not-a-diagram/long-count-numerals', () => '1')).toEqual({
      ok: false,
      reason: 'not_installed',
    });
  });

  it('installedDiagrams lists the enabled newest version of each id that parses clean', /*@m11*/async () => {
    const ids = installedDiagrams(s.ctx).map((d) => `${d.id}@${d.version}`);
    expect(ids).toEqual([`${SECTORS}@1.0.1`, `${CENTRES}@1.0.0`]);
    const d = installedDiagrams(s.ctx)[0];
    expect(d?.hash).toBe(
      (await rows()).find((r) => r.pack_id === SECTORS && r.version === '1.0.1')?.checksum,
    );
    expect(d?.pack.kind).toBe('eight-sectors');
  });
});

describe('a guide pack that names the pack', () => {
  it('turns has_guide on for the pack, in the review and in the list', async () => {
    const guide = await readPackDir(join(GUIDES, 'feng-shui-glossary'));
    const own = new Map<string, Uint8Array>();
    for (const [p, b] of guide) {
      if (p === 'ATTRIBUTION.md') own.set(p, b);
      else
        own.set(
          p,
          strToU8(
            text(b)
              .replaceAll('feng-shui-glossary', 'sectors-guide')
              .replace('id: feng-shui-default, range: "^1.0.0"', `id: ${SECTORS}, range: "^1.0.0"`),
          ),
        );
    }
    const before = (await list(admin)).find((p) => p.id === SECTORS);
    expect(before?.has_guide).toBe(false);
    const res = await importZip(zip(own), {});
    expect(res.status, await res.clone().text()).toBe(201);
    expect((await list(admin)).find((p) => p.id === SECTORS)?.has_guide).toBe(true);
    expect((await list(admin)).find((p) => p.id === CENTRES)?.has_guide).toBe(false);
    expect((await review(zip(await source(SECTORS)))).summary?.has_guide).toBe(true);
  });
});
