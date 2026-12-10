// Cross-user recipes: rectify routes. See engine.ts (Recipe), seed.ts (what exists) and matrix.test.ts (how it runs).
// The seed holds one live case (revision 1) of the person `entity`, a trashed case and no derive job. The matrix mocks nothing;
// the built-in question pack and server compute are available here (the owner's estimate and derive answer 2xx).
import { RECTIFY_ENGINE_VERSION, shortId } from '@seshatlas/core';
import type { Area } from './known-holes.js';

/** A summary the server accepts (the same engine version as the server's). */
const SUMMARY = {
  input_hash: 'a'.repeat(64),
  engine_version: RECTIFY_ENGINE_VERSION,
  stage: 'hard',
  runner: 'browser-worker',
  capabilities: [],
  computed_at: '2026-11-12T10:00:00+08:00',
  measure: { total_ms: 3_600_000, windows: 4, days: 3, hours_per_day: 1.5 },
  best: [{ start: 1, end: 2 }],
  conflicts: 0,
} as const;

// A time window around the seed person's birth (1990-05-17 08:30 +08:00, a documented birth, so adopt wants the short id).
const WINDOW = {
  start: Date.parse('1990-05-17T08:00:00+08:00'),
  end: Date.parse('1990-05-17T09:00:00+08:00'),
};

/** The case of the account under attack in the path: used by every route that has `:id`. */
const own = (c: { f: { case: string } }) => ({ id: c.f.case });

export const area: Area = {
  recipes: {
    // ---- instance-wide or account-wide reads
    'GET /api/rectify/capabilities': {
      expect: 'no-canary',
      control: 'ok',
      note: 'the answer holds versions, switches and limits only (no text a canary could sit in); the control proves the request is valid',
    },
    'GET /api/rectify/pack': {
      expect: 'no-canary',
      control: 'ok',
      note: 'the answer is the question pack (the built-in one) and the installed list: public content, no account text in it',
    },
    // access `shared`: the instance's own time-zone data, nothing of an account in it
    'GET /api/rectify/tz-segments': {
      expect: 'no-canary',
      attack: () => ({ query: { tz: 'Asia/Kuala_Lumpur', from: '2026-01-01', to: '2026-12-31' } }),
      control: 'ok',
      note: 'shared route: zone data of the server; no canary can be in it',
    },

    // ---- cases
    'GET /api/rectify/cases': {
      expect: 'no-canary',
      attack: (c) => [{}, { query: { entity_id: c.f.entity } }, { query: { deleted: 'only' } }],
    },
    // the foreign id is in the body: B may not start a case about A's person
    'POST /api/rectify/cases': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ json: { title: 'Planted', entity_id: c.f.entity } }),
    },
    'GET /api/rectify/cases/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => [{ params: own(c) }, { params: { id: c.f.case_trashed } }],
    },
    'PATCH /api/rectify/cases/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => [
        { params: own(c), json: { notes: 'taken over' } },
        // B's own case, re-pointed at A's person (a later adopt would write A's birth data)
        { params: { id: c.o.case }, json: { entity_id: c.f.entity } },
      ],
    },
    'POST /api/rectify/cases/:id/answers/:key/undo': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { ...own(c), key: 'birth_time' } }),
    },
    'DELETE /api/rectify/cases/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: own(c) }),
    },
    'POST /api/rectify/cases/:id/restore': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.case_trashed } }),
    },
    // The purge ends with `checkpointWal` (SQLite: wal_checkpoint(TRUNCATE); PostgreSQL: a rewrite of the touched tables, ADR-0157),
    // which cannot run inside the engine's transaction (`IN_TX`, 500), so a wrong confirmation is
    // sent: the owner gets PURGE_CONFIRMATION_MISMATCH (422) after the ownership check, a foreign account must get the unknown
    // id's 404, and nothing is ever deleted.
    'POST /api/rectify/cases/:id/purge': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.case_trashed }, json: { confirm: 'not-the-short-id' } }),
    },

    // ---- saved versions and the summary cache
    'GET /api/rectify/cases/:id/revisions': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: own(c) }),
    },
    'POST /api/rectify/cases/:id/revisions': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: own(c), json: { reason: 'manual' } }),
    },
    'GET /api/rectify/cases/:id/revisions/:revision': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { ...own(c), revision: c.fv.case_revision } }),
    },
    'POST /api/rectify/cases/:id/revisions/:revision/restore': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { ...own(c), revision: c.fv.case_revision } }),
    },
    'PUT /api/rectify/cases/:id/summary': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: own(c), json: SUMMARY }),
    },

    // ---- server-side derive: the gates (operator and person switch, pack) come AFTER the ownership check, so a foreign case must
    // never get past 404
    'GET /api/rectify/cases/:id/estimate': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: own(c) }),
    },
    'POST /api/rectify/cases/:id/derive': {
      expect: 'same-404-as-unknown',
      // A hard stage that names techniques is refused (422 HARD_STAGE_TAKES_NO_WINDOWS) after ownCase, the gate and the pack, and
      // before a job starts: a started job lives outside the engine's SAVEPOINT and would write its audit row and summary later.
      attack: (c) => ({ params: own(c), json: { stage: 'hard', technique_ids: [] } }),
    },
    // the seed holds no derive job id, so the owner gets 404 for the job too (the job registry is in memory, outside the database)
    'GET /api/rectify/cases/:id/derive/:job': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { ...own(c), job: c.f.report } }),
      control: 'none',
      note: 'no derive job id in the seed: the owner also gets 404 for the job; the case id in the path is a real one of A',
    },
    'DELETE /api/rectify/cases/:id/derive/:job': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { ...own(c), job: c.f.report } }),
      control: 'none',
      note: 'no derive job id in the seed: the owner also gets 404 for the job; the case id in the path is a real one of A',
    },

    // ---- adopt writes the person's birth data: the case decides which person, so the path is the only way in
    'POST /api/rectify/cases/:id/adopt': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({
        params: own(c),
        json: {
          window: WINDOW,
          birth_time: '1990-05-17T08:15:00+08:00',
          write_tz: false,
          write_location: false,
          place_id: null,
          confirm_replace: shortId(c.f.entity),
        },
      }),
    },
    // the seed has no adoption: the owner reaches NOTHING_TO_UNDO (422), a real case, so the attack is not vacuous
    'POST /api/rectify/cases/:id/adopt/undo': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: own(c) }),
    },
  },
  holes: {},
};
