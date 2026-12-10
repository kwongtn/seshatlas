// Session, setup, login, logout and passphrase change (docs/IMPLEMENTATION.md §6; accounts and roles: ADR-0116).
import { AppError, foldUsername, newId, type SessionInfo } from '@seshatlas/core';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { auditEvents, sessions, settings, users } from '../db/schema.js';
import { rateLimited } from '../http/dispatch.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { pendingCount } from '../mcp/queue.js';
import { permissionRequestCount } from '../oauth/permissions.js';
import { resetNotice } from '../people/notice.js';
import { defaultSettings, settingsDoc } from '../settings/store.js';
import { reqNow, serverNow } from '../time.js';
import {
  checkUsername,
  ensureInstanceRow,
  freeUsername,
  hasPassphrase,
  loginAccounts,
  SETUP_LOCKED,
  slugUsername,
} from './accounts.js';
import { hashPassphrase, verifyDummy, verifyPassphrase } from './passphrase.js';
import { csrfToken, endSession, revokeOtherSessions, startSession } from './session.js';
import { checkSetupCode, setupCodeRequired } from './setup.js';

export async function sessionInfo(req: Req): Promise<SessionInfo> {
  const { app } = req;
  if (!(await hasPassphrase(app.db)))
    return {
      state: 'needs_setup',
      csrf_token: csrfToken(req),
      setup_code_required: setupCodeRequired(req),
    };
  if (!req.session)
    return {
      state: 'logged_out',
      csrf_token: csrfToken(req),
      username_required: (await loginAccounts(app)).length > 1,
    };
  const s = await settingsDoc(app, req.session.userId);
  const reset = await resetNotice(app.db, req.session.userId);
  const username = (
    await app.db.row(
      app.db
        .select({ username: users.username })
        .from(users)
        .where(eq(users.id, req.session.userId)),
    )
  )?.username;
  return {
    state: 'logged_in',
    csrf_token: csrfToken(req),
    user: {
      id: req.session.userId,
      name: s.name,
      ui_locale: s.ui_locale,
      ...(username ? { username } : {}),
      role: req.session.role,
    },
    pending_count: await pendingCount(app, req.session.userId),
    permission_request_count: await permissionRequestCount(app, req.session.userId),
    ...(reset ? { reset_notice: reset } : {}),
    // where the diary lives: the purge dialogs say what a delete leaves behind on PostgreSQL (M11.5)
    storage: app.db.kind === 'pg' ? 'postgres' : 'sqlite',
  };
}

/**
 * Creates the first account as an admin (or gives an imported account with no passphrase its passphrase and the admin role)
 * with first-run settings. Only while no account has a passphrase: after that, people come in by invitation (MU.2).
 */
export async function createUser(
  app: AppContext,
  given: {
    name: string;
    passphrase: string;
    tz: string;
    ui_locale?: 'en' | 'zh-CN' | 'zh-TW';
    locale_chain?: string[] | undefined;
    /** Only the development user names itself; everybody else gets the slug of their name. */
    username?: string;
  },
): Promise<string> {
  const hash = await hashPassphrase(given.passphrase, app.argon);
  const defaultDeck = app.packs.resolve('deck', 'rws-1909') ? 'rws-1909' : null;
  return await app.db.tx(async (tx) => {
    if (await hasPassphrase(tx)) throw new AppError('SETUP_ALREADY_DONE');
    // scope: setup claims the account a mirror import left without a passphrase
    const existing = await tx.row(
      tx
        .select()
        .from(users)
        .where(isNull(users.passphrase_hash))
        .orderBy(asc(users.created_at), asc(users.id)),
    );
    const now = await serverNow(app, given.tz);
    const id = existing?.id ?? newId();
    const username =
      existing?.username_key && !given.username
        ? existing.username_key
        : given.username
          ? await checkUsername(tx, given.username, existing?.id)
          : await freeUsername(tx, slugUsername(given.name));
    if (existing)
      await tx.exec(
        tx
          .update(users)
          .set({
            passphrase_hash: hash,
            role: 'admin',
            status: 'active',
            username,
            username_key: username,
            updated_at: now,
          })
          .where(eq(users.id, id)),
      );
    else
      await tx.exec(
        tx.insert(users).values({
          id,
          passphrase_hash: hash,
          role: 'admin',
          username,
          username_key: username,
          created_at: now,
          updated_at: now,
        }),
      );
    const doc = defaultSettings(app.config, given, defaultDeck);
    const prior = await tx.row(tx.select().from(settings).where(eq(settings.user_id, id)));
    if (prior)
      await tx.exec(
        tx
          .update(settings)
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
          .where(eq(settings.user_id, id)),
      );
    else
      await tx.exec(
        tx.insert(settings).values({ user_id: id, data: doc, ics_feed_id: null, updated_at: now }),
      );
    await ensureInstanceRow(tx, app, { tz: doc.tz, ui_locale: doc.ui_locale }, now);
    return id;
  }, SETUP_LOCKED);
}

