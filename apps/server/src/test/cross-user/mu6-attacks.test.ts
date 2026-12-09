// MU.6b review (W1): the attacks the matrix cannot express. The matrix sends a refusal-shaped request through a SAVEPOINT; these run
// outside it (a real purge with the RIGHT confirmation), need a second step (a disabled account's calendar link), or look at a
// success path (a report B makes holds nothing of A). Each test names the matrix gap it closes.
import { shortId } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { threeCard } from '../harness.js';
import { diff, digest, leaks, needlesOf } from './engine.js';
import { buildWorld, type World } from './run.js';

let w: World;
beforeAll(async () => {
  w = await buildWorld({ SESHATLAS_MAX_USERS: '5' });
}, 120_000);
afterAll(() => w?.srv.close());

const code = async (r: Response) => ((await r.json()) as { code?: string }).code;

describe('a destructive request with the RIGHT confirmation, outside any savepoint', () => {
  // The matrix sends a wrong confirmation (a purge cannot run inside its savepoint). A wrong confirmation proves the ownership
  // check comes first; it does not prove that a purge of a foreign object, once past the check, is impossible.
  it.each([
    [
      'reading',
      (a: World['A']) => `/api/readings/${a.ids.reading_trashed}/purge`,
      (a: World['A']) => ({ confirm: shortId(a.ids.reading_trashed) }),
    ],
    [
      'entity',
      (a: World['A']) => `/api/entities/${a.ids.entity_trashed}/purge`,
      (a: World['A']) => ({
        confirm: shortId(a.ids.entity_trashed),
        replace_with: 'anonymous',
        scrub: { mentions: false, plain_names: false },
      }),
    ],
    [
      'case',
      (a: World['A']) => `/api/rectify/cases/${a.ids.case_trashed}/purge`,
      (a: World['A']) => ({ confirm: shortId(a.ids.case_trashed) }),
    ],
  ])(
    'B cannot purge the %s of A: the same 404 as an unknown id, and nothing changes',
    async (_k, path, body) => {
      const before = await digest(w.srv);
      const mine = await w.B.client.post(path(w.A), body(w.A));
      const unknown = await w.B.client.post(
        path(w.A).replace(/[0-9a-f-]{36}/, '018f0000-0000-7000-8000-00000000dead'),
        body(w.A),
      );
      expect(mine.status).toBe(404);
      expect(unknown.status).toBe(404);
      expect(await code(mine)).toBe(await code(unknown));
      const d = diff(before, await digest(w.srv));
      expect([...d.lost, ...d.added]).toEqual([]);
      // the owner is not refused the object: its own wrong confirmation reaches the confirmation check (so the id above is real)
      const owner = await w.A.client.post(path(w.A), { ...body(w.A), confirm: 'nope' });
      expect(owner.status).not.toBe(404);
    },
  );
});

describe("ids of the other account inside a request that names only B's own objects", () => {
  it("a placement id of A on a new reading is refused and A's reading stays as it was", async () => {
    const a = await w.A.client.ok<{ placements: { id: string }[]; revision: number }>(
      w.A.client.get(`/api/readings/${w.A.ids.reading}`),
    );
    const aPlacement = a.placements[0]?.id as string;
    const before = await digest(w.srv);
    const res = await w.B.client.post(
      '/api/readings',
      threeCard({
        placements: [
          {
            id: aPlacement,
            role: 'position',
            position_key: 'p1',
            card_ref: 'rws-1909/pentacles-08',
            sequence: 1,
          },
        ],
      }),
    );
    // an id that exists is refused (the id space is global: it cannot be otherwise); UUIDv7 carries 74 random bits, so guessing one
    // to learn that it exists is not a practical oracle (security review MU6-?).
    expect(res.status).toBe(422);
    expect(await code(res)).toBe('REFERENCE_INVALID');
    expect([
      ...diff(before, await digest(w.srv)).lost,
      ...diff(before, await digest(w.srv)).added,
    ]).toEqual([]);
  });

  it("PATCH with a placement id of A on B's reading answers what an unknown placement id answers", async () => {
    const a = await w.A.client.ok<{ placements: { id: string }[] }>(
      w.A.client.get(`/api/readings/${w.A.ids.reading}`),
    );
    const mine = await w.B.client.ok<{ revision: number; placements: unknown[] }>(
      w.B.client.get(`/api/readings/${w.B.ids.reading}`),
    );
    const body = (id: string) => ({
      expected_revision: mine.revision,
      placements: [
        {
          id,
          role: 'position',
          position_key: 'p1',
          card_ref: 'rws-1909/pentacles-08',
          sequence: 1,
        },
      ],
    });
    const foreign = await w.B.client.patch(
      `/api/readings/${w.B.ids.reading}`,
      body(a.placements[0]?.id as string),
    );
    const unknown = await w.B.client.patch(
      `/api/readings/${w.B.ids.reading}`,
      body('018f0000-0000-7000-8000-00000000beef'),
    );
    expect(foreign.status).toBe(unknown.status);
    const f = (await foreign.json()) as { code: string; errors?: unknown };
    const u = (await unknown.json()) as { code: string; errors?: unknown };
    expect(f.code).toBe(u.code);
    expect(JSON.stringify(f.errors)).toBe(JSON.stringify(u.errors));
  });

  it("a bundle preview and an export of B's reading that name A's interpretation or template answer like unknown ids", async () => {
    for (const [field, foreign, unknown] of [
      ['interpretation_id', w.A.ids.interp_accepted, '018f0000-0000-7000-8000-00000000cafe'],
      ['template_id', w.A.ids.template, 'tpl.my-00000cafe'],
    ] as const) {
      const send = (route: 'bundle-preview' | 'exports', id: string) =>
        w.B.client.post(`/api/readings/${w.B.ids.reading}/${route}`, {
          ...(route === 'exports' ? { destination: 'clipboard' } : {}),
          variant: field === 'interpretation_id' ? 'continue' : 'full',
          ...(field === 'interpretation_id' ? { question: 'And then?' } : {}),
          [field]: id,
        });
      for (const route of ['bundle-preview', 'exports'] as const) {
        const f = await send(route, foreign);
        const u = await send(route, unknown);
        const ft = (await f.text()).split(foreign).join('<id>');
        const ut = (await u.text()).split(unknown).join('<id>');
        expect([route, field, f.status]).toEqual([route, field, u.status]);
        expect(leaks(ft, needlesOf(w.A))).toEqual([]);
        // same problem code and the same fields; a success body differs only by what it was built from, so compare a refusal only
        if (f.status >= 400) expect(JSON.parse(ft).code).toBe(JSON.parse(ut).code);
      }
    }
  });

  it("the pending queue filtered by the client id of A's app shows B nothing of A", async () => {
    const res = await w.B.client.get(`/api/pending?client_id=${w.A.ids.app_oauth}`);
    expect(res.status).toBe(200);
    expect(leaks(await res.text(), needlesOf(w.A))).toEqual([]);
  });
});

