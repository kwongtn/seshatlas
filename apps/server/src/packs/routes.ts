// Pack catalog, assets, import and the personal overlay.

import { createHash } from 'node:crypto';
import {
  AppError,
  activeMethodPack,
  defaultMethodPack,
  PackReadError,
  PackRef,
  type PersonalOverlay,
  readPackZip,
  validatePack,
} from '@seshatlas/core';
import { personalNames, withPersonalMethodNames } from '../annotations/names.js';
import { assertDiskRoom } from '../attachments/files.js';
import { packOverlays } from '../db/schema.js';
import { etagMatches } from '../fs.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { activeMethodPacks, mergedDataOf, methodChoices } from '../readings/method-context.js';
import { localeChain } from '../settings/store.js';
import { reqNow } from '../time.js';
import { chartDataView } from './chart-choices.js';
import { deckImage } from './images.js';
import { installPackFiles, issueToDetail } from './install.js';
import { meaningFor, personalManifest, personalOverlayRow } from './meaning.js';
import { personalPack } from './personal-prompts.js';
import { refOf } from './registry.js';
import {
  deckDetail,
  deckSummary,
  installedPack,
  methodSummary,
  promptCatalog,
  spreadDetail,
  spreadSummary,
} from './views.js';

const chain = async (req: Req) => await localeChain(req.app, uid(req));
const names = async (req: Req) => await personalNames(req.app, uid(req));

function deck(req: Req, ref: string) {
  const row = req.app.packs.resolve('deck', ref);
  if (!row) throw notFound('Deck');
  return row;
}

