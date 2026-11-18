// Session, setup, login, logout and passphrase change (docs/IMPLEMENTATION.md §6).
import { AppError, newId, type SessionInfo } from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { auditEvents, settings, users } from '../db/schema.js';
import { rateLimited } from '../http/dispatch.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { pendingCount } from '../mcp/queue.js';
import { permissionRequestCount } from '../oauth/permissions.js';
import { defaultSettings, settingsDoc } from '../settings/store.js';
import { serverNow } from '../time.js';
import { hashPassphrase, verifyPassphrase } from './passphrase.js';
import {
  csrfToken,
  currentUser,
  endSession,
  revokeOtherSessions,
  startSession,
} from './session.js';
import { checkSetupCode, setupCodeRequired } from './setup.js';

function sessionInfo(req: Req): SessionInfo {
  const user = currentUser(req.app);
  if (!user?.passphrase_hash)
    return {
      state: 'needs_setup',
      csrf_token: csrfToken(req),
      setup_code_required: setupCodeRequired(req),
    };
  if (!req.session) return { state: 'logged_out', csrf_token: csrfToken(req) };
  const s = settingsDoc(req.app, req.session.userId);
  return {
    state: 'logged_in',
    csrf_token: csrfToken(req),
    user: { name: s.name, ui_locale: s.ui_locale },
    pending_count: pendingCount(req.app, req.session.userId),
    permission_request_count: permissionRequestCount(req.app, req.session.userId),
  };
}

/** Creates the user (or gives an imported one its passphrase) with first-run settings. */
export async function createUser(
  app: AppContext,
  given: {
    name: string;
    passphrase: string;
    tz: string;
    ui_locale?: 'en' | 'zh-CN' | 'zh-TW';
    locale_chain?: string[] | undefined;
  },
): Promise<string> {
  const hash = await hashPassphrase(given.passphrase, app.argon);
  const defaultDeck = app.packs.resolve('deck', 'rws-1909') ? 'rws-1909' : null;
  return app.db.transaction((tx) => {
    // scope: single-user assumption, MU.1: setup claims the sole users row
    const existing = tx.select().from(users).limit(1).get();
    if (existing?.passphrase_hash) throw new AppError('SETUP_ALREADY_DONE');
    const now = serverNow(app, given.tz);
    const id = existing?.id ?? newId();
    if (existing)
      tx.update(users)
        .set({ passphrase_hash: hash, updated_at: now })
        .where(eq(users.id, id))
        .run();
    else
      tx.insert(users)
        .values({ id, passphrase_hash: hash, created_at: now, updated_at: now })
        .run();
    const doc = defaultSettings(app.config, given, defaultDeck);
    const prior = tx.select().from(settings).where(eq(settings.user_id, id)).get();
    if (prior)
      tx.update(settings)
        .set({
          data: {
            ...prior.data,
            name: doc.name,
            tz: doc.tz,
            ui_locale: doc.ui_locale,
            locale_chain: doc.locale_chain,
          },
          updated_at: now,
        })
        .where(eq(settings.user_id, id))
        .run();
    else
      tx.insert(settings)
        .values({ user_id: id, data: doc, ics_feed_id: null, updated_at: now })
        .run();
    return id;
  });
}

export const authHandlers = {
  'GET /api/session': (_i, req) => sessionInfo(req),

  'POST /api/setup': async ({ body }, req) => {
    if (currentUser(req.app)?.passphrase_hash) throw new AppError('SETUP_ALREADY_DONE');
    checkSetupCode(req, body.setup_code);
    const userId = await createUser(req.app, body);
    req.app.setupCode = null; // one use
    endSession(req);
    startSession(req, userId);
    req.app.log.info('setup complete');
    return sessionInfo(req);
  },

  'POST /api/login': async ({ body }, req) => {
    const { app } = req;
    const wait = app.throttle.attempt(req.ip, app.clock());
    if (wait > 0) throw rateLimited(wait);
    const user = currentUser(app);
    if (!user?.passphrase_hash) throw new AppError('SETUP_REQUIRED');
    if (!(await verifyPassphrase(user.passphrase_hash, body.passphrase))) {
      app.log.warn('login failed');
      throw new AppError('AUTH_FAILED');
    }
    app.throttle.succeed(req.ip);
    endSession(req); // rotate: the old cookie dies with the old session
    startSession(req, user.id);
    return sessionInfo(req);
  },

  'POST /api/session/passphrase': async ({ body }, req) => {
    const { app } = req;
    const wait = app.throttle.attempt(req.ip, app.clock());
    if (wait > 0) throw rateLimited(wait);
    const user = currentUser(app);
    if (!user?.passphrase_hash || !(await verifyPassphrase(user.passphrase_hash, body.current)))
      throw new AppError('AUTH_FAILED');
    app.throttle.succeed(req.ip);
    const hash = await hashPassphrase(body.passphrase, app.argon);
    const now = serverNow(app);
    app.db
      .update(users)
      .set({ passphrase_hash: hash, updated_at: now })
      .where(eq(users.id, user.id))
      .run();
    revokeOtherSessions(req);
    endSession(req);
    startSession(req, user.id);
    app.db
      .insert(auditEvents)
      .values({
        id: newId(),
        user_id: user.id,
        actor: 'user',
        action: 'session.passphrase_change',
        target_type: 'user',
        target_id: user.id,
        details: {},
        created_at: now,
      })
      .run();
    return sessionInfo(req);
  },

  'POST /api/logout': (_i, req) => {
    endSession(req);
    // Photos may sit in the browser's HTTP cache (S7); where supported, drop them with the session.
    req.c.header('clear-site-data', '"cache"');
    return sessionInfo(req);
  },
} satisfies Partial<Handlers>;
