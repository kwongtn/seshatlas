// M11.0 check-then-write race of the entity transfer import (review B F4, c3 H-H4a-07). Before M11 the commit's plan and its
// transaction ran in one synchronous stretch (the photo copies apart); now the plan is about twenty awaited statements, then the
// derived charts and the file copies, and only then the transaction, so another request of the same account can run in
// between and the commit would write the plan back over what it changed. Each test runs a request just before the commit's
// transaction (`before`, which asserts that it fired) and asserts the answer and the state together: the answer is the
// documented "something changed while the import ran, check again" (ADR-0117 decision 15: 422 TRANSFER_BLOCKED), nothing of
// the import is written, and importing again gives the result of the serial order "the other request, then the import".
import { type EntityStoryView, newId, type TransferImportReport } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  attachments,
  auditEvents,
  entities,
  entityAliases,
  entityLinks,
  entityStories,
  users,
} from '../../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../../test/harness.js';
import { importOk, importZip, photo, transferZip, tree } from './testing.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  c = s.client;
  await c.setup('Ada');
}, 60_000);
afterAll(() => s.close());

const db = () => s.ctx.db;

/** Status and problem code of an answer: `200`, `422 TRANSFER_BLOCKED`. The body stays readable. */
async function answer(res: Response): Promise<string> {
  if (res.ok) return String(res.status);
  return `${res.status} ${((await res.clone().json()) as { code: string }).code}`;
}

/**
 * Runs `during` to completion just before the first transaction that `go` opens: for the import that is after the plan, the
 * charts and the file copies, where the old code had already decided. It asserts that it fired.
 */
async function before<T>(during: () => Promise<unknown>, go: () => Promise<T>): Promise<T> {
  const original = db().tx.bind(db());
  let fired = false;
  const holder = db() as unknown as { tx: unknown };
  holder.tx = async (fn: never, opts?: never) => {
    holder.tx = original;
    fired = true;
    await during();
    return await original(fn, opts);
  };
  try {
    const out = await go();
    expect(fired).toBe(true);
    return out;
  } finally {
    holder.tx = original;
  }
}

const person = async (name: string, extra: Record<string, unknown> = {}) =>
  (await c.ok<{ id: string }>(c.post('/api/entities', { type: 'person', name, ...extra }), 201)).id;
const merge = (into: string, prefer: 'mine' | 'theirs' = 'mine') => ({
  action: 'merge',
  into,
  prefer,
});
const aliasesOf = async (id: string) =>
  (await db().rows(db().select().from(entityAliases).where(eq(entityAliases.entity_id, id))))
    .sort((a, b) => a.position - b.position)
    .map((a) => a.alias);
const rowOf = async (id: string) =>
  await db().row(db().select().from(entities).where(eq(entities.id, id)));
const storyOf = async (id: string) =>
  await db().row(db().select().from(entityStories).where(eq(entityStories.id, id)));
const linksOf = async (id: string) =>
  (await db().rows(db().select().from(entityLinks).where(eq(entityLinks.entity_id, id))))
    .sort((a, b) => a.position - b.position)
    .map((l) => [l.target_id, l.relation, l.position]);
const importsOf = async (rootId: string) =>
  (
    await db().rows(
      db()
        .select({ id: auditEvents.id })
        .from(auditEvents)
        .where(
          and(eq(auditEvents.action, 'entity.transfer_import'), eq(auditEvents.target_id, rootId)),
        ),
    )
  ).length;
const named = async (name: string) =>
  await db().rows(db().select({ id: entities.id }).from(entities).where(eq(entities.name, name)));
const codes = (r: TransferImportReport) => r.entities.flatMap((e) => e.issues.map((i) => i.code));
const REFUSED = '422 TRANSFER_BLOCKED';

