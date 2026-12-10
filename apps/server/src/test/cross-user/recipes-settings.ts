// Cross-user recipes: session, settings, packs, decks, prompts, overlays, annotations, sessions list. See engine.ts, seed.ts and matrix.test.ts.
import { PASSPHRASE } from '../harness.js';
import type { Attack, Ctx, Recipe } from './engine.js';
import type { Area } from './known-holes.js';
import { B_PASSPHRASE } from './run.js';
import { canary, type Tag } from './seed.js';

/** The tag of the account that SENDS the request (`c.o`; the owner itself in the control run): its tag name ends in `_a` or `_b`. */
const tagOf = (c: Ctx): Tag => (c.ov.tag_name.endsWith('_b') ? 'B' : 'A');
const own = (c: Ctx, table: string, field: string) => canary(table, field, tagOf(c));

/**
 * The sender re-saves exactly what the seed wrote for it (same deck, same card, same text). An upsert that is a no-op on the
 * sender's own row leaves the whole database identical, so the strict digest still proves that no row of the OTHER account was
 * deleted, replaced or merged by the write (the overlay route deletes by (user, deck): the filter is what is under test).
 */
const ownOverlay = (c: Ctx) => ({
  locale: 'en',
  cards: {
    [c.ov.card_key]: {
      keywords: [own(c, 'pack_overlays', 'keyword').toLowerCase()],
      text: own(c, 'pack_overlays', 'text'),
      notes: own(c, 'pack_overlays', 'notes'),
    },
  },
  position_meanings: {},
});
const ownAnnotation = (c: Ctx) => ({
  kind: 'card',
  pack_id: c.ov.deck_id,
  ref: c.ov.card_key,
  locale: null,
  name: own(c, 'user_annotations', 'name'),
  note: own(c, 'user_annotations', 'note'),
  review: 'needs_review',
  review_note: own(c, 'user_annotations', 'review_note'),
});

/** The settings document of the sender, written by the sender (a valid `PUT /api/settings` body: every field without a default). */
const SETTINGS = {
  name: 'Bea at her desk',
  tz: 'Asia/Kuala_Lumpur',
  ui_locale: 'en',
  default_deck_id: null,
  default_spread_id: null,
  show_streaks: false,
  redaction_defaults: { clipboard: 'none', file: 'none' },
  bundle_defaults: { template_id: null, max_tokens: 8000 },
  saved_filters: [],
} as const;

const BLOCK = { category: 'persona', title: { en: 'Plain block' }, body: { en: 'Plain body.' } };
const template = (blocks: string[]) => ({
  name: { en: 'Plain template' },
  blocks,
  order_mode: 'category',
});

/**
 * An admin route (MU.1): the second account is a member and the dispatcher answers 403 ADMIN_ONLY before the handler runs.
 * The admin side of the role run (the first account passes) is in `auth/roles.test.ts`: the control is `none` here because
 * some of these routes write a backup or the mirror.
 */
const ADMIN = (what: string): Recipe => ({
  expect: 'refused:403',
  code: 'ADMIN_ONLY',
  control: 'none',
  note: `${what} is an instance route: a member is refused; no per-user data is reached`,
});

const OWN_WRITE =
  'the sender writes its OWN rows (legitimate: the digest ignores rows with its user_id and nothing else may change); the request carries no id of another account, so there is nothing else to attack';

