// The same file twice (ET.2, ADR-0117): the second import of a zip this account already imported carries ALREADY_IMPORTED, in the
// dry run and in the commit. It is a warning, never a block. The lookup reads this account's audit lines only.
import { newId, type TransferImportReport } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, entities } from '../../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../../test/harness.js';
import { importOk, sha, transferZip } from './testing.js';

let s: TestServer;
let a: TestClient;
let b: TestClient & { readonly userId: string };
let cy: TestClient & { readonly userId: string };
const zipOf = (name: string) => {
  const id = newId();
  return transferZip({ root: id, entities: [{ id, name }] });
};
const codes = (r: TransferImportReport) => r.issues.map((i) => i.code);

beforeAll(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  a = s.client;
  await a.setup('Ada');
  b = await s.addUser({ name: 'Bea' });
  cy = await s.addUser({ name: 'Cy' });
}, 60_000);
afterAll(() => s.close());

describe('ALREADY_IMPORTED', () => {
  it('appears on the second import of the same file, dry run and commit, and not on the first', async () => {
    const zip = zipOf('Twice Imported');
    expect(codes(await importOk(b, zip))).not.toContain('ALREADY_IMPORTED');
    // a dry run leaves no trace: it is still the first
    expect(codes(await importOk(b, zip))).not.toContain('ALREADY_IMPORTED');
    const first = await importOk(b, zip, {}, false);
    expect(codes(first)).not.toContain('ALREADY_IMPORTED');
    const audit = (
      await s.ctx.db.rows(
        s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.transfer_import')),
      )
    ).filter((r) => r.user_id === b.userId);
    expect(audit).toHaveLength(1);
    // the audit line holds the hash of the zip, and nothing of a name
    expect(audit[0]?.details.sha256).toBe(sha(zip));
    expect(JSON.stringify(audit[0]?.details)).not.toContain('Twice');

    s.advance(3_600_000);
    const dry = await importOk(b, zip);
    expect(dry.issues).toEqual([
      { code: 'ALREADY_IMPORTED', severity: 'warning', params: { at: audit[0]?.created_at } },
    ]);
    expect(dry.blocking).toBe(false);
    // it does not block: the person may import it again on purpose
    const again = await importOk(b, zip, {}, false);
    expect(again.issues.map((i) => i.code)).toContain('ALREADY_IMPORTED');
    expect(again.committed).toBeDefined();
    // the id is this account's now: the second import merges into it and adds nothing
    expect(
      await s.ctx.db.rows(s.ctx.db.select().from(entities).where(eq(entities.user_id, b.userId))),
    ).toHaveLength(1);
    // the newest earlier import is the one named
    const third = await importOk(b, zip);
    const lines = (
      await s.ctx.db.rows(
        s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.transfer_import')),
      )
    ).filter((r) => r.user_id === b.userId);
    expect(third.issues[0]?.params).toEqual({
      at: lines
        .map((l) => l.created_at)
        .sort()
        .at(-1),
    });
  });

  it('does not appear for a different file', async () => {
    const id = newId();
    const one = transferZip({ root: id, entities: [{ id, name: 'One File' }] });
    await importOk(b, one, {}, false);
    expect(codes(await importOk(b, zipOf('Another File')))).not.toContain('ALREADY_IMPORTED');
    // a different file with the same entry: not the same bytes
    const changed = transferZip({
      root: id,
      entities: [{ id, name: 'One File', summary: 'Edited.' }],
    });
    expect(codes(await importOk(b, changed))).not.toContain('ALREADY_IMPORTED');
    expect(codes(await importOk(b, one))).toContain('ALREADY_IMPORTED');
  });

  it('does not appear because another account imported the same file, and says nothing of its rows', async () => {
    const zip = zipOf('Shared File');
    await importOk(cy, zip, {}, false);
    const mine = await importOk(b, zip);
    expect(mine.issues).toEqual([]);
    const theirs = await importOk(cy, zip);
    expect(theirs.issues.map((i) => i.code)).toEqual(['ALREADY_IMPORTED']);
    // the admin is another account too
    expect((await importOk(a, zip)).issues).toEqual([]);
    expect(JSON.stringify(mine)).not.toContain(cy.userId);
  });
});
