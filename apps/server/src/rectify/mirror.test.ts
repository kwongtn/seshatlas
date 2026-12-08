// sqlite-only: raw SQLite handle (sqliteClient)
// MRE cases in the mirror and in the backup (brief D3, ADR-0104): export -> empty database -> export again is byte-identical, answers with their
// history, settings, selection and saved versions survive, the cache and windows are not written, a person missing from the mirror is a report line,
// a bad or purged case file is refused by name, a backup carries both tables, and none of it puts case text into an audit row or a log line.
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import { promisify } from 'node:util';
import {
  CaseSummaryCache,
  type CaseView,
  type EntityView,
  newId,
  RECTIFY_ENGINE_VERSION,
} from '@seshatlas/core';
import { asc, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { backup } from '../backup/backup.js';
import { loadConfig } from '../config.js';
import { createContext } from '../context.js';
import {
  auditEvents,
  rectificationCaseRevisions,
  rectificationCases,
  tombstones,
} from '../db/schema.js';
import { sqliteClient } from '../db/sqlite.js';
import { createLogger } from '../log.js';
import { exportMirror } from '../mirror/export.js';
import { MirrorError } from '../mirror/format.js';
import { importMirror } from '../mirror/import.js';
import { T0, type TestServer, testServer } from '../test/harness.js';
import { caseRow, writeRevision } from './store.js';

const run = promisify(execFile);
const BASE = '/api/rectify/cases';
// Text that would break a naive file format: marker lookalikes, a fence, a front matter rule, indentation, trailing blanks, CJK.
const TRICKY =
  'line one\n<!-- /answers -->\n```\n---\n  indented <!-- x --> \\<!-\n\ntrailing  \n八字 ☯\n';
const NOTES = `Notes: ${TRICKY}<!-- /notes -->\n`;
const TITLE = 'Zebra <!-- case --> 八字';

const lines: string[] = [];
let a: TestServer;
let b: TestServer;
let out: string;
let alexId = '';
let one = '';
let three = '';

const day = (weekday: number) => ({ state: 'answered', value: { kind: 'weekday', weekday } });
const casesOf = async (s: TestServer) =>
  await s.ctx.db.rows(
    s.ctx.db.select().from(rectificationCases).orderBy(asc(rectificationCases.id)),
  );
const versionsOf = async (s: TestServer) =>
  await s.ctx.db.rows(
    s.ctx.db.select().from(rectificationCaseRevisions).orderBy(asc(rectificationCaseRevisions.id)),
  );
const saveVersion = async (
  s: TestServer,
  id: string,
  reason: 'leave' | 'manual' | 'adopt',
  extra = {},
) =>
  await s.ctx.db.tx(async (tx) => {
    const row = await caseRow(tx, id);
    if (!row) throw new Error('no such case');
    return await writeRevision(s.ctx, tx, row, reason, extra);
  });

/** Every file of a tree, path -> text; index.yaml without its exported_at line. */
async function tree(root: string): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  for (const name of (await readdir(root, { recursive: true, withFileTypes: true }))
    .filter((d) => d.isFile())
    .map((d) => join(d.parentPath, d.name).slice(root.length + 1))
    .sort()) {
    const text = await readFile(join(root, name), 'utf8');
    files.set(name, name === 'index.yaml' ? text.replace(/^exported_at: .*$/m, '') : text);
  }
  return files;
}
const caseFiles = (t: Map<string, string>) => [...t.keys()].filter((f) => f.startsWith('cases/'));

