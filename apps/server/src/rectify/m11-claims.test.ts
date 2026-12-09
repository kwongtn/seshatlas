// M11 parallel claims in rectify/: since the async conversion another request can run at every await, so the per-person
// quotas of a server search are checked again just before the job starts, with no await in between (derive.ts). z1-review.test.ts
// holds the concurrency limit for two requests; this file holds the daily limit, which is decided by `used + running`, and the
// trash, restore and purge of one case (H-H5-03, H-H5-07), the summary a finished search writes (H-H5-08) and the person of a case
// (H-H5-13). Every hook asserts that it fired: without that a test proves nothing.
import { type CaseView, type DeriveResponse, newId, shortId } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '../db/exec.js';
import {
  auditEvents,
  rectificationCaseRevisions,
  rectificationCases,
  tombstones,
  users,
} from '../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { jobsOf } from './jobs.js';

const h = vi.hoisted(() => ({
  fake: null as number | null,
  /** Set by a test: `during` runs once, just before the `at`-th call of `userNow` after it was armed (see the settle test). */
  hold: null as null | { calls: number; at: number; fired: boolean; during: () => Promise<void> },
}));
// The estimate is replaced only to force a job (a number the machine cannot be trusted to produce), as derive.test.ts does.
vi.mock('./estimate.js', async (orig) => {
  const real = await orig<typeof import('./estimate.js')>();
  return {
    serverEstimate: async (a: Parameters<typeof real.serverEstimate>[0]) => {
      const e = await real.serverEstimate(a);
      return h.fake === null
        ? e
        : { ...e, point_ms: h.fake, low_ms: h.fake * 0.6, high_ms: h.fake * 2.5, level: 'run' };
    },
  };
});

// `userNow` delegates exactly, except while a test holds one of its calls: a stamp that is read between the read and the write of
// the same row is the real await the conversion put into the settle of a search (derive.ts).
vi.mock('../time.js', async (orig) => {
  const real = await orig<typeof import('../time.js')>();
  return {
    ...real,
    userNow: async (...a: Parameters<typeof real.userNow>) => {
      const hold = h.hold;
      if (hold && ++hold.calls === hold.at) {
        h.hold = null;
        hold.fired = true;
        await hold.during();
      }
      return await real.userNow(...a);
    },
  };
});

const BASE = '/api/rectify/cases';
const SMALL = { from: '1990-01-01', to: '1990-01-31', entered_as: 'solar' };
const PLACE = { id: 'p1', name: 'Kuala Lumpur', lat: 3.1, lon: 101.7, tz: 'Asia/Kuala_Lumpur' };
const WHOLE = { from: '1900-01-01', to: '2030-12-31', entered_as: 'solar' };

const servers: TestServer[] = [];
afterEach(() => {
  h.fake = null;
  h.hold = null;
});
afterAll(async () => {
  while (servers.length) await servers.pop()?.close();
});

describe('the daily limit of server searches under parallel starts (H-H5-02)', () => {
  it('8 searches of one person in one tick with a limit of 2 a day: two start, six are COMPUTE_BUSY JOBS_PER_DAY', async () => {
    // The per-person and process caps are above the limit, so the daily count alone decides (and no bare COMPUTE_BUSY of `jobs.start` masks it).
    const s = await testServer({
      SESHATLAS_COMPUTE_SERVER_MAX_CONCURRENT: '8',
      SESHATLAS_COMPUTE_SERVER_PER_USER_CONCURRENT: '8',
      SESHATLAS_COMPUTE_SERVER_JOBS_PER_DAY: '2',
    });
    servers.push(s);
    const c = s.client;
    await c.setup();
    const made = await c.ok<CaseView>(
      c.post(BASE, {
        title: 'Whole span',
        settings: { range: WHOLE, places: [PLACE], gender: 'female' },
        answers: {
          day_pillar: {
            state: 'answered',
            value: { kind: 'ganzhi', ganzhi: { stem: 0, branch: 0 } },
          },
        },
      }),
      201,
    );
    h.fake = 5000; // a job, not an inline answer
    const all = await Promise.all(
      Array.from({ length: 8 }, () => c.post(`${BASE}/${made.id}/derive`, {})),
    );
    try {
      expect(all.filter((r) => r.ok)).toHaveLength(2);
      for (const r of all.filter((x) => !x.ok)) {
        const body = (await r.clone().json()) as { code: string; errors?: { code: string }[] };
        expect([r.status, body.code, body.errors?.map((e) => e.code)]).toEqual([
          429,
          'COMPUTE_BUSY',
          ['JOBS_PER_DAY'],
        ]);
      }
      expect(jobsOf(s.ctx).running()).toBe(2);
    } finally {
      for (const r of all)
        if (r.ok) {
          const out = (await r.clone().json()) as Extract<DeriveResponse, { mode: 'job' }>;
          await c.delete(`${BASE}/${made.id}/derive/${out.job.id}`);
        }
    }
    expect(jobsOf(s.ctx).running()).toBe(0);
  }, 60_000);
});

