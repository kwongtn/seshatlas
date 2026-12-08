// MU.3 (ADR-0116, contract 3.12): pack import is for the admin, and `replace` is refused for an id@version that any
// reading of any account pins, unless the content is identical. Each test here fails without the guard.
import { join } from 'node:path';
import { readPackDir } from '@seshatlas/core/node';
import { eq } from 'drizzle-orm';
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { placements, readings } from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

const FIXTURES = join(import.meta.dirname, '../../../../fixtures/packs');
const ID = 'kwongtn/mu3-round';
const REF = `${ID}@0.1.0`;

let s: TestServer;
let admin: TestClient;
let bea: TestClient & { userId: string };
beforeEach(async () => {
  s = await testServer();
  admin = s.client;
  await admin.setup('Ada');
  bea = await s.addUser({ name: 'Bea' });
});
afterEach(() => s.close());

/** The round deck, under a test id; `edited` changes the content (not the id or version). */
async function roundDeck(edited = false): Promise<Uint8Array> {
  const files = await readPackDir(join(FIXTURES, 'valid/round-deck'));
  let deck = new TextDecoder().decode(files.get('deck.yaml')).replace(/^id: .*$/m, `id: ${ID}`);
  if (edited) deck = `${deck}\n# edited\n`;
  files.set('deck.yaml', strToU8(deck));
  const m = new TextDecoder()
    .decode(files.get('meanings/en.yaml'))
    .replace(/^deck: .*$/m, `deck: ${ID}`);
  files.set('meanings/en.yaml', strToU8(m));
  return zipSync(Object.fromEntries(files), { level: 6 });
}

function importAs(c: TestClient, bytes: Uint8Array, onConflict?: 'replace' | 'rename') {
  const form = new FormData();
  form.set(
    'file',
    new File([bytes as Uint8Array<ArrayBuffer>], 'pack.zip', { type: 'application/zip' }),
  );
  if (onConflict) form.set('on_conflict', onConflict);
  return c.request('POST', '/api/packs/import', { form });
}

async function problem(res: Response, status: number) {
  const body = (await res.json()) as { code: string; errors?: { code: string; detail?: string }[] };
  expect(res.status, JSON.stringify(body).slice(0, 400)).toBe(status);
  return body;
}

/** A reading of Bea's that pins the imported deck through the real route. */
async function beaPinsDeck(): Promise<string> {
  const made = await bea.ok<{ reading: { id: string } }>(
    bea.post('/api/readings', {
      kind: 'reading',
      method: 'tarot',
      occurred_at: '2026-10-31T17:48:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      question: 'Round deck?',
      deck_ref: REF,
      placements: [{ role: 'extra', card_ref: `${ID}/major-00`, rotation_deg: 100, sequence: 1 }],
    }),
    201,
  );
  return made.reading.id;
}

/** Bea's reading of the built-in deck, with one column moved to name `REF` (what each kind of pin looks like). */
async function beaReadingWith(
  pin: 'spread_ref' | 'method_pack' | 'deck_override',
): Promise<string> {
  const made = await bea.ok<{ reading: { id: string } }>(
    bea.post('/api/readings', {
      kind: 'reading',
      method: 'tarot',
      occurred_at: '2026-10-31T17:48:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      question: 'Pinned how?',
      deck_ref: 'rws-1909@1.0.0',
      placements: [{ role: 'extra', card_ref: 'rws-1909/major-00', rotation_deg: 0, sequence: 1 }],
    }),
    201,
  );
  const id = made.reading.id;
  // scope: the test moves one pin of its own reading
  if (pin === 'deck_override')
    await s.ctx.db.exec(
      s.ctx.db.update(placements).set({ deck_override: REF }).where(eq(placements.reading_id, id)),
    );
  else
    await s.ctx.db.exec(
      s.ctx.db
        .update(readings)
        .set({ [pin]: REF })
        .where(eq(readings.id, id)),
    );
  return id;
}

describe('POST /api/packs/import is for the admin', () => {
  it('refuses a member with a valid pack, installs nothing, and takes the same pack from the admin', async () => {
    const zip = await roundDeck();
    const res = await importAs(bea, zip);
    expect((await problem(res, 403)).code).toBe('ADMIN_ONLY');
    const packsNow = await admin.ok<{ ref: string }[]>(admin.get('/api/packs'));
    expect(packsNow.some((p) => p.ref === REF)).toBe(false);
    expect((await importAs(admin, zip)).status).toBe(201);
  });
});

describe('the replace guard', () => {
  it('refuses to replace a deck that a reading of another account pins, and the reading stays as it was', async () => {
    expect((await importAs(admin, await roundDeck())).status).toBe(201);
    const id = await beaPinsDeck();
    const body = await problem(await importAs(admin, await roundDeck(true), 'replace'), 409);
    expect(body.code).toBe('PACK_CONFLICT');
    const detail = body.errors?.[0]?.detail ?? '';
    expect(detail).toContain(REF);
    expect(detail).not.toMatch(/\d+ reading|Bea/); // never says how many, or whose (P7)
    const after = await bea.ok<{ reading: { deck_ref: string; revision: number } }>(
      bea.get(`/api/readings/${id}`),
    );
    expect(after.reading).toMatchObject({ deck_ref: REF, revision: 1 });
    // Still there, still the old content: the same bytes are "already installed", not a conflict.
    expect((await problem(await importAs(admin, await roundDeck()), 409)).code).toBe(
      'PACK_ALREADY_INSTALLED',
    );
  });

  it('still lets the admin rename, and lets identical content through the guard', async () => {
    expect((await importAs(admin, await roundDeck())).status).toBe(201);
    await beaPinsDeck();
    const edited = await roundDeck(true);
    const renamed = await admin.ok<{ installed: { pack_id: string }[] }>(
      importAs(admin, edited, 'rename'),
      201,
    );
    expect(renamed.installed[0]?.pack_id).toBe(`${ID}-2`);
    const same = await importAs(admin, await roundDeck(), 'replace');
    expect((await problem(same, 409)).code).toBe('PACK_ALREADY_INSTALLED');
  });

  it('replaces a pack that no reading pins', async () => {
    expect((await importAs(admin, await roundDeck())).status).toBe(201);
    const ok = await admin.ok<{ installed: { pack_id: string }[] }>(
      importAs(admin, await roundDeck(true), 'replace'),
      201,
    );
    expect(ok.installed[0]?.pack_id).toBe(ID);
  });

  it.each(['spread_ref', 'method_pack', 'deck_override'] as const)(
    'a reading pinning the pack as its %s blocks the replace too',
    async (pin) => {
      expect((await importAs(admin, await roundDeck())).status).toBe(201);
      await beaReadingWith(pin);
      expect(
        (await problem(await importAs(admin, await roundDeck(true), 'replace'), 409)).code,
      ).toBe('PACK_CONFLICT');
    },
  );

  it('counts a reading in the trash: it can come back', async () => {
    expect((await importAs(admin, await roundDeck())).status).toBe(201);
    const id = await beaPinsDeck();
    await bea.ok(bea.delete(`/api/readings/${id}`));
    expect((await problem(await importAs(admin, await roundDeck(true), 'replace'), 409)).code).toBe(
      'PACK_CONFLICT',
    );
  });
});