beforeAll(async () => {
  out = await mkdtemp(join(tmpdir(), 'seshatlas-mre-mirror-'));
  const sink = new Writable({
    write(chunk, _enc, done) {
      lines.push(String(chunk));
      done();
    },
  });
  a = await testServer({}, { log: createLogger('trace', sink) });
  b = await testServer({}, { log: createLogger('trace', sink) });
  const c = a.client;
  await c.setup();
  alexId = (
    await c.ok<EntityView>(c.post('/api/entities', { type: 'person', name: 'Alex Tan' }), 201)
  ).id;

  // Case 1: a person, places, an answer with history, tricky text, notes and two saved versions.
  one = (
    await c.ok<CaseView>(
      c.post(BASE, {
        title: TITLE,
        entity_id: alexId,
        settings: {
          range: { from: '1980-01-01', to: '1999-12-31', entered_as: 'solar' },
          places: [
            { id: 'p1', name: 'Kuala Lumpur', lat: 3.1, lon: 101.7, tz: 'Asia/Kuala_Lumpur' },
          ],
          gender: 'female',
        },
        answers: { weekday: day(3), skipped: { state: 'skipped' } },
      }),
      201,
    )
  ).id;
  a.advance(1500);
  await c.ok(c.patch(`${BASE}/${one}`, { answers: { weekday: day(5) } }));
  a.advance(1500);
  await c.ok(
    c.patch(`${BASE}/${one}`, {
      notes: NOTES,
      answers: {
        weekday: day(6),
        story: { state: 'answered', value: { kind: 'text', text: TRICKY } },
        wedding: {
          state: 'answered',
          value: {
            kind: 'event',
            category: 'marriage',
            date: '2005-06',
            note: '<!-- note --> ---',
          },
          confidence: 'think_so',
        },
      },
    }),
  );
  await saveVersion(a, one, 'manual');
  a.advance(1500);
  await saveVersion(a, one, 'leave');

  // Case 2: nothing but a title.
  a.advance(1500);
  await c.ok(c.post(BASE, { title: 'Quokka two' }), 201);

  // Case 3: archived, a chosen window, a cached summary, an Adopt version, in the trash.
  a.advance(1500);
  three = (await c.ok<CaseView>(c.post(BASE, { title: 'Quokka three', entity_id: alexId }), 201))
    .id;
  await c.ok(
    c.patch(`${BASE}/${three}`, {
      status: 'archived',
      selection: {
        start: 631_152_000_000,
        end: 631_155_600_000,
        variant: null,
        selected_at: '2026-10-31T17:48:00+08:00',
      },
    }),
  );
  await saveVersion(a, three, 'adopt', {
    previous_birth: { datetime: '1990-01-01T10:00:00', tz: 'Asia/Kuala_Lumpur' },
  });
  await a.ctx.db.exec(
    a.ctx.db
      .update(rectificationCases)
      .set({
        deleted_at: '2026-11-01T09:00:00+08:00',
        input_hash: 'a'.repeat(64),
        summary: CaseSummaryCache.parse({
          input_hash: 'a'.repeat(64),
          engine_version: RECTIFY_ENGINE_VERSION,
          stage: 'hard',
          runner: 'browser-worker',
          capabilities: [],
          computed_at: '2026-10-31T17:48:00+08:00',
          measure: { total_ms: 3_600_000, windows: 1, days: 1, hours_per_day: 1 },
          best: [{ start: 631_152_000_000, end: 631_155_600_000 }],
          conflicts: 0,
        }),
      })
      .where(eq(rectificationCases.id, three)),
  );
}, 60_000);

afterAll(async () => {
  await a?.close();
  await b?.close();
  await rm(out, { recursive: true, force: true });
});