// ---- trash, restore and purge of one case ------------------------------------------------------------------------------------

/** Status, problem code and first finding of an answer: `200`, `404 NOT_FOUND`, `422 VALIDATION_FAILED CASE_NOT_DELETED`. */
async function answer(res: Response): Promise<string> {
  if (res.ok) return String(res.status);
  const body = (await res.json()) as { code: string; errors?: { code: string }[] };
  return [res.status, body.code, body.errors?.[0]?.code].filter(Boolean).join(' ');
}

const hops = async (n: number) => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};

/**
 * Runs `during` to completion once, just before the first transaction that `go` opens or, for code that has no transaction there,
 * just before its first UPDATE of a case row: a competing request commits exactly where the old code had already read its checks.
 * Both points are outside any transaction, so the request can be awaited. It asserts that it fired.
 */
async function beforeWrite<T>(
  db: Db,
  during: () => Promise<unknown>,
  go: () => Promise<T>,
): Promise<T> {
  const root = db as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
  const real = { tx: root.tx, exec: root.exec };
  let fired = false;
  // own properties shadow the methods of the prototype: removing them puts the real ones back
  const release = () => {
    delete root.tx;
    delete root.exec;
  };
  const fire = async () => {
    if (fired) return;
    fired = true;
    release();
    await during();
  };
  root.tx = async (fn, opts) => {
    await fire();
    return await real.tx?.call(root, fn, opts);
  };
  root.exec = async (q) => {
    if ((q as { toSQL(): { sql: string } }).toSQL().sql.startsWith('update "rectification_cases"'))
      await fire();
    return await real.exec?.call(root, q);
  };
  try {
    const out = await go();
    expect(fired).toBe(true);
    return out;
  } finally {
    release();
  }
}