describe('a report made on a success path holds nothing of the other account (M9)', () => {
  it.each(['A', 'B'] as const)(
    "the seeded and a fresh report of %s hold its own words and none of the other account's",
    async (tag) => {
      const me = tag === 'A' ? w.A : w.B;
      const other = tag === 'A' ? w.B : w.A;
      const seeded = await me.client.get(`/api/reports/${me.ids.report}`);
      const fresh = await me.client.post(`/api/readings/${me.ids.reading_session}/reports`, {
        interpretation_ids: [],
        include_followups: false,
        include_fee: true,
        disclaimer_ids: ['not-advice'],
      });
      for (const res of [seeded, fresh]) {
        expect(res.status).toBeLessThan(300);
        const text = await res.text();
        expect(leaks(text, needlesOf(other))).toEqual([]);
        expect(
          leaks(text, needlesOf(me)).length,
          "the report names its own account's words",
        ).toBeGreaterThan(0);
      }
    },
  );
});

describe("a disabled account's calendar link (the ICS feed carries a bearer secret in the URL)", () => {
  // its own world: disabling ends B's sessions, which the other tests of this file must not meet
  let d: World;
  beforeAll(async () => {
    d = await buildWorld({ SESHATLAS_MAX_USERS: '5' });
  }, 120_000);
  afterAll(() => d?.srv.close());
  const feed = (token: string) =>
    d.anon.get(`/api/feeds/checkins.ics?token=${encodeURIComponent(token)}`);
  it('stops answering when the account is disabled: the same 404 as a token nobody holds', async () => {
    const token = d.B.v.ics_token;
    expect((await feed(token)).status).toBe(200);
    await d.A.client.ok(d.A.client.patch(`/api/people/${d.B.userId}`, { status: 'disabled' }));
    const off = await feed(token);
    const unknown = await feed('0'.repeat(token.length));
    expect(off.status).toBe(404);
    expect(await off.text()).toBe(await unknown.text());
  });
});

describe("B's rows that look like A's", () => {
  // last on purpose: afterwards B holds A's entity name and A's consent text as its own rows, which a scan of B's outputs for A's
  // canaries would report
  it('B can use the same name, tag, annotation target and consent text as A: no answer tells B what A holds', async () => {
    // an account-wide uniqueness check would be an existence oracle for the other account's names and policy text
    const name = 'CANARY_entities_name_A';
    const made = await w.B.client.post('/api/entities', {
      type: 'person',
      name,
      summary: 'same name',
    });
    expect(made.status).toBe(201);
    const aText = (
      await w.A.client.ok<{ items: { body: string }[] }>(w.A.client.get('/api/consent-texts'))
    ).items[0]?.body as string;
    const same = await w.B.client.post('/api/consent-texts', { title: 'Same words', body: aText });
    expect(same.status).toBe(201);
    // the version counter is B's own: B holds one text, so the next is 2 (A holds two, so its next would be 3)
    expect(((await same.json()) as { version: number }).version).toBe(2);
    const mineAgain = await w.B.client.post('/api/consent-texts', {
      title: 'Same words',
      body: aText,
    });
    expect(await code(mineAgain)).toBe('CONSENT_TEXT_UNCHANGED'); // its own newest text is still compared
  });
});