describe('MRE cases in the mirror', () => {
  it('writes one file per case with the contract front matter, and never the cache or the windows', async () => {
    await exportMirror(a.ctx, join(out, 'a'));
    const t = await tree(join(out, 'a'));
    expect(caseFiles(t)).toHaveLength(3);
    for (const f of caseFiles(t))
      expect(f).toMatch(/^cases\/2026-10-31-[a-z0-9-]+-[0-9a-z]{8}\.md$/);
    const file = [...t].find(([f]) => f.includes('-zebra-case-'))?.[1] ?? '';
    expect(file.startsWith('---\nschema: seshatlas/rectify-case/v1\nid: ')).toBe(true);
    expect(file).toContain('entity: "[[entities/alex-tan]]"');
    expect(file).toContain(`entity_id: ${alexId}`);
    expect(file).toContain('\n<!-- answers -->\n```yaml\n');
    expect(file).toMatch(/<!-- version id=\S+ revision=\d+ reason=manual created=\S+ -->/);
    expect(file).toMatch(/<!-- version id=\S+ revision=\d+ reason=leave created=\S+ -->/);
    // Nothing of the lookalike text is a real marker: only ours are.
    expect(file).toContain('<!\\-- /answers -->');
    // The third case (trashed, with a summary) carries deleted_at, the selection and no cache.
    const third = [...t].find(([f]) => f.includes('-quokka-three-'))?.[1] ?? '';
    expect(third).toContain('deleted_at: 2026-11-01T09:00:00+08:00');
    expect(third).toContain('start: 631152000000');
    expect(third).toContain(`input_hash: ${'a'.repeat(64)}`);
    for (const [f, x] of t)
      if (f.startsWith('cases/')) {
        expect(x).not.toMatch(/computed_at|hours_per_day|windows_total|best:/);
        expect(x).not.toContain('summary');
      }
  });

  it('round trip: export, empty database, export again - same rows, same files', async () => {
    const before = await tree(join(out, 'a'));
    const result = await importMirror(b.ctx, join(out, 'a'));
    expect(result).toMatchObject({ cases: 3, warnings: [], entities: 1 });

    // Rows are equal field by field (key order aside); only the cache is not carried.
    expect(await casesOf(b)).toEqual((await casesOf(a)).map((r) => ({ ...r, summary: null })));
    expect(await versionsOf(b)).toEqual(await versionsOf(a));
    expect(await versionsOf(b)).toHaveLength(3);
    const history = (await casesOf(b)).find((r) => r.title === TITLE)?.answers.weekday?.history;
    expect(history?.map((h) => (h.value?.kind === 'weekday' ? h.value.weekday : null))).toEqual([
      5, 3,
    ]);

    await exportMirror(b.ctx, join(out, 'b'));
    expect(await tree(join(out, 'b'))).toEqual(before);

    // After the person sets a passphrase the API shows the case, derived data absent and flagged.
    await b.client.setup();
    const page = await b.client.ok<{ items: { id: string; stale: string[] }[] }>(
      b.client.get(`${BASE}?deleted=only`),
    );
    expect(page.items.map((i) => i.id)).toEqual([three]);
    expect(page.items[0]?.stale).toContain('no_summary');
    const view = await b.client.ok<CaseView>(b.client.get(`${BASE}/${one}`));
    expect(view.notes).toBe(NOTES);
    expect(view.answers.story?.value).toEqual({ kind: 'text', text: TRICKY });
  });

  it('a person missing from the mirror is a report line, named by short id, not a failure', async () => {
    await cp(join(out, 'a'), join(out, 'gone'), { recursive: true });
    await rm(join(out, 'gone', 'entities', 'alex-tan.md'));
    const c = await testServer();
    try {
      const r = await importMirror(c.ctx, join(out, 'gone'));
      expect(r.cases).toBe(3);
      expect(r.warnings).toHaveLength(2);
      for (const w of r.warnings)
        expect(w).toMatch(/^case [0-9a-z]{8}: its person is not in the mirror/);
      expect(r.warnings.join()).not.toContain('Quokka');
      expect((await casesOf(c)).map((x) => x.entity_id)).toEqual([null, null, null]);
    } finally {
      await c.close();
    }
  });

  it('a case file that fails validation is refused by file name, with nothing imported', async () => {
    const file =
      [...(await tree(join(out, 'a'))).keys()].find((f) => f.includes('-quokka-three-')) ?? '';
    const original = await readFile(join(out, 'a', file), 'utf8');
    const bad: [string, (s: string) => string, RegExp][] = [
      ['status', (s) => s.replace('status: archived', 'status: finished'), /front matter: status/],
      [
        'unknown settings key',
        (s) => s.replace('\nsettings:\n', '\nsettings:\n  evil: 1\n'),
        /settings/,
      ],
      ['no front matter', (s) => s.replace(/^---\n/, ''), /missing YAML front matter/],
      [
        'no answers',
        (s) => s.replace(/<!-- answers -->[\s\S]*?<!-- \/answers -->/, ''),
        /answers block is missing/,
      ],
      ['a bare marker', (s) => `${s}\n<!-- oops -->\n`, /malformed or unclosed marker/],
      [
        'a version newer than the case',
        (s) => s.replace(/^revision: \d+$/m, 'revision: 0'),
        /newer than the case/,
      ],
    ];
    for (const [name, edit, message] of bad) {
      await writeFile(join(out, 'a', file), edit(original));
      const c = await testServer();
      try {
        const err = await importMirror(c.ctx, join(out, 'a')).then(
          () => null,
          (e: unknown) => e as Error,
        );
        expect([name, err instanceof MirrorError]).toEqual([name, true]);
        expect([name, err?.message]).toEqual([name, expect.stringContaining(file)]);
        expect([name, err?.message]).toEqual([name, expect.stringMatching(message)]);
        expect(err?.message).not.toContain(TITLE);
        expect(await casesOf(c)).toEqual([]);
      } finally {
        await c.close();
      }
    }
    await writeFile(join(out, 'a', file), original);
  });

  it('a stale copy of a purged case does not come back', async () => {
    const c = a.client;
    const gone = await c.ok<CaseView>(c.post(BASE, { title: 'Quokka purge' }), 201);
    await exportMirror(a.ctx, join(out, 'p-before'));
    // What the purge route leaves behind: no case, no versions, a tombstone.
    await a.ctx.db.exec(
      a.ctx.db.delete(rectificationCases).where(eq(rectificationCases.id, gone.id)),
    );
    await a.ctx.db.exec(
      a.ctx.db.insert(tombstones).values({
        id: newId(),
        record_type: 'rectification_case',
        record_id: gone.id,
        purged_at: '2026-11-02T09:00:00+08:00',
      }),
    );
    await exportMirror(a.ctx, join(out, 'p-after'));
    expect(caseFiles(await tree(join(out, 'p-after')))).toHaveLength(3);
    const stale =
      caseFiles(await tree(join(out, 'p-before'))).find((f) => f.includes('quokka-purge')) ?? '';
    expect(stale).not.toBe('');
    await cp(join(out, 'p-before', stale), join(out, 'p-after', stale));
    const t = await testServer();
    try {
      await expect(importMirror(t.ctx, join(out, 'p-after'))).rejects.toThrow(/was purged/);
      expect(await casesOf(t)).toEqual([]);
    } finally {
      await t.close();
    }
  });

  it('puts no case text in an audit row or a log line', async () => {
    const audit = async (s: TestServer) =>
      JSON.stringify(await s.ctx.db.rows(s.ctx.db.select().from(auditEvents)));
    for (const secret of ['Zebra', 'Quokka', '八字', 'indented', 'marriage'])
      for (const text of [await audit(a), await audit(b), lines.join('')])
        expect([secret, text.includes(secret)]).toEqual([secret, false]);
  });
});

