// Cross-user recipes: readings, interpretations, predictions, follow-ups, attachments, search and the rest of the reading family.
// See engine.ts (Recipe), seed.ts (what exists) and matrix.test.ts (how it runs).
import { threeCard } from '../harness.js';
import type { Attack } from './engine.js';
import type { Area } from './known-holes.js';

/** A 1x1 PNG: valid for the upload route, and not a photo any seeded account holds (attachments are content-addressed). */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const photoForm = () => {
  const f = new FormData();
  f.set('file', new File([PNG], 'one-pixel.png', { type: 'image/png' }));
  return f;
};

/** A full-text hit on the question of the other account's first reading (every text field carries a canary). */
const A_QUESTION = 'CANARY_readings_question_A';

/** A valid session body (the client of the path's reading owns the session). */
const SESSION = { duration_min: 30, mode: 'online', fee: 10, currency: 'MYR' } as const;

export const area: Area = {
  recipes: {
    // ---- readings ----
    'GET /api/readings': {
      expect: 'no-canary',
      // the default list, the trash, a full-text hit on the other account's question, and every filter that names a foreign id
      attack: (c): Attack[] => [
        {},
        { query: { deleted: 'only' } },
        { query: { q: A_QUESTION } },
        { query: { q: 'CANARY' } },
        { query: { querent: c.f.client } },
        { query: { entity_id: c.f.entity } },
        { query: { mentions_entity_id: c.f.entity } },
        { query: { tags: [c.fv.tag_name] } },
      ],
    },
    'POST /api/readings': {
      expect: 'same-404-as-unknown',
      // a create route: the foreign id sits in the body (mention, querent, reader; a session whose client is foreign)
      attack: (c): Attack[] => [
        { json: threeCard({ mentions: [c.f.entity] }) },
        { json: threeCard({ querent: { type: 'entity', id: c.f.entity } }) },
        { json: threeCard({ reader: { type: 'entity', id: c.f.entity } }) },
        {
          json: threeCard({
            kind: 'session',
            querent: { type: 'entity', id: c.f.client },
            session: SESSION,
          }),
        },
      ],
    },
    'GET /api/readings/:id': {
      expect: 'same-404-as-unknown',
      // a plain reading, a session (fee, booking reference), a trashed one (a detail opens for the trash too)
      attack: (c): Attack[] => [
        { params: { id: c.f.reading } },
        { params: { id: c.f.reading_session } },
        { params: { id: c.f.reading_trashed } },
      ],
    },
    'PATCH /api/readings/:id': {
      expect: 'same-404-as-unknown',
      // r1 of every account is at revision 2 (the seed edits it once); reading_client is at revision 1
      attack: (c): Attack[] => [
        { params: { id: c.f.reading }, json: { question: 'taken over', expected_revision: 2 } },
        {
          params: { id: c.o.reading_client },
          json: { mentions: [c.f.entity], expected_revision: 1 },
        },
        {
          params: { id: c.o.reading_client },
          json: { querent: { type: 'entity', id: c.f.entity }, expected_revision: 1 },
        },
        {
          params: { id: c.o.reading_client },
          json: { reader: { type: 'entity', id: c.f.entity }, expected_revision: 1 },
        },
      ],
    },
    'DELETE /api/readings/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.reading } }),
    },
    'POST /api/readings/:id/restore': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.reading_trashed } }),
    },
    'GET /api/readings/:id/revisions': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.reading } }),
    },
    'POST /api/readings/:id/purge': {
      expect: 'same-404-as-unknown',
      // The purge ends in `checkpointWal` (SQLite: `wal_checkpoint(TRUNCATE)`; PostgreSQL: a rewrite of the touched tables, ADR-0157),
      // and neither can run inside the matrix's transaction (`IN_TX`: the owner control would get a 500), so the target is attacked
      // with a body that stops short of the purge itself: a wrong confirmation for the
      // trashed reading, and the right one for a LIVE reading (READING_NOT_DELETED). Without the ownership check the foreign
      // account would see 422 where an unknown id gets 404.
      attack: (c): Attack[] => [
        { params: { id: c.f.reading_trashed }, json: { confirm: 'nope' } },
        { params: { id: c.f.reading }, json: { confirm: c.f.reading.slice(0, 8) } },
      ],
    },

    // ---- attachments (photos) ----
    'POST /api/readings/:id/attachments': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.reading }, form: photoForm }),
    },
    'GET /api/attachments/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.attachment } }),
    },
    'GET /api/attachments/:id/thumb': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.attachment } }),
    },
    'DELETE /api/attachments/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.attachment } }),
    },
    'POST /api/attachments/:id/restore': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.attachment_trashed } }),
    },

    // ---- search and browse ----
    'GET /api/search': {
      expect: 'no-canary',
      attack: (): Attack[] => [{ query: { q: A_QUESTION } }, { query: { q: 'CANARY' } }],
    },
    'GET /api/tags': { expect: 'no-canary' },
    'GET /api/cards/:card': {
      expect: 'no-canary',
      // major-18 is in every seeded reading: the card page lists the readings that hold it
      attack: () => ({ params: { card: 'rws-1909/major-18' } }),
    },
    'GET /api/calendar': {
      expect: 'no-canary',
      // The response is dates and counts, with no canary to find. Each account has two days the other has not (own_day and
      // client_day), so a calendar that counts the other account's readings shows one of them. The range holds all four days.
      control: 'ok',
      attack: () => ({ query: { from: '2026-09-01', to: '2026-11-30' } }),
      needles: (c) => [c.fv.own_day, c.fv.client_day],
      note: 'dates are no global canary, so the days only the other account has are named as needles; the owner control is ok (its own days are in the range, checked by hand)',
    },

    // ---- the LLM loop: bundle, export, paste-back, predictions, follow-ups ----
    'POST /api/readings/:id/bundle-preview': {
      expect: 'no-canary',
      // `history` pulls the person's OTHER readings into the bundle (raw SQL): name the other account's client and entity
      // as the filter. The attacker's own reading is in the path; nothing is written (a preview).
      attack: (c): Attack[] => [
        { params: { id: c.o.reading }, json: {} },
        {
          params: { id: c.o.reading },
          json: { variant: 'history', history_filter: { querent: c.f.client } },
        },
        {
          params: { id: c.o.reading },
          json: { variant: 'history', history_filter: { entity_id: c.f.entity } },
        },
        {
          params: { id: c.o.reading },
          json: { variant: 'history', history_filter: { mentions_entity_id: c.f.entity } },
        },
      ],
      note: 'The path id of this route is checked by the same liveReading() as POST /exports below; its foreign id is covered there. The history attacks answer 200 for unknown ids too, so they cannot be same-404.',
    },
    'POST /api/readings/:id/exports': {
      expect: 'same-404-as-unknown',
      attack: (c): Attack[] => [
        { params: { id: c.f.reading }, json: { destination: 'clipboard' } },
        {
          params: { id: c.o.reading },
          json: {
            destination: 'clipboard',
            variant: 'continue',
            question: 'And then?',
            interpretation_id: c.f.interp_accepted,
          },
        },
        // a personal template of the other account
        {
          params: { id: c.o.reading },
          json: { destination: 'clipboard', template_id: c.f.template },
        },
      ],
    },
    'GET /api/readings/:id/exports': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.reading } }),
    },
    'GET /api/readings/:id/interpretations': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.reading } }),
    },
    'POST /api/readings/:id/interpretations': {
      expect: 'same-404-as-unknown',
      attack: (c): Attack[] => [
        { params: { id: c.f.reading }, json: { channel: 'manual', body_markdown: 'my words' } },
        // the foreign export record, on the attacker's own reading
        {
          params: { id: c.o.reading },
          json: {
            channel: 'paste',
            body_markdown: 'pasted words',
            author: { provider: 'anthropic', model: 'm1' },
            export_record_id: c.f.export_record,
          },
        },
      ],
    },
    'PATCH /api/interpretations/:id': {
      expect: 'same-404-as-unknown',
      attack: (c): Attack[] => [
        { params: { id: c.f.interp_manual }, json: { rating: 4, body_markdown: 'overwritten' } },
        { params: { id: c.f.interp_accepted }, json: { rating: 1 } },
      ],
    },
    'DELETE /api/interpretations/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.interp_manual } }),
    },
    'POST /api/interpretations/:id/restore': {
      expect: 'same-404-as-unknown',
      // the trashed interpretation: a live one is refused for the owner too, before the ownership check is reached
      attack: (c) => ({ params: { id: c.f.interp_trashed } }),
    },
    'POST /api/interpretations/:id/predictions': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({
        params: { id: c.f.interp_accepted },
        json: { text: 'it will rain', horizon: { kind: 'open' } },
      }),
    },
    'PATCH /api/predictions/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.prediction }, json: { text: 'changed' } }),
    },
    'POST /api/readings/:id/followups': {
      expect: 'same-404-as-unknown',
      attack: (c): Attack[] => [
        { params: { id: c.f.reading }, json: { outcome: 'happened' } },
        // the foreign prediction, on the attacker's own reading
        {
          params: { id: c.o.reading },
          json: { outcome: 'happened', prediction_id: c.f.prediction },
        },
      ],
    },
    'PATCH /api/followups/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.followup }, json: { text: 'changed' } }),
    },
    'DELETE /api/followups/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.followup } }),
    },
    'POST /api/followups/:id/restore': {
      expect: 'same-404-as-unknown',
      // the trashed follow-up: a live one is refused for the owner too, before the ownership check is reached
      attack: (c) => ({ params: { id: c.f.followup_trashed } }),
    },
    'GET /api/open-loops': {
      expect: 'no-canary',
      // prediction_open checks in on 2026-11-25: due before `until`, and its text carries a canary
      attack: () => ({ query: { until: '2027-06-01T00:00:00+08:00' } }),
    },
    'GET /api/feeds/checkins.ics': {
      expect: 'exempt:token auth, covered by the canary tests',
    },

    // ---- statistics, context, lookups, learners ----
    'GET /api/stats': {
      expect: 'no-canary',
      attack: (c): Attack[] => [{}, { query: { querent: c.f.client } }],
    },
    'GET /api/readings/:id/context': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.reading } }),
    },
    'POST /api/readings/:id/context/recompute': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.reading }, json: {} }),
    },
    'GET /api/context': {
      expect: 'no-canary',
      control: 'ok',
      attack: () => ({ query: { datetime: '2026-10-31T17:48:00+08:00', tz: 'Asia/Kuala_Lumpur' } }),
      note: 'a preview of lunar and moon facts for a typed instant: no stored data is read, so no canary can appear',
    },
    'GET /api/entity-names': {
      expect: 'no-canary',
      // the other account's person, client and trashed person: unknown ids are left out
      attack: (c) => ({
        query: { ids: [c.f.entity, c.f.client, c.f.entity_target, c.f.entity_trashed] },
      }),
    },
    'POST /api/learn/sky-window': {
      expect: 'no-canary',
      control: 'ok',
      attack: () => ({
        json: { from: '2026-10-31T00:00:00+08:00', span_s: 86_400, series: ['bodies'] },
      }),
      note: 'typed values in, computed values out, nothing stored: no canary can appear; the check proves the answer holds nothing of the other account',
    },
    'POST /api/learn/flow': {
      expect: 'no-canary',
      control: 'ok',
      attack: () => ({
        json: {
          chart: 'bazi',
          birth: { date: '1990-05-17', time: '08:30', tz: 'Asia/Kuala_Lumpur' },
          gender: 'female',
          at: ['2026-10-31T17:48:00+08:00'],
        },
      }),
      note: 'typed birth data in, a computed flow out, nothing stored: no canary can appear',
    },
    'GET /api/birth/lunar-to-solar': {
      expect: 'no-canary',
      control: 'none',
      attack: () => ({ query: { year: '2026', month: '9', day: '15', tz: 'Asia/Kuala_Lumpur' } }),
      note: 'shared: a pure calendar conversion, the response cannot carry the owner canaries',
    },
    'GET /api/ephemeris': {
      expect: 'no-canary',
      control: 'none',
      note: 'shared: the ephemeris backend status of the instance, the response cannot carry the owner canaries',
    },
    'GET /api/glyph-sets': {
      expect: 'no-canary',
      control: 'none',
      note: 'shared: the glyph sets of the data directory (instance-wide, no user row is read), the response cannot carry the owner canaries',
    },
    'GET /api/glyph-sets/:set/:key': {
      expect: 'no-canary',
      control: 'none',
      status: 404,
      attack: () => ({ params: { set: 'mine', key: 'tzolkin-imix' } }),
      note: 'shared: one picture of an instance-wide glyph set; the seeded data directory holds none, so every account gets the same plain 404',
    },
    // CP-3 T2: the installed diagram packs are instance-wide (a pack belongs to the data directory); the review of a zip is for an administrator
    'GET /api/chart-diagrams': {
      expect: 'no-canary',
      control: 'none',
      note: 'shared: the diagram packs of the data directory (instance-wide, no user row is read, installing adds nobody a choice), the response cannot carry the owner canaries',
    },
    'GET /api/chart-diagrams/:ref': {
      expect: 'no-canary',
      control: 'none',
      status: 404,
      attack: () => ({ params: { ref: 'mine' } }),
      note: 'shared: the files of one installed diagram pack; the seeded data directory holds none, so every account gets the same plain 404',
    },
    'POST /api/chart-diagrams/validate': {
      expect: 'refused:403',
      code: 'ADMIN_ONLY',
      control: 'none',
      attack: () => ({ form: photoForm }),
      note: 'admin: reviewing a diagram pack zip; a member is refused (403 ADMIN_ONLY) before the body is read, and no per-user data is reached',
    },
    // CP-3 T1: the upload, its validate-only twin and the delete are instance routes: a member is refused before anything is read
    'POST /api/glyph-sets/validate': {
      expect: 'refused:403',
      code: 'ADMIN_ONLY',
      control: 'none',
      attack: () => ({ form: photoForm }),
      note: 'admin: reviewing a glyph set zip; a member is refused (403 ADMIN_ONLY) before the body is read, and no per-user data is reached',
    },
    'POST /api/glyph-sets': {
      expect: 'refused:403',
      code: 'ADMIN_ONLY',
      control: 'none',
      attack: () => ({ form: photoForm }),
      note: 'admin: installing a glyph set; a member is refused (403 ADMIN_ONLY) before the body is read, and no per-user data is reached',
    },
    'DELETE /api/glyph-sets/:id': {
      expect: 'refused:403',
      code: 'ADMIN_ONLY',
      control: 'none',
      attack: () => ({ params: { id: 'mine' } }),
      note: 'admin: deleting a glyph set; a member is refused (403 ADMIN_ONLY) before the params are read, and no per-user data is reached',
    },
  },
  holes: {},
};