export const packHandlers = {
  'GET /api/decks': async (_i, req) => {
    const lc = await chain(req);
    const own = await names(req);
    return req.app.packs.ofKind('deck').map((r) => deckSummary(r, req.app.packs, lc, own));
  },

  'GET /api/decks/:ref': async ({ params }, req) =>
    deckDetail(deck(req, params.ref), req.app.packs, await chain(req), await names(req)),

  'GET /api/decks/:ref/meanings/:card_key': async ({ params, query }, req) => {
    const d = deck(req, params.ref);
    if (!d.loaded.manifest.cards.some((c) => c.key === params.card_key)) throw notFound('Card');
    return await meaningFor(req.app, uid(req), d, {
      cardKey: params.card_key,
      orientationKey: query.orientation,
      localeChain: query.locales ?? (await chain(req)),
      spread:
        query.spread && query.position
          ? { id: query.spread, position_key: query.position }
          : undefined,
    });
  },

  'GET /api/decks/:ref/cards/:card_key/image': ({ params, query }, req) => {
    const d = deck(req, params.ref);
    if (!d.loaded.manifest.cards.some((c) => c.key === params.card_key)) throw notFound('Card');
    return deckImage(
      req.app,
      d,
      params.card_key,
      query.size,
      PackRef.safeParse(params.ref).success,
    );
  },

  'GET /api/decks/:ref/back-image': ({ params, query }, req) =>
    deckImage(
      req.app,
      deck(req, params.ref),
      undefined,
      query.size,
      PackRef.safeParse(params.ref).success,
    ),

  // Newest version of each method pack, with the person's active pack per adapter marked (ADR-0045).
  'GET /api/methods': async (_i, req) => {
    const choices = methodChoices(req.app);
    const active = await activeMethodPacks(req.app, uid(req));
    const own = await names(req);
    const lc = await chain(req);
    return {
      items: req.app.packs
        .ofKind('method')
        .filter((r) => r.enabled && req.app.packs.isLatest(r))
        .map((r) => {
          const adapter = r.loaded.manifest.adapter;
          return methodSummary(
            r,
            lc,
            {
              active: activeMethodPack(choices, adapter, active)?.row.pack_id === r.pack_id,
              default: defaultMethodPack(choices, adapter)?.row.pack_id === r.pack_id,
            },
            own,
          );
        }),
    };
  },

  // The tables change only with a pack install, so: strong ETag from the pack checksum, a short private cache. The
  // checksum covers method.yaml (id and version), so two packs never share a tag even with the same tables.
  'GET /api/methods/:ref/data': async ({ params }, req) => {
    const row = req.app.packs.resolve('method', params.ref);
    if (!row) throw notFound('Method');
    // The person's own hexagram names are part of the answer, so they are part of the validator.
    const own = await names(req);
    const sig = own.signature(row.pack_id);
    const etag = `"${refOf(row)}:${row.checksum}${sig ? `:${createHash('sha1').update(sig).digest('hex').slice(0, 12)}` : ''}"`;
    const headers = { etag, 'cache-control': 'private, max-age=300' };
    if (etagMatches(req.c.req.header('if-none-match'), etag))
      return new Response(null, { status: 304, headers });
    return Response.json(
      {
        ...methodSummary(row, await chain(req), {}, own),
        // A chart-data pack answers with what a picker needs (schools, presets, aspects, bodies), not its tables.
        data:
          chartDataView(row.loaded.manifest.adapter, row.loaded, await chain(req)) ??
          withPersonalMethodNames(mergedDataOf(row), row.pack_id, own, await chain(req)),
      },
      { headers },
    );
  },

  'GET /api/spreads': async (_i, req) => {
    const lc = await chain(req);
    const own = await names(req);
    return req.app.packs.ofKind('spread').map((r) => spreadSummary(r, req.app.packs, lc, own));
  },

  'GET /api/spreads/:ref': async ({ params, query }, req) => {
    const row = req.app.packs.resolve('spread', params.ref);
    if (!row) throw notFound('Spread');
    try {
      return spreadDetail(row, req.app.packs, await chain(req), query.cards, await names(req));
    } catch (e) {
      if (e instanceof RangeError)
        throw new AppError('VALIDATION_FAILED', {
          errors: [{ code: 'RANGE_INVALID', detail: e.message, pointer: '/query/cards' }],
        });
      throw e;
    }
  },

  'GET /api/packs': async (_i, req) => {
    const lc = await chain(req);
    return req.app.packs.all().map((r) => installedPack(r, lc));
  },

  'POST /api/packs/import': async ({ body }, req) => {
    await assertDiskRoom(req.app);
    let files: Map<string, Uint8Array>;
    try {
      files = readPackZip(new Uint8Array(await body.file.arrayBuffer()));
    } catch (e) {
      if (e instanceof PackReadError)
        throw new AppError('PACK_INVALID', { errors: e.issues.map(issueToDetail) });
      throw e;
    }
    const result = await installPackFiles(req.app, files, {
      source: 'import',
      onConflict: body.on_conflict,
      ack: body.ack === 'true',
    });
    const lc = await chain(req);
    return {
      installed: result.installed.map((r) => installedPack(r, lc)),
      warnings: result.warnings,
    };
  },

  'GET /api/prompts': async (_i, req) => {
    const mine = await personalPack(req.app, uid(req));
    return promptCatalog(
      [...req.app.packs.ofKind('prompts'), ...(mine ? [mine] : [])],
      await chain(req),
    );
  },

  'GET /api/overlays/personal/:deck_id': async ({ params }, req) => {
    deck(req, params.deck_id);
    const row = await personalOverlayRow(req.app, uid(req), params.deck_id);
    const out: PersonalOverlay = row
      ? { deck_id: params.deck_id, ...row.doc, updated_at: row.updated_at }
      : {
          deck_id: params.deck_id,
          locale: (await chain(req))[0] ?? 'en',
          cards: {},
          position_meanings: {},
          updated_at: null,
        };
    return out;
  },

  'PUT /api/overlays/personal/:deck_id': async ({ params, body }, req) => {
    const { app } = req;
    deck(req, params.deck_id);
    const manifest = personalManifest(params.deck_id, body);
    const { errors } = validatePack(new Map([['overlay.yaml', JSON.stringify(manifest)]]), {
      installed: app.packs.manifests(),
    });
    if (errors.length)
      throw new AppError('REFERENCE_INVALID', {
        errors: errors.map((i) => ({ ...issueToDetail(i), pointer: `/body${i.pointer ?? ''}` })),
      });
    const userId = uid(req);
    const updated_at = await reqNow(req);
    // One statement (not a DELETE then an INSERT): two saves that start together must not both insert the key.
    await app.db.exec(
      app.db
        .insert(packOverlays)
        .values({ user_id: userId, deck_id: params.deck_id, doc: body, updated_at })
        .onConflictDoUpdate({
          target: [packOverlays.user_id, packOverlays.deck_id],
          set: { doc: body, updated_at },
        }),
    );
    return { deck_id: params.deck_id, ...body, updated_at };
  },
} satisfies Partial<Handlers>;
