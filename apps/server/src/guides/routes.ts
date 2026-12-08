// Guide pack routes (SPEC §6.10, ADR-0079): read only. Guide text is reference content, not the record: there is
// no route that writes it (a guide arrives through `POST /api/packs/import`), and no MCP tool that reads it.
import { createHash } from 'node:crypto';
import {
  effectiveLocaleChain,
  type GuideBackgroundView,
  type GuideScopeView,
  type GuideTermsView,
  mergeGuides,
  sortScopes,
} from '@seshatlas/core';
import { etagMatches } from '../fs.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { refOf } from '../packs/registry.js';
import { settingsDoc } from '../settings/store.js';
import { answering, chosenGuides, currentGuides } from './registry.js';
import { guideInput, guideSummary } from './views.js';

/** Guide text follows the interface language (SPEC §6.10), never the card language. */
const chainFor = /*@m11*/async (req: Req, locale?: string) =>
  effectiveLocaleChain({ ui_locale: locale ?? (await settingsDoc(req.app, uid(req))).ui_locale });

// The tag changes with the pack's checksum (a replaced pack changes it); `no-cache` makes the browser ask every time
// and the 304 keeps that cheap. A choice made in Settings must show at once, so there is no max-age.
const headers = (etag: string) => ({ etag, 'cache-control': 'private, no-cache' });

function guideRow(req: Req, id: string, version: string) {
  const row = req.app.packs.ofKind('guide').find((r) => refOf(r) === `${id}@${version}`);
  if (!row) throw notFound('Guide');
  return row;
}

export const guideHandlers = {
  'GET /api/guides': /*@m11*/async (_i, req) => {
    const chain = await chainFor(req);
    const chosen = await chosenGuides(req.app, uid(req));
    const all = currentGuides(req.app);
    const scopes = sortScopes(all.map((g) => g.scope));
    const items = scopes.flatMap((scope) => {
      const mine = all.filter((g) => g.scope === scope);
      return mine.map((g) => guideSummary(g, mine, chosen[scope], chain));
    });
    // Only choices that still point at an installed guide of that scope.
    const active = Object.fromEntries(
      Object.entries(chosen).filter(([scope, id]) =>
        all.some((g) => g.scope === scope && g.id === id),
      ),
    );
    return { items, active, scopes };
  },

  'GET /api/guides/scopes/:scope': /*@m11*/async ({ params, query }, req) => {
    const chain = await chainFor(req, query.locale);
    const list = await answering(req.app, uid(req), params.scope);
    const key = JSON.stringify([
      params.scope,
      chain,
      list.map((g) => [refOf(g.row), g.row.checksum]),
    ]);
    const etag = `"guides:${params.scope}:${createHash('sha1').update(key).digest('hex').slice(0, 16)}"`;
    if (etagMatches(req.c.req.header('if-none-match'), etag))
      return new Response(null, { status: 304, headers: headers(etag) });
    const view: GuideScopeView = {
      scope: params.scope,
      locale_chain: chain,
      guides: list.map((g, i) => ({
        ref: refOf(g.row),
        id: g.id,
        version: g.row.version,
        name: guideInput(g, chain).name,
        builtin: g.builtin,
        active: i === 0,
      })),
      ...mergeGuides(
        list.map((g) => guideInput(g, chain)),
        chain,
      ),
    };
    return Response.json(view, { headers: headers(etag) });
  },

  'GET /api/guides/:id/:version/terms/:locale': ({ params }, req) => {
    const row = guideRow(req, params.id, params.version);
    const found = row.loaded.terms.find((f) => f.locale === params.locale);
    if (!found) throw notFound('Guide terms');
    const etag = `"${refOf(row)}:${row.checksum}:terms:${found.locale}"`;
    if (etagMatches(req.c.req.header('if-none-match'), etag))
      return new Response(null, { status: 304, headers: headers(etag) });
    const view: GuideTermsView = {
      guide: row.pack_id,
      version: row.version,
      locale: found.locale,
      terms: found.terms,
    };
    return Response.json(view, { headers: headers(etag) });
  },

  'GET /api/guides/:id/:version/background/:locale': ({ params }, req) => {
    const row = guideRow(req, params.id, params.version);
    const found = row.loaded.background.find((f) => f.locale === params.locale);
    if (!found) throw notFound('Guide background');
    const etag = `"${refOf(row)}:${row.checksum}:background:${found.locale}"`;
    if (etagMatches(req.c.req.header('if-none-match'), etag))
      return new Response(null, { status: 304, headers: headers(etag) });
    const view: GuideBackgroundView = {
      guide: row.pack_id,
      version: row.version,
      locale: found.locale,
      entries: found.entries,
    };
    return Response.json(view, { headers: headers(etag) });
  },
} satisfies Partial<Handlers>;
