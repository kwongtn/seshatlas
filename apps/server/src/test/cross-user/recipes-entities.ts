// Cross-user recipes: entities, stories, links, consent, charts, entity export. See engine.ts, seed.ts and matrix.test.ts.
import type { Area } from './known-holes.js';
import { canary } from './seed.js';

/** A canary of the account under attack (always A: the control run is A itself). */
const a = (table: string, field: string) => canary(table, field, 'A');

const NO_SCRUB = { mentions: false, plain_names: false };
const chartBody = { chart: 'western', format: 'svg', theme: 'light', header: 'minimal' } as const;

export const area: Area = {
  recipes: {
    // ---- lists: the attacker looks for the other account's names
    'GET /api/entities': {
      expect: 'no-canary',
      attack: () => [
        { query: { q: a('entities', 'name') } },
        { query: { q: a('entities', 'name_trashed'), deleted: 'only' } },
        { query: { is_client: 'true' } },
      ],
    },
    'GET /api/entity-suggestions': {
      expect: 'no-canary',
      attack: () => ({ query: { q: a('entities', 'name') } }),
    },

    // Nothing in the body names another account's object (a pseudonym that collides would echo the canary back, which the engine
    // cannot tell from a leak): the attack is that creating an entity as B adds B's own rows and shows nothing of A.
    'POST /api/entities': {
      expect: 'no-canary',
      attack: () => ({ json: { type: 'person', name: 'Ghost Writer', summary: 'plain' } }),
      control: 'ok',
      digest: 'new-rows-ok',
      note: 'the response is the new entity itself, so the owner sees none of its canaries: the control only proves the body is valid',
    },

    // ---- entities by id
    'GET /api/entities/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.entity } }),
    },
    'PATCH /api/entities/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.entity }, json: { summary: 'taken over' } }),
    },
    'DELETE /api/entities/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.entity } }),
    },
    'POST /api/entities/:id/restore': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.entity_trashed } }),
    },
    // purge and its preview need the entity in the trash. The purge ends with wal_checkpoint(TRUNCATE), which cannot run inside the
    // engine's SAVEPOINT (500), so a wrong confirmation is sent: the owner gets PURGE_CONFIRMATION_MISMATCH (a real object, 409) after
    // the ownership check, a foreign account must get the 404 of an unknown id, and nothing is ever deleted.
    'POST /api/entities/:id/purge': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({
        params: { id: c.f.entity_trashed },
        json: { confirm: 'not-the-short-id', replace_with: 'anonymous', scrub: NO_SCRUB },
      }),
    },
    'POST /api/entities/:id/purge-preview': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({
        params: { id: c.f.entity_trashed },
        json: { scrub: { mentions: true, plain_names: true } },
      }),
    },
    'GET /api/entities/:id/export': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.entity } }),
    },

    // ---- stories
    'POST /api/entities/:id/stories': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({
        params: { id: c.f.entity },
        json: { date: '2026-10-05', text: 'planted', tags: [] },
      }),
    },
    'PATCH /api/stories/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.story }, json: { text: 'taken over' } }),
    },
    'DELETE /api/stories/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.story } }),
    },
    // restore only answers for a story in the trash; the owner reaches it, a foreign account must get the unknown id's 404
    'POST /api/stories/:id/restore': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.story_trashed } }),
    },

    // ---- links and consent
    'PUT /api/entities/:id/links': {
      expect: 'same-404-as-unknown',
      attack: (c) => [
        // the attacker's own entity in the path, the other account's entity in the body
        {
          params: { id: c.o.entity },
          json: { links: [{ entity_id: c.f.entity_target, relation: 'friend' }] },
        },
        // the other account's entity in the path, the attacker's own target in the body
        {
          params: { id: c.f.entity },
          json: { links: [{ entity_id: c.o.entity_target, relation: 'friend' }] },
        },
      ],
    },
    // Two attacks: the other account's entity in the path, and B's own client citing the consent text version only A holds (A has
    // version 2, B only 1). The second is refused as CONSENT_TEXT_REQUIRED, which is the "unknown" answer for this body.
    'POST /api/entities/:id/consent': {
      expect: 'same-404-as-unknown',
      refusals: ['CONSENT_TEXT_REQUIRED'],
      attack: (c) => [
        {
          params: { id: c.f.entity },
          json: { llm_export: true, redaction_min: 'pseudonymize', note: 'forged consent' },
        },
        {
          params: { id: c.o.client },
          json: {
            llm_export: true,
            redaction_min: 'pseudonymize',
            text_version: c.fv.consent_text_version,
            channel: 'in_person',
          },
        },
      ],
    },

    // ---- charts
    'POST /api/entities/:id/charts/recompute': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.entity } }),
    },
    'GET /api/entities/:id/charts': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.entity } }),
    },
    'POST /api/entities/:id/charts/copy': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({
        params: { id: c.f.entity },
        json: { provider_id: 'western-astrology', language: 'en' },
      }),
    },
    'POST /api/entities/:id/charts/export': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.entity }, json: chartBody }),
    },
    // reads no entity and no birth data: a sample chart of an installed style
    'GET /api/chart-styles/preview': {
      expect: 'no-canary',
      attack: () => ({
        query: { family: 'western', style: 'chart-style-default', theme: 'light', language: 'en' },
      }),
      control: 'ok',
      note: 'the response is a made-up sample drawing: no canary can be in it, the control proves the request is valid',
    },
  },
  holes: {
    'PATCH /api/stories/:id': {
      slice: 'hole',
      kinds: ['status'],
      reason:
        "apps/server/src/entities/routes.ts ownStory finds the story by id alone, then liveRow() says 'Entity not found' for another account's story but 'Story not found' for an unknown id: B can tell a real story id from an unknown one",
    },
    'POST /api/stories/:id/restore': {
      slice: 'hole',
      kinds: ['status'],
      reason:
        "apps/server/src/entities/routes.ts ownStory finds the story by id alone, then liveRow() says 'Entity not found' for another account's story but 'Story not found' for an unknown id: B can tell a real story id from an unknown one",
    },
    'DELETE /api/stories/:id': {
      slice: 'hole',
      kinds: ['status'],
      reason:
        "apps/server/src/entities/routes.ts ownStory finds the story by id alone, then liveRow() says 'Entity not found' for another account's story but 'Story not found' for an unknown id: B can tell a real story id from an unknown one",
    },
  },
};