describe('trash, restore and purge of one case (H-H5-03, H-H5-07)', () => {
  let s: TestServer;
  let c: TestClient;
  beforeAll(async () => {
    s = await testServer();
    servers.push(s);
    c = s.client;
    await c.setup();
  }, 60_000);

  const db = () => s.ctx.db;
  const make = async (title: string) => (await c.ok<CaseView>(c.post(BASE, { title }), 201)).id;
  /** A case in the trash that holds one saved version. */
  const trashed = async (title: string) => {
    const id = await make(title);
    await c.ok(c.post(`${BASE}/${id}/revisions`, {}), 201);
    await c.ok(c.delete(`${BASE}/${id}`));
    return id;
  };
  const trash = (id: string) => c.delete(`${BASE}/${id}`);
  const restore = (id: string) => c.post(`${BASE}/${id}/restore`, {});
  const purge = (id: string) => c.post(`${BASE}/${id}/purge`, { confirm: shortId(id) });
  const auditsOf = async (action: string, id: string) =>
    (
      await db().rows(
        db()
          .select({ id: auditEvents.id })
          .from(auditEvents)
          .where(and(eq(auditEvents.action, action), eq(auditEvents.target_id, id))),
      )
    ).length;
  /** What the database holds for one case: its state, its saved versions, its tombstones and the audit rows of the three actions. */
  async function state(id: string) {
    const row = await db().row(
      db()
        .select({ deleted_at: rectificationCases.deleted_at })
        .from(rectificationCases)
        .where(eq(rectificationCases.id, id)),
    );
    return {
      case: row === undefined ? 'gone' : row.deleted_at === null ? 'live' : 'trashed',
      versions: (
        await db().rows(
          db()
            .select({ id: rectificationCaseRevisions.id })
            .from(rectificationCaseRevisions)
            .where(eq(rectificationCaseRevisions.case_id, id)),
        )
      ).length,
      tombstones: (
        await db().rows(
          db()
            .select({ id: tombstones.id })
            .from(tombstones)
            .where(
              and(eq(tombstones.record_type, 'rectification_case'), eq(tombstones.record_id, id)),
            ),
        )
      ).length,
      trashes: await auditsOf('rectify.case.delete', id),
      restores: await auditsOf('rectify.case.restore', id),
      purges: await auditsOf('rectify.case.purge', id),
    };
  }

  /** The two results of running a restore and a purge of one trashed case one after the other (the old synchronous code). */
  const RESTORE_THEN_PURGE = {
    restore: '200',
    purge: '422 VALIDATION_FAILED CASE_NOT_DELETED',
    case: 'live',
    versions: 1,
    tombstones: 0,
    trashes: 1,
    restores: 1,
    purges: 0,
  };
  const PURGE_THEN_RESTORE = {
    restore: '404 NOT_FOUND',
    purge: '200',
    case: 'gone',
    versions: 0,
    tombstones: 1,
    trashes: 1,
    restores: 0,
    purges: 1,
  };

  it('E-2a: two trashes of one case started together audit it once and agree on the time', async () => {
    const id = await make('trashed twice');
    const [x, y] = await Promise.all([trash(id), trash(id)]);
    const [a, b] = [
      (await x.json()) as { deleted_at: string },
      (await y.json()) as { deleted_at: string },
    ];
    expect(a.deleted_at).toBeTruthy();
    expect(b).toEqual(a);
    expect(await state(id)).toMatchObject({ case: 'trashed', trashes: 1, restores: 0 });
  });

  it('E-2a: two restores of one trashed case started together audit it once', async () => {
    const id = await trashed('restored twice');
    const res = await Promise.all([restore(id), restore(id)]);
    expect(await Promise.all(res.map(answer))).toEqual(['200', '200']);
    expect(await state(id)).toMatchObject({ case: 'live', trashes: 1, restores: 1 });
  });

  it('E-1: a purge that saw the case trashed, while a restore commits first, is refused and the saved version stays', async () => {
    const id = await trashed('purge meets restore');
    let restored: Response | undefined;
    const purged = await beforeWrite(
      db(),
      async () => {
        restored = await restore(id);
      },
      () => purge(id),
    );
    expect({
      restore: await answer(restored as Response),
      purge: await answer(purged),
      ...(await state(id)),
    }).toEqual(RESTORE_THEN_PURGE);
  });

  it('E-2b: a restore that reaches the case after a purge answers 404 and audits nothing', async () => {
    const id = await trashed('restore meets purge');
    let purged: Response | undefined;
    const restored = await beforeWrite(
      db(),
      async () => {
        purged = await purge(id);
      },
      () => restore(id),
    );
    expect({
      restore: await answer(restored),
      purge: await answer(purged as Response),
      ...(await state(id)),
    }).toEqual(PURGE_THEN_RESTORE);
  });

  for (const first of ['purge', 'restore'] as const)
    it(`a purge and a restore of one trashed case, ${first} first and the other n hops later, end as one serial order`, async () => {
      const bad: unknown[] = [];
      for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16, 24, 32]) {
        const id = await trashed(`sweep ${first} ${n}`);
        const [a, b] = first === 'purge' ? [purge, restore] : [restore, purge];
        const pa = a(id);
        await hops(n);
        const pb = b(id);
        const [ra, rb] = await Promise.all([pa, pb]);
        const out = {
          restore: await answer(first === 'restore' ? ra : rb),
          purge: await answer(first === 'purge' ? ra : rb),
          ...(await state(id)),
        };
        if (!isOneOf(out, [RESTORE_THEN_PURGE, PURGE_THEN_RESTORE])) bad.push({ n, out });
      }
      expect(bad).toEqual([]);
    }, 60_000);

  it("restore, trash and purge of another person's trashed case answer 404 and change nothing", async () => {
    // The state-conditional UPDATEs and the purge that replaced `ownCase` carry the user clause themselves: nothing else keeps a stranger out.
    const id = await trashed('theirs');
    const eve = newId();
    await db().exec(
      db()
        .insert(users)
        .values({ id: eve, passphrase_hash: null, created_at: 'x', updated_at: 'x' }),
    );
    await db().exec(
      db().update(rectificationCases).set({ user_id: eve }).where(eq(rectificationCases.id, id)),
    );
    const caseRow = () =>
      db().row(db().select().from(rectificationCases).where(eq(rectificationCases.id, id)));
    const before = { row: await caseRow(), ...(await state(id)) };
    expect(before).toMatchObject({ case: 'trashed', versions: 1, trashes: 1 });
    const out: string[] = [];
    for (const go of [restore, trash, purge]) out.push(await answer(await go(id)));
    expect(out).toEqual(['404 NOT_FOUND', '404 NOT_FOUND', '404 NOT_FOUND']);
    expect({ row: await caseRow(), ...(await state(id)) }).toEqual(before);
  });
});

