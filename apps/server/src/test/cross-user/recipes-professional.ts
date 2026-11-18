// Cross-user recipes: professional routes (consent texts, reports, retention, subject export, the per-client audit).
// See engine.ts (Recipe), seed.ts (what exists) and matrix.test.ts (how it runs).
import type { Attack } from './engine.js';
import type { Area } from './known-holes.js';

/** A report body the session of every account accepts: its summary is set, so no interpretation has to be ticked. */
const REPORT = {
  interpretation_ids: [],
  include_followups: false,
  include_fee: true,
  disclaimer_ids: ['not-advice'],
} as const;

export const area: Area = {
  recipes: {
    'GET /api/consent-texts': { expect: 'no-canary' },
    'POST /api/consent-texts': {
      expect: 'no-canary',
      // A create route: the attacker legitimately writes its own next version. Nothing of the other account may come back, and
      // no row of the other account may change. (The body cannot be the other account's text: the response would echo its
      // canary. Version 2 of A and version 1 of B are the seed's way to see a version counter shared between accounts: B must
      // get version 2, not 3, but the engine reads no number, so that part is left to the unit tests.)
      control: 'ok',
      digest: 'new-rows-ok',
      attack: () => ({ json: { title: 'Our policy', body: 'Read this before we begin.' } }),
      note: 'a create route answers with the caller own input only, so the owner response holds no canary',
    },

    'POST /api/readings/:id/reports': {
      expect: 'same-404-as-unknown',
      // the other account's session reading in the path; then the attacker's own session with the other account's accepted
      // interpretation in the body (a foreign one is refused exactly like an unknown one: the handler looks only inside the
      // attacker's own reading)
      refusals: ['INTERPRETATION_NOT_ACCEPTED'],
      attack: (c): Attack[] => [
        { params: { id: c.f.reading_session }, json: REPORT },
        {
          params: { id: c.o.reading_session },
          json: { ...REPORT, interpretation_ids: [c.f.interp_accepted] },
        },
      ],
    },
    'GET /api/readings/:id/reports': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.reading_session } }),
    },
    'GET /api/reports/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.report } }),
    },
    'DELETE /api/reports/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.report } }),
    },

    'GET /api/clients/retention': {
      expect: 'no-canary',
      // the seed's client keeps 1 month from a reading of 2026-09: it is due, and its name carries a canary
    },
    'GET /api/entities/:id/subject-export': {
      expect: 'same-404-as-unknown',
      attack: (c): Attack[] => [
        { params: { id: c.f.client } },
        // not a client: a foreign person must not get NOT_A_CLIENT (422) where an unknown id gets 404
        { params: { id: c.f.entity } },
      ],
    },
    'GET /api/entities/:id/audit': {
      expect: 'same-404-as-unknown',
      attack: (c): Attack[] => [{ params: { id: c.f.client } }, { params: { id: c.f.entity } }],
    },
  },
  holes: {},
};