describe('MRE cases in the backup', () => {
  it('a backup restored in a fresh data dir holds both tables, rows equal', async () => {
    const r = await backup(a.ctx, join(out, 'dest'));
    const dir = join(out, 'restored');
    await mkdir(dir);
    await run('tar', ['-xzf', r.path, '-C', dir]);
    const restored = await createContext(
      loadConfig({
        SESHATLAS_ENV: 'test',
        SESHATLAS_DATA_DIR: dir,
        SESHATLAS_LOG_LEVEL: 'silent',
        SESHATLAS_DEFAULT_TZ: 'Asia/Kuala_Lumpur',
      }),
      { clock: () => T0, log: createLogger('silent') },
    );
    try {
      expect(
        await restored.db.rows(
          restored.db.select().from(rectificationCases).orderBy(asc(rectificationCases.id)),
        ),
      ).toEqual(await casesOf(a));
      expect(
        await restored.db.rows(
          restored.db
            .select()
            .from(rectificationCaseRevisions)
            .orderBy(asc(rectificationCaseRevisions.id)),
        ),
      ).toEqual(await versionsOf(a));
      // The cache travels in a backup (it is the same database), unlike the mirror.
      expect((await casesOf(a)).some((x) => x.summary !== null)).toBe(true);
    } finally {
      sqliteClient(restored.db).close();
    }
  });
});