/** True when `got` equals one of the allowed outcomes. */
const isOneOf = (got: unknown, allowed: unknown[]) =>
  allowed.some((a) => {
    try {
      expect(got).toEqual(a);
      return true;
    } catch {
      return false;
    }
  });

describe('the person of a case, purged between the check and the write (H-H5-13)', () => {
  let s: TestServer;
  let c: TestClient;
  beforeAll(async () => {
    s = await testServer();
    servers.push(s);
    c = s.client;
    await c.setup();
  }, 60_000);

  const db = () => s.ctx.db;
  /** A person in the trash: a case may still be linked to one, and only a trashed person can be purged. */
  const trashedPerson = async (name: string) => {
    const { id } = await c.ok<{ id: string }>(
      c.post('/api/entities', { type: 'person', name }),
      201,
    );
    await c.ok(c.delete(`/api/entities/${id}`));
    return id;
  };
  const purgePerson = (id: string) =>
    c.post(`/api/entities/${id}/purge`, {
      confirm: shortId(id),
      replace_with: 'placeholder',
      scrub: { mentions: false, plain_names: false },
    });
  const titled = async (title: string) =>
    await db().rows(
      db()
        .select({ id: rectificationCases.id, entity_id: rectificationCases.entity_id })
        .from(rectificationCases)
        .where(eq(rectificationCases.title, title)),
    );
  const REFUSED = '422 REFERENCE_INVALID ENTITY_UNKNOWN';

  it('E-6: a case created for a trashed person who is purged before the case is written is refused, and nothing is written', async () => {
    const person = await trashedPerson('Cora Create');
    let purged: Response | undefined;
    const res = await beforeWrite(
      db(),
      async () => {
        purged = await purgePerson(person);
      },
      () => c.post(BASE, { title: 'Created for a purged person', entity_id: person }),
    );
    expect({ purge: await answer(purged as Response), create: await answer(res) }).toEqual({
      purge: '200',
      create: REFUSED,
    });
    expect(await titled('Created for a purged person')).toEqual([]);
  });

  it('E-6: a case moved to a trashed person who is purged before the update is written is refused, and keeps its person', async () => {
    const person = await trashedPerson('Pia Patch');
    const { id } = await c.ok<CaseView>(c.post(BASE, { title: 'Moved to a purged person' }), 201);
    let purged: Response | undefined;
    const res = await beforeWrite(
      db(),
      async () => {
        purged = await purgePerson(person);
      },
      () => c.patch(`${BASE}/${id}`, { entity_id: person }),
    );
    expect({ purge: await answer(purged as Response), patch: await answer(res) }).toEqual({
      purge: '200',
      patch: REFUSED,
    });
    expect(await titled('Moved to a purged person')).toEqual([{ id, entity_id: null }]);
  });

  it('a body with an unknown person and a range outside the span still reports the person first', async () => {
    const settings = { range: { from: '1800-01-01', to: '1800-01-31', entered_as: 'solar' } };
    const body = {
      title: 'Two faults',
      entity_id: newId(),
      settings,
    };
    expect(await answer(await c.post(BASE, body))).toBe(REFUSED);
    const { id } = await c.ok<CaseView>(c.post(BASE, { title: 'Two faults, patched' }), 201);
    expect(
      await answer(await c.patch(`${BASE}/${id}`, { entity_id: body.entity_id, settings })),
    ).toBe(REFUSED);
  });
});

