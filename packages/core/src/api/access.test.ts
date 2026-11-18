import { describe, expect, it } from 'vitest';
import { routes } from './routes.js';
import { accessOf } from './spec.js';

// MU.0a: every route's `access` (MU contract 3.1). A new route defaults to `own`, so its line is added here in the
// same change and a reviewer sees the default; `admin` and `shared` are declared in the route spec on purpose.
const EXPECTED = [
  'own    DELETE /api/annotations/:id',
  'own    DELETE /api/attachments/:id',
  'own    DELETE /api/connected-apps/:id',
  'own    DELETE /api/entities/:id',
  'own    DELETE /api/followups/:id',
  'own    DELETE /api/interpretations/:id',
  'own    DELETE /api/prompts/personal/:kind/:id',
  'own    DELETE /api/readings/:id',
  'own    DELETE /api/rectify/cases/:id',
  'own    DELETE /api/rectify/cases/:id/derive/:job',
  'own    DELETE /api/reports/:id',
  'own    DELETE /api/sessions/:id',
  'own    DELETE /api/settings/ics-feed',
  'own    DELETE /api/stories/:id',
  'public GET /api/about',
  'own    GET /api/annotations',
  'own    GET /api/attachments/:id',
  'own    GET /api/attachments/:id/thumb',
  'own    GET /api/audit-events',
  'admin  GET /api/backups',
  'shared GET /api/birth/lunar-to-solar',
  'own    GET /api/calendar',
  'own    GET /api/cards/:card',
  'own    GET /api/chart-styles/preview',
  'own    GET /api/clients/retention',
  'own    GET /api/connected-apps',
  'own    GET /api/connected-apps/:id',
  'own    GET /api/consent-texts',
  'own    GET /api/context',
  'own    GET /api/decks',
  'own    GET /api/decks/:ref',
  'shared GET /api/decks/:ref/back-image',
  'shared GET /api/decks/:ref/cards/:card_key/image',
  'own    GET /api/decks/:ref/meanings/:card_key',
  'own    GET /api/entities',
  'own    GET /api/entities/:id',
  'own    GET /api/entities/:id/audit',
  'own    GET /api/entities/:id/charts',
  'own    GET /api/entities/:id/export',
  'own    GET /api/entities/:id/subject-export',
  'own    GET /api/entity-names',
  'own    GET /api/entity-suggestions',
  'shared GET /api/ephemeris',
  'feed   GET /api/feeds/checkins.ics',
  'own    GET /api/guides',
  'shared GET /api/guides/:id/:version/background/:locale',
  'shared GET /api/guides/:id/:version/terms/:locale',
  'own    GET /api/guides/scopes/:scope',
  'admin  GET /api/instance-settings',
  'own    GET /api/mcp/status',
  'own    GET /api/methods',
  'own    GET /api/methods/:ref/data',
  'own    GET /api/oauth/requests/:id',
  'own    GET /api/open-loops',
  'own    GET /api/overlays/personal/:deck_id',
  'own    GET /api/packs',
  'own    GET /api/pending',
  'own    GET /api/pending/count',
  'own    GET /api/permission-requests',
  'own    GET /api/permission-requests/count',
  'own    GET /api/permissions/overview',
  'own    GET /api/prompts',
  'own    GET /api/prompts/personal',
  'own    GET /api/readings',
  'own    GET /api/readings/:id',
  'own    GET /api/readings/:id/context',
  'own    GET /api/readings/:id/exports',
  'own    GET /api/readings/:id/interpretations',
  'own    GET /api/readings/:id/reports',
  'own    GET /api/readings/:id/revisions',
  'own    GET /api/rectify/capabilities',
  'own    GET /api/rectify/cases',
  'own    GET /api/rectify/cases/:id',
  'own    GET /api/rectify/cases/:id/derive/:job',
  'own    GET /api/rectify/cases/:id/estimate',
  'own    GET /api/rectify/cases/:id/revisions',
  'own    GET /api/rectify/cases/:id/revisions/:revision',
  'own    GET /api/rectify/pack',
  'shared GET /api/rectify/tz-segments',
  'own    GET /api/reports/:id',
  'own    GET /api/search',
  'public GET /api/session',
  'own    GET /api/sessions',
  'own    GET /api/settings',
  'own    GET /api/settings/charts',
  'own    GET /api/spreads',
  'own    GET /api/spreads/:ref',
  'own    GET /api/stats',
  'own    GET /api/tags',
  'own    PATCH /api/connected-apps/:id',
  'own    PATCH /api/entities/:id',
  'own    PATCH /api/followups/:id',
  'own    PATCH /api/interpretations/:id',
  'own    PATCH /api/predictions/:id',
  'own    PATCH /api/readings/:id',
  'own    PATCH /api/rectify/cases/:id',
  'own    PATCH /api/settings/charts',
  'own    PATCH /api/stories/:id',
  'own    POST /api/annotations/:id/restore',
  'own    POST /api/attachments/:id/restore',
  'admin  POST /api/backups/run',
  'own    POST /api/connected-apps/:id/revoke',
  'own    POST /api/connected-apps/local-tokens',
  'own    POST /api/consent-texts',
  'own    POST /api/entities',
  'own    POST /api/entities/:id/charts/copy',
  'own    POST /api/entities/:id/charts/export',
  'own    POST /api/entities/:id/charts/recompute',
  'own    POST /api/entities/:id/consent',
  'own    POST /api/entities/:id/purge',
  'own    POST /api/entities/:id/purge-preview',
  'own    POST /api/entities/:id/restore',
  'own    POST /api/entities/:id/stories',
  'own    POST /api/followups/:id/restore',
  'own    POST /api/interpretations/:id/accept',
  'own    POST /api/interpretations/:id/predictions',
  'own    POST /api/interpretations/:id/reject',
  'own    POST /api/interpretations/:id/restore',
  'own    POST /api/learn/flow',
  'own    POST /api/learn/sky-window',
  'public POST /api/login',
  'own    POST /api/logout',
  'admin  POST /api/mirror/export',
  'own    POST /api/oauth/requests/:id/decision',
  'admin  POST /api/packs/import',
  'own    POST /api/permission-requests/:id/deny',
  'own    POST /api/permission-requests/:id/grant',
  'own    POST /api/prompts/personal/:kind/:id/restore',
  'own    POST /api/prompts/personal/blocks',
  'own    POST /api/prompts/personal/templates',
  'own    POST /api/readings',
  'own    POST /api/readings/:id/attachments',
  'own    POST /api/readings/:id/bundle-preview',
  'own    POST /api/readings/:id/context/recompute',
  'own    POST /api/readings/:id/exports',
  'own    POST /api/readings/:id/followups',
  'own    POST /api/readings/:id/interpretations',
  'own    POST /api/readings/:id/purge',
  'own    POST /api/readings/:id/reports',
  'own    POST /api/readings/:id/restore',
  'own    POST /api/rectify/cases',
  'own    POST /api/rectify/cases/:id/adopt',
  'own    POST /api/rectify/cases/:id/adopt/undo',
  'own    POST /api/rectify/cases/:id/answers/:key/undo',
  'own    POST /api/rectify/cases/:id/derive',
  'own    POST /api/rectify/cases/:id/purge',
  'own    POST /api/rectify/cases/:id/restore',
  'own    POST /api/rectify/cases/:id/revisions',
  'own    POST /api/rectify/cases/:id/revisions/:revision/restore',
  'own    POST /api/session/passphrase',
  'own    POST /api/sessions/revoke-others',
  'own    POST /api/settings/ics-feed',
  'public POST /api/setup',
  'own    POST /api/stories/:id/restore',
  'own    PUT /api/annotations',
  'own    PUT /api/entities/:id/links',
  'admin  PUT /api/instance-settings',
  'admin  PUT /api/mcp/enabled',
  'own    PUT /api/overlays/personal/:deck_id',
  'own    PUT /api/prompts/personal/blocks/:id',
  'own    PUT /api/prompts/personal/templates/:id',
  'own    PUT /api/rectify/cases/:id/summary',
  'own    PUT /api/settings',
];