export const authHandlers = {
  'GET /api/session': async (_i, req) => await sessionInfo(req),

  'POST /api/setup': async ({ body }, req) => {
    if (await hasPassphrase(req.app.db)) throw new AppError('SETUP_ALREADY_DONE');
    checkSetupCode(req, body.setup_code);
    const userId = await createUser(req.app, body);
    req.app.setupCode = null; // one use
    await endSession(req);
    await startSession(req, userId);
    req.app.log.info('setup complete');
    return await sessionInfo(req);
  },

  'POST /api/login': async ({ body }, req) => {
    const { app } = req;
    const accounts = await loginAccounts(app);
    if (!accounts.length && !(await hasPassphrase(app.db))) throw new AppError('SETUP_REQUIRED');
    // The username may be left out while exactly one account can log in; with two or more it is required.
    const given = body.username?.trim() ? foldUsername(body.username) : undefined;
    const user =
      given !== undefined
        ? accounts.find((a) => a.username_key === given)
        : accounts.length === 1
          ? accounts[0]
          : undefined;
    // An address and an account (or an unknown name) are throttled each; only unknown names feed the global counter (T4).
    const keys = [req.ip, user ? `acct:${user.id}` : `name:${given ?? ''}`];
    const wait = app.throttle.attempt(keys, app.clock(), !user);
    if (wait > 0) throw rateLimited(wait);
    // An unknown or disabled account gets a dummy verify so the time matches a wrong passphrase (T3).
    const ok = user?.passphrase_hash
      ? await verifyPassphrase(user.passphrase_hash, body.passphrase)
      : await verifyDummy(body.passphrase);
    // The verify used the hash read above. A change, reset or disable that landed during it revoked every session, so the new one
    // is opened only while that hash and the status are still stored; otherwise the answer is the one a wrong passphrase gets.
    const opened =
      !!user &&
      ok &&
      (await app.db.tx(async (tx) => {
        const stored = await tx.row(
          tx
            .select({ hash: users.passphrase_hash, status: users.status })
            .from(users)
            .where(eq(users.id, user.id)),
        );
        if (stored?.hash !== user.passphrase_hash || stored.status !== 'active') return false;
        await tx.exec(
          tx.update(users).set({ last_login_ms: app.clock() }).where(eq(users.id, user.id)),
        );
        await endSession(req, tx); // rotate: the old cookie dies with the old session
        await startSession(req, user.id, tx);
        return true;
      }));
    if (!opened) {
      app.log.warn('login failed');
      throw new AppError('AUTH_FAILED');
    }
    app.throttle.succeed(keys, false);
    return await sessionInfo(req);
  },

  'POST /api/session/passphrase': async ({ body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const keys = [req.ip, `acct:${userId}`];
    const wait = app.throttle.attempt(keys, app.clock(), false);
    if (wait > 0) throw rateLimited(wait);
    const user = await app.db.row(app.db.select().from(users).where(eq(users.id, userId)));
    if (!user?.passphrase_hash || !(await verifyPassphrase(user.passphrase_hash, body.current)))
      throw new AppError('AUTH_FAILED');
    app.throttle.succeed(keys, false);
    const hash = await hashPassphrase(body.passphrase, app.argon);
    const now = await reqNow(req);
    const verified = user.passphrase_hash;
    // Argon2 ran outside; what it decided holds only while nothing changed meanwhile, so the check and the writes are one transaction.
    await app.db.tx(async (tx) => {
      // A reset, a disable or another change since this request began ended its session: serial order refuses it at the door.
      if (
        !req.session ||
        // scope: the request's own session, by its own token hash
        !(await tx.row(
          tx
            .select({ t: sessions.token_hash })
            .from(sessions)
            .where(eq(sessions.token_hash, req.session.tokenHash)),
        ))
      )
        throw new AppError('UNAUTHENTICATED');
      const changed = await tx.exec(
        tx
          .update(users)
          .set({ passphrase_hash: hash, updated_at: now })
          .where(and(eq(users.id, user.id), eq(users.passphrase_hash, verified))),
      );
      if (changed.changes !== 1) throw new AppError('AUTH_FAILED'); // the passphrase verified is no longer the stored one
      await revokeOtherSessions(req, tx);
      await endSession(req, tx);
      await startSession(req, user.id, tx);
      await tx.exec(
        tx.insert(auditEvents).values({
          id: newId(),
          user_id: user.id,
          actor: 'user',
          action: 'session.passphrase_change',
          target_type: 'user',
          target_id: user.id,
          details: {},
          created_at: now,
        }),
      );
    });
    return await sessionInfo(req);
  },

  'POST /api/logout': async (_i, req) => {
    await endSession(req);
    // Photos may sit in the browser's HTTP cache (S7); where supported, drop them with the session.
    req.c.header('clear-site-data', '"cache"');
    return await sessionInfo(req);
  },
} satisfies Partial<Handlers>;