describe('the summary a finished search writes (H-H5-08)', () => {
  const weekday = (n: number) => ({ state: 'answered', value: { kind: 'weekday', weekday: n } });

  /**
   * A small search of a new case. `edit` is sent while the settle of the search holds the stamp of its summary: the settle reads the stamp
   * twice, for its audit row (the first call) and for the summary (the second, where the hold fires). The hold is armed when the job
   * starts: the old code had read the case by then, the new code reads it after. Returns what the search answered and the case as it ends.
   */
  async function searchedWhile(edit: (c: TestClient, id: string) => Promise<Response>) {
    const s = await testServer();
    servers.push(s);
    const c = s.client;
    await c.setup();
    const made = await c.ok<CaseView>(
      c.post(BASE, {
        title: 'Searched while edited',
        settings: { range: SMALL, places: [PLACE], gender: 'female' },
        answers: { weekday: weekday(3) },
      }),
      201,
    );
    let edited: Response | undefined;
    const hold = {
      calls: 0,
      at: 2,
      fired: false,
      during: async () => {
        edited = await edit(c, made.id);
      },
    };
    const jobs = jobsOf(s.ctx);
    const start = jobs.start.bind(jobs);
    const spy = vi.spyOn(jobs, 'start').mockImplementation((a) => {
      h.hold = hold;
      return start(a);
    });
    let out: DeriveResponse;
    try {
      // a small search is answered inline, after its settle (the inline limit is 2 s, the edit takes milliseconds)
      out = await c.ok<DeriveResponse>(c.post(`${BASE}/${made.id}/derive`, {}));
      expect(out.mode).toBe('inline');
    } finally {
      spy.mockRestore();
    }
    expect(hold.fired).toBe(true);
    expect(edited?.status).toBe(200);
    if (out.mode !== 'inline') throw new Error('expected inline');
    return {
      input_hash: out.result.input_hash,
      after: await c.ok<CaseView>(c.get(`${BASE}/${made.id}`)),
    };
  }

  it('E-3: an edit of the answers that commits after the search settled read the case leaves no summary behind', async () => {
    const { after } = await searchedWhile((c, id) =>
      c.patch(`${BASE}/${id}`, { answers: { weekday: weekday(5) } }),
    );
    expect(after.answers.weekday?.value).toEqual({ kind: 'weekday', weekday: 5 });
    // a summary of the answers the case no longer holds is the failure: the edit cleared it, the settle must not bring it back
    expect(after.summary).toBeNull();
    expect(after.input_hash).toBeNull();
  }, 60_000);

  // The settle swallows its errors, so the test above would also pass if the write never happened: this is the same search with an edit
  // that leaves what it read alone, and its summary must be written.
  it('E-3, the control: an edit that leaves the answers alone does not stop the summary', async () => {
    const { input_hash, after } = await searchedWhile((c, id) =>
      c.patch(`${BASE}/${id}`, { title: 'Renamed while searched' }),
    );
    expect(after.title).toBe('Renamed while searched');
    expect(after.summary).toMatchObject({ input_hash, stage: 'hard', runner: 'server' });
    expect(after.input_hash).toBe(input_hash);
  }, 60_000);
});