describe('accessOf', () => {
  it('exempts public and feed_token routes whatever they declare', () => {
    expect(accessOf({ auth: 'public' })).toBe('public');
    expect(accessOf({ auth: 'public', access: 'admin' })).toBe('public');
    expect(accessOf({ auth: 'feed_token' })).toBe('feed');
    expect(accessOf({ auth: 'feed_token', access: 'shared' })).toBe('feed');
  });

  it('defaults a session route to own and honours a declared exception', () => {
    expect(accessOf({ auth: 'session' })).toBe('own');
    expect(accessOf({ auth: 'session', access: 'own' })).toBe('own');
    expect(accessOf({ auth: 'session', access: 'admin' })).toBe('admin');
    expect(accessOf({ auth: 'session', access: 'shared' })).toBe('shared');
  });
});

describe('route access', () => {
  it('lists every route with its access, so a new route and its default show in review', () => {
    const actual = Object.entries(routes)
      .map(([key, spec]) => `${accessOf(spec).padEnd(6)} ${key}`)
      .sort((a, b) => (a.slice(7) < b.slice(7) ? -1 : 1));
    expect(actual).toEqual(EXPECTED);
  });

  it('declares access only where it matters: no session route says own, no exempt route declares one', () => {
    for (const [key, spec] of Object.entries(routes) as [
      string,
      { auth: string; access?: string },
    ][]) {
      expect(spec.access, key).not.toBe('own');
      if (spec.auth !== 'session') expect(spec.access, key).toBeUndefined();
    }
  });
});