export const area: Area = {
  recipes: {
    // ---- session, setup, login: public, or about the caller's own cookie
    'GET /api/session': {
      expect: 'exempt:public: the session state of the caller; before login it holds nothing',
    },
    'POST /api/setup': {
      expect:
        'exempt:public: first-run setup, refused with SETUP_ALREADY_DONE once an account exists',
    },
    'POST /api/login': {
      expect:
        'exempt:public: a login rotates the caller session; covered by the auth tests (single-user until MU.1)',
    },
    'GET /api/about': {
      expect: 'exempt:public: the licence, the source link and the build; nothing user-owned',
    },
    // The request names no id: it ends the session of its own cookie. The engine restores the cookie jar of the shared client after
    // each phase, so the logout is really sent. B's own session row goes (legitimate), nothing else may change.
    'POST /api/logout': {
      expect: 'no-canary',
      control: 'ok',
      digest: 'foreign-only',
      note: 'the sender ends its OWN session; the request carries no id, so there is nothing of the other account to name; the answer is the logged-out state',
    },
    // The sender changes its OWN passphrase with its OWN current one (each account has its own: PASSPHRASE for A, B_PASSPHRASE for B).
    // The request names no id of the other account. What it can still prove: no row of the other account changes (users, sessions),
    // nothing of it comes back, and the attacker is not handed a session of the other account.
    'POST /api/session/passphrase': {
      expect: 'no-canary',
      attack: (c) => ({
        json: {
          current: tagOf(c) === 'B' ? B_PASSPHRASE : PASSPHRASE,
          passphrase: 'another long passphrase 42',
        },
      }),
      control: 'ok',
      digest: 'foreign-only',
      note: 'each account changes its OWN passphrase with its own current one (the handler verifies against the session user, not the first account). No row of the other account changes and nothing of it comes back.',
    },

    // ---- settings
    'GET /api/settings': { expect: 'no-canary' },
    'PUT /api/settings': {
      expect: 'no-canary',
      attack: () => ({ json: SETTINGS }),
      digest: 'foreign-only',
      note: OWN_WRITE,
    },
    'GET /api/settings/charts': {
      expect: 'no-canary',
      control: 'ok',
      note: 'the chart options are enumerations and pack ids: no free text, so no canary can appear',
    },
    'PATCH /api/settings/charts': {
      expect: 'no-canary',
      attack: () => ({ json: { language: 'en' } }),
      control: 'ok',
      digest: 'foreign-only',
      note: `${OWN_WRITE}; no free text in the answer`,
    },
    'POST /api/settings/ics-feed': {
      expect: 'no-canary',
      control: 'ok',
      digest: 'foreign-only',
      note: `${OWN_WRITE}; the answer is the sender's own new URL (the other account's feed token is a canary, so a leak of it is caught)`,
    },
    'DELETE /api/settings/ics-feed': {
      expect: 'no-canary',
      control: 'ok',
      digest: 'foreign-only',
      note: OWN_WRITE,
    },

    // ---- catalogs (global packs): only the caller's own personal layers may be merged into the answer
    'GET /api/decks': {
      expect: 'no-canary',
      control: 'ok',
      note: 'the deck list carries pack names only; the personal layers (names, overlays) are on the deck detail and the meanings',
    },
    'GET /api/decks/:ref': {
      expect: 'no-canary',
      attack: (c) => ({ params: { ref: c.fv.deck_id } }),
    },
    'GET /api/decks/:ref/meanings/:card_key': {
      expect: 'no-canary',
      attack: (c) => ({ params: { ref: c.fv.deck_id, card_key: c.fv.card_key } }),
    },
    'GET /api/decks/:ref/cards/:card_key/image': {
      expect: 'no-canary',
      attack: (c) => ({ params: { ref: c.fv.deck_id, card_key: c.fv.card_key } }),
      control: 'none',
      note: 'shared: the file of a built-in deck; the response is a picture and carries nothing of the owner',
    },
    'GET /api/decks/:ref/back-image': {
      expect: 'no-canary',
      attack: (c) => ({ params: { ref: c.fv.deck_id } }),
      control: 'none',
      note: 'shared: the file of a built-in deck; the response is a picture and carries nothing of the owner',
    },
    'GET /api/methods': {
      expect: 'no-canary',
      control: 'ok',
      note: 'the method list holds pack names; the personal hexagram names are on the data route',
    },
    'GET /api/methods/:ref/data': {
      expect: 'no-canary',
      attack: () => ({ params: { ref: 'iching' } }),
      control: 'ok',
      note: 'the annotation seeded for the owner is on a card, not on a hexagram, so the answer holds no canary; the check proves the personal names merged are the sender own',
    },
    'GET /api/spreads': {
      expect: 'no-canary',
      control: 'ok',
      note: 'the personal names merged into spreads belong to a position annotation; none is seeded',
    },
    'GET /api/spreads/:ref': {
      expect: 'no-canary',
      attack: () => ({ params: { ref: 'three-card' } }),
      control: 'ok',
      note: 'the personal names merged into spreads belong to a position annotation; none is seeded',
    },
    'GET /api/packs': {
      expect: 'no-canary',
      control: 'ok',
      note: 'the installed packs of the instance (global); no personal layer is merged into them',
    },
    'GET /api/guides': {
      expect: 'no-canary',
      control: 'ok',
      note: 'global guide packs and the sender own active choice; no free text of a person',
    },
    'GET /api/guides/scopes/:scope': {
      expect: 'no-canary',
      attack: () => ({ params: { scope: 'tarot' } }),
      control: 'ok',
      note: 'global guide text in the sender language chain; no free text of a person',
    },
    'GET /api/guides/:id/:version/terms/:locale': {
      expect: 'no-canary',
      attack: () => ({ params: { id: 'tarot-glossary', version: '1.2.0', locale: 'en' } }),
      control: 'none',
      note: 'shared: the installed file of a built-in guide, as written',
    },
    'GET /api/guides/:id/:version/background/:locale': {
      expect: 'no-canary',
      attack: () => ({ params: { id: 'tarot-glossary', version: '1.2.0', locale: 'en' } }),
      control: 'none',
      note: 'shared: the installed file of a built-in guide, as written',
    },
    'POST /api/packs/import': ADMIN('importing a pack'),

    // ---- prompts: the personal pack of the caller joins the catalog
    'GET /api/prompts': { expect: 'no-canary' },
    'GET /api/prompts/personal': { expect: 'no-canary' },
    'POST /api/prompts/personal/blocks': {
      expect: 'no-canary',
      status: 201,
      attack: () => ({ json: BLOCK }),
      control: 'ok',
      digest: 'foreign-only',
      note: 'a create route into the sender own document (one row per user, replaced as a whole), so the row changes legitimately; the body carries no id of another account',
    },
    'PUT /api/prompts/personal/blocks/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.block }, json: BLOCK }),
    },
    // The template's `blocks` are plain strings that the bundle resolves later, against the sender own packs: a foreign block id
    // is stored as a dangling name, never resolved to the other account's block. The attack carries one and checks nothing leaks.
    'POST /api/prompts/personal/templates': {
      expect: 'no-canary',
      status: 201,
      attack: (c) => ({ json: template([c.f.block]) }),
      digest: 'foreign-only',
      note: 'a create route into the sender own document, so the row changes legitimately; the foreign block id in the body is echoed (it was sent) and must not bring the block text back',
    },
    'PUT /api/prompts/personal/templates/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.template }, json: template([c.o.block]) }),
    },
    'DELETE /api/prompts/personal/:kind/:id': {
      expect: 'same-404-as-unknown',
      attack: (c): Attack[] => [
        { params: { kind: 'blocks', id: c.f.block } },
        { params: { kind: 'templates', id: c.f.template } },
      ],
    },
    'POST /api/prompts/personal/:kind/:id/restore': {
      expect: 'same-404-as-unknown',
      attack: (c): Attack[] => [
        { params: { kind: 'blocks', id: c.f.block } },
        { params: { kind: 'templates', id: c.f.template } },
      ],
    },

    // ---- overlays and annotations (personal layers on global packs)
    'GET /api/overlays/personal/:deck_id': {
      expect: 'no-canary',
      attack: (c) => ({ params: { deck_id: c.fv.deck_id } }),
    },
    'PUT /api/overlays/personal/:deck_id': {
      expect: 'no-canary',
      attack: (c) => ({ params: { deck_id: c.fv.deck_id }, json: ownOverlay(c) }),
      note: 'the sender re-saves its own overlay of the very deck the other account has one on: the strict digest shows that no row of the other account was touched and the sender own row is byte-identical',
    },
    'GET /api/annotations': {
      expect: 'no-canary',
      attack: (c): Attack[] => [
        {},
        { query: { pack_id: c.fv.deck_id } },
        { query: { kind: 'card', ref: c.fv.card_key } },
        { query: { review: 'needs_review' } },
      ],
    },
    'PUT /api/annotations': {
      expect: 'no-canary',
      attack: (c) => ({ json: ownAnnotation(c) }),
      digest: 'new-rows-ok',
      note: 'every save writes an audit row (rows may be added, none may change or go). The sender re-saves its own annotation of the card the other account annotated (same deck, card, locale): an upsert keyed by (user, target); the strict digest shows the other account row is untouched',
    },
    'DELETE /api/annotations/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.annotation } }),
    },
    'POST /api/annotations/:id/restore': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.annotation_trashed } }),
    },

    // ---- sessions: where an account is logged in
    'GET /api/sessions': { expect: 'no-canary' },
    'DELETE /api/sessions/:id': {
      expect: 'same-404-as-unknown',
      attack: (c) => ({ params: { id: c.f.session } }),
    },
    'POST /api/sessions/revoke-others': {
      expect: 'no-canary',
      control: 'ok',
      digest: 'foreign-only',
      note: 'the sender revokes ITS OWN other sessions (its second session row goes: legitimate, the digest ignores rows with its user_id); the request carries no id, so there is no foreign id to name',
    },

    // ---- instance routes
    'GET /api/backups': ADMIN('the backup status'),
    'POST /api/backups/run': ADMIN('writing a backup'),
    'POST /api/mirror/export': ADMIN('the plain-file mirror writer'),
    'GET /api/instance-settings': ADMIN('the instance settings'),
    'GET /api/settings/storage': ADMIN('the storage block'),
    'PUT /api/instance-settings': {
      ...ADMIN('changing the instance settings'),
      attack: () => ({ json: { backup_keep: 3 } }),
    },
  },
  holes: {},
};