describe('a merge target changed after the plan (H-H4a-07)', () => {
  it('an alias set after the plan is not written over: the import is refused, and importing again keeps it', async () => {
    const t = await person('Rowan Pike', { aliases: ['Ro'] });
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'R. Pike', aliases: ['Ro', 'RP'] }],
    });
    const options = { decisions: { [i]: merge(t) } };
    const res = await before(
      () => c.ok(c.patch(`/api/entities/${t}`, { aliases: ['Ro', 'Meanwhile'] })),
      () => importZip(c, zip, options, false),
    );
    // nothing of the import: the edit stands, no audit row
    expect({
      answer: await answer(res),
      aliases: await aliasesOf(t),
      audits: await importsOf(t),
    }).toEqual({ answer: REFUSED, aliases: ['Ro', 'Meanwhile'], audits: 0 });
    expect(((await res.json()) as { detail?: string }).detail).toContain('Check again');
    // check again: the order "the edit, then the import"
    const done = await importOk(c, zip, options, false);
    expect(done.committed?.entities_merged).toBe(1);
    expect(await aliasesOf(t)).toEqual(['Ro', 'Meanwhile', 'R. Pike', 'RP']);
    expect(await importsOf(t)).toBe(1);
  });

  it('a field the plan fills in is not written over a value typed meanwhile', async () => {
    const t = await person('Sumi Kade');
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Sumi Kade', summary: 'From the file.' }],
    });
    const options = { decisions: { [i]: merge(t, 'mine') } };
    const res = await before(
      () => c.ok(c.patch(`/api/entities/${t}`, { summary: 'Typed meanwhile.' })),
      () => importZip(c, zip, options, false),
    );
    expect({ answer: await answer(res), summary: (await rowOf(t))?.summary }).toEqual({
      answer: REFUSED,
      summary: 'Typed meanwhile.',
    });
    // serial order: the summary is not empty when the import looks, so "mine" keeps it
    await importOk(c, zip, options, false);
    expect((await rowOf(t))?.summary).toBe('Typed meanwhile.');
  });

  it('a story trashed after the plan is not edited by the import', async () => {
    const t = await person('Story Sam');
    const story = await c.ok<EntityStoryView>(
      c.post(`/api/entities/${t}/stories`, { date: '2026-01-01', text: 'First text.', tags: [] }),
      201,
    );
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [
        {
          id: i,
          name: 'Story Sam',
          stories: [{ id: story.id, date: '2026-01-01', text: 'Their text.', tags: [] }],
        },
      ],
    });
    const options = { decisions: { [i]: merge(t, 'theirs') } };
    const res = await before(
      () => c.ok(c.delete(`/api/stories/${story.id}`)),
      () => importZip(c, zip, options, false),
    );
    const kept = await storyOf(story.id);
    expect({
      answer: await answer(res),
      text: kept?.text,
      trashed: kept?.deleted_at !== null,
    }).toEqual({ answer: REFUSED, text: 'First text.', trashed: true });
    // serial order: the story is trashed when the import looks, so it is not edited
    await importOk(c, zip, options, false);
    expect((await storyOf(story.id))?.text).toBe('First text.');
  });

  it('a link added after the plan keeps its place: the import does not take the same position', async () => {
    const t = await person('Link Lena');
    const v = await person('Vee Other');
    const i = newId();
    const j = newId();
    const zip = transferZip({
      root: i,
      entities: [
        { id: i, name: 'Link Lena', links: [{ entity_id: j, relation: 'friend' }] },
        { id: j, name: 'Jay Brought', role: 'bring' },
      ],
    });
    const options = { decisions: { [i]: merge(t) } };
    const res = await before(
      () =>
        c.ok(
          c.put(`/api/entities/${t}/links`, { links: [{ entity_id: v, relation: 'colleague' }] }),
        ),
      () => importZip(c, zip, options, false),
    );
    expect({
      answer: await answer(res),
      links: await linksOf(t),
      brought: (await named('Jay Brought')).length,
    }).toEqual({ answer: REFUSED, links: [[v, 'colleague', 0]], brought: 0 });
    // serial order: the new link comes after the one that is there
    await importOk(c, zip, options, false);
    expect(await linksOf(t)).toEqual([
      [v, 'colleague', 0],
      [j, 'friend', 1],
    ]);
  });

  it('a target merged from two entries is compared once and refused once', async () => {
    const t = await person('Dual Daniel', { aliases: ['Dan'] });
    const a = newId();
    const b = newId();
    const zip = transferZip({
      root: a,
      entities: [
        { id: a, name: 'Dual Dan', aliases: ['Dd1'] },
        { id: b, name: 'Dual D.', aliases: ['Dd2'], role: 'bring' },
      ],
    });
    const options = { decisions: { [a]: merge(t), [b]: merge(t) } };
    const res = await before(
      () => c.ok(c.patch(`/api/entities/${t}`, { aliases: ['Dan', 'Dee'] })),
      () => importZip(c, zip, options, false),
    );
    expect({ answer: await answer(res), aliases: await aliasesOf(t) }).toEqual({
      answer: REFUSED,
      aliases: ['Dan', 'Dee'],
    });
    const done = await importOk(c, zip, options, false);
    expect(done.committed?.entities_merged).toBe(2);
    expect(await aliasesOf(t)).toEqual(['Dan', 'Dee', 'Dual Dan', 'Dd1', 'Dual D.', 'Dd2']);
  });

  it('an edit of an entry the import does not touch, and a new entry, do not refuse it', async () => {
    const t = await person('Calm Cora', { aliases: ['Co'] });
    const other = await person('Bystander Bo');
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Calm Cora', aliases: ['Co', 'CC'] }],
    });
    const options = { decisions: { [i]: merge(t) } };
    const res = await before(
      async () => {
        await c.ok(c.patch(`/api/entities/${other}`, { summary: 'Edited meanwhile.' }));
        await person('Newcomer Ned');
      },
      () => importZip(c, zip, options, false),
    );
    expect({ answer: await answer(res), aliases: await aliasesOf(t) }).toEqual({
      answer: '200',
      aliases: ['Co', 'CC'],
    });
  });
});

