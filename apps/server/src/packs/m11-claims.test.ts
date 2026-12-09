// M11.0 check-then-write race on the personal overlay (c3 H-H3-02, review C-2). `PUT /api/overlays/personal/:deck_id` replaced
// the row with a DELETE and an INSERT. Before M11 those two ran in one synchronous stretch. Now two saves that start together
// interleave (A.DELETE, B.DELETE, A.INSERT, B.INSERT) and the primary key (user_id, deck_id) turns B's insert into a 500.
// The second test is review C-5: a failure after the commit of a pack install must not delete the files the rows name.
// The tests of the last describe are review C-3 (c3 H-H3-03): `edit()` of the personal prompts read the whole document outside the
// transaction that overwrote it, so edits started together each wrote their own copy of the old document and only the last one
// survived, with an audit row for every edit that answered 200.
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  PersonalBlock,
  PersonalOverlay,
  PersonalPrompts,
  PersonalTemplate,
} from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { and, eq } from 'drizzle-orm';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditEvents, packOverlays, packs } from '../db/schema.js';
import { type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
beforeAll(async () => {
  s = await testServer();
  await s.client.setup('Ada');
}, 60_000);
afterAll(() => s.close());

const overlay = (n: string) => ({
  locale: 'en',
  cards: { 'cups-03': { keywords_add: [n], notes: n } },
  position_meanings: {},
});

it('H-H3-02: personal overlay saves started together all answer 200 and leave one row, the last one saved', async () => {
  const c = s.client;
  const names = ['a', 'b', 'c', 'd', 'e', 'f'];
  const answers = await Promise.all(
    names.map((n) => c.put('/api/overlays/personal/rws-1909', overlay(n))),
  );
  expect(answers.map((r) => r.status)).toEqual(names.map(() => 200));
  const rows = await s.ctx.db.rows(s.ctx.db.select().from(packOverlays));
  expect(rows).toHaveLength(1);
  const kept = await c.ok<PersonalOverlay>(c.get('/api/overlays/personal/rws-1909'));
  expect(names).toContain(kept.cards['cups-03']?.notes);
  expect(kept.updated_at).toBe(rows[0]?.updated_at);
});

it('C-5: a failure after the commit of a pack install leaves the pack files its rows name', async () => {
  const files = await readPackDir(
    join(import.meta.dirname, '../../../../fixtures/packs/valid/overlay'),
  );
  const form = new FormData();
  form.set(
    'file',
    new File([zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>], 'pack.zip', {
      type: 'application/zip',
    }),
  );
  // the registry reload runs after the COMMIT; if it fails, the install answers 500 but the rows are already there
  const reload = vi.spyOn(s.ctx.packs, 'reload').mockRejectedValueOnce(new Error('boom'));
  try {
    expect((await s.client.request('POST', '/api/packs/import', { form })).status).toBe(500);
  } finally {
    reload.mockRestore();
  }
  const row = await s.ctx.db.row(
    s.ctx.db.select().from(packs).where(eq(packs.pack_id, 'kwongtn/rws-personal')),
  );
  expect(row?.version).toBe('0.3.0');
  const dir = join(s.dir, 'packs/overlay/kwongtn/rws-personal@0.3.0');
  expect((await stat(join(dir, 'overlay.yaml'))).isFile()).toBe(true);
  await s.ctx.packs.reload();
  expect(s.ctx.packs.byRef('kwongtn/rws-personal@0.3.0')).toBeTruthy();
});

/**
 * Runs `during` to completion just before the first transaction that `go` opens, so a write lands exactly where the old code had
 * already read the document it was going to overwrite. It asserts that it fired: without that the test proves nothing.
 */
async function before<T>(during: () => Promise<unknown>, go: () => Promise<T>): Promise<T> {
  const original = s.ctx.db.tx.bind(s.ctx.db);
  let fired = false;
  const holder = s.ctx.db as unknown as { tx: unknown };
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

describe('personal prompts: every edit reads and writes the document in one transaction (C-3, H-H3-03)', () => {
  const PATH = '/api/prompts/personal';
  const text = (en: string) => ({ en });
  /** A member of their own, so that no other test's blocks and audit rows are in the way. */
  const member = () => s.addUser({ name: 'Prompt Pia' });
  type Member = Awaited<ReturnType<typeof member>>;
  const block = (m: Member, n: string) =>
    m.post(`${PATH}/blocks`, { category: 'persona', title: text(`T ${n}`), body: text(`B ${n}`) });
  const stored = (m: Member) => m.ok<PersonalPrompts>(m.get(PATH));
  const audits = async (m: Member, action: string) =>
    (
      await s.ctx.db.rows(
        s.ctx.db
          .select({ id: auditEvents.id })
          .from(auditEvents)
          .where(and(eq(auditEvents.user_id, m.userId), eq(auditEvents.action, action))),
      )
    ).length;

  it('blocks created together are all stored, each with its own audit row', async () => {
    const m = await member();
    const answers = await Promise.all(['a', 'b', 'c', 'd', 'e', 'f'].map((n) => block(m, n)));
    expect(answers.map((r) => r.status)).toEqual(answers.map(() => 201));
    const made = await Promise.all(answers.map((r) => r.json() as Promise<PersonalBlock>));
    const doc = await stored(m);
    expect(doc.blocks.map((b) => b.id).sort()).toEqual(made.map((b) => b.id).sort());
    expect(new Set(doc.blocks.map((b) => b.id)).size).toBe(6);
    expect(await audits(m, 'prompt.block.create')).toBe(6);
  });

  it('template versions saved together each get a version of their own', async () => {
    const m = await member();
    const b = (await (await block(m, 'x')).json()) as PersonalBlock;
    const t1 = await m.ok<PersonalTemplate>(
      m.post(`${PATH}/templates`, { name: text('Mine'), blocks: [b.id], order_mode: 'category' }),
      201,
    );
    const answers = await Promise.all(
      [1, 2, 3, 4].map((n) =>
        m.put(`${PATH}/templates/${t1.id}`, {
          name: text(`Mine ${n}`),
          blocks: [b.id],
          order_mode: 'manual',
        }),
      ),
    );
    expect(answers.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    const doc = await stored(m);
    expect(doc.templates.map((t) => t.version).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(await audits(m, 'prompt.template.version')).toBe(4);
  });

  it('a create that had read the document before a trash committed keeps the trash', async () => {
    const m = await member();
    const first = (await (await block(m, 'first')).json()) as PersonalBlock;
    // the trash runs to completion just before the transaction of the create: where the old code had already read the document
    const created = await before(
      async () => {
        await m.ok(m.delete(`${PATH}/blocks/${first.id}`));
      },
      () => block(m, 'second'),
    );
    expect(created.status).toBe(201);
    const doc = await stored(m);
    expect(doc.blocks).toHaveLength(2);
    expect(doc.blocks.find((x) => x.id === first.id)?.deleted_at).not.toBeNull();
    expect(await audits(m, 'prompt.blocks.trash')).toBe(1);
    expect(await audits(m, 'prompt.block.create')).toBe(2);
  });
});