describe('a name written after the plan that has become a pseudonym (H-H4a-07)', () => {
  it('is refused, and the check that follows says so', async () => {
    const i = newId();
    const zip = transferZip({ root: i, entities: [{ id: i, name: 'Zed Pseudonym' }] });
    const res = await before(
      () =>
        c.ok(
          c.post('/api/entities', {
            type: 'person',
            name: 'Pat Other',
            pseudonym: 'Zed Pseudonym',
          }),
          201,
        ),
      () => importZip(c, zip, {}, false),
    );
    // no entry is named like another entry's pseudonym
    expect({ answer: await answer(res), entries: (await named('Zed Pseudonym')).length }).toEqual({
      answer: REFUSED,
      entries: 0,
    });
    const again = await importOk(c, zip);
    expect(again.blocking).toBe(true);
    expect(codes(again)).toContain('NAME_IS_PSEUDONYM');
  });

  it('an alias that has become a pseudonym is refused too, and the check that follows drops it', async () => {
    const t = await person('Hollis Wren');
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Hollis Wren', aliases: ['Quill Alias'] }],
    });
    const options = { decisions: { [i]: merge(t) } };
    const res = await before(
      () =>
        c.ok(
          c.post('/api/entities', {
            type: 'person',
            name: 'Pat Quill',
            pseudonym: 'Quill Alias',
          }),
          201,
        ),
      () => importZip(c, zip, options, false),
    );
    expect({ answer: await answer(res), aliases: await aliasesOf(t) }).toEqual({
      answer: REFUSED,
      aliases: [],
    });
    // serial order: the alias is a pseudonym when the import looks, so it is dropped with a warning
    const done = await importOk(c, zip, options, false);
    expect(done.entities[0]?.issues).toContainEqual({
      code: 'NAME_IS_PSEUDONYM',
      severity: 'warning',
      params: { count: 1 },
    });
    expect(await aliasesOf(t)).toEqual([]);
  });
});

describe('the photo quota filled after the plan (H-H4a-07)', () => {
  it('refuses the import with the answer of a blocked plan, writes no row and leaves no file', async () => {
    const m = await s.addUser({ name: 'Quota Mia' });
    const i = newId();
    const zip = transferZip({
      root: i,
      entities: [{ id: i, name: 'Quota Source' }],
      readings: [
        {
          id: newId(),
          querent: { type: 'entity', id: i },
          photos: [{ id: newId(), bytes: await photo(71) }],
        },
      ],
    });
    const files = tree(s);
    const res = await before(
      () => db().exec(db().update(users).set({ quota_bytes: 1 }).where(eq(users.id, m.userId))),
      () => importZip(m, zip, {}, false),
    );
    const problem = (await res.clone().json()) as { code?: string; errors?: { code: string }[] };
    expect({
      answer: await answer(res),
      reasons: problem.errors?.map((e) => e.code),
      photos: (
        await db().rows(db().select().from(attachments).where(eq(attachments.user_id, m.userId)))
      ).length,
      entries: (await db().rows(db().select().from(entities).where(eq(entities.user_id, m.userId))))
        .length,
      filesKept: tree(s).join() === files.join(),
    }).toEqual({
      answer: REFUSED,
      reasons: ['QUOTA_EXCEEDED'],
      photos: 0,
      entries: 0,
      filesKept: true,
    });
  });
});
