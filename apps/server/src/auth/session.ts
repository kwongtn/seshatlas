// Sessions (docs/IMPLEMENTATION.md §6, ADR-0007): a 256-bit random cookie token, only its SHA-256
// stored; idle and absolute expiry; rotated on login, revoked on logout. CSRF tokens are HMACs of the
// session (or of a pre-session cookie before login), so they need no storage and die with the session.
import { and, eq, ne } from 'drizzle-orm';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { sessions, users } from '../db/schema.js';
import type { Req, SessionRef } from '../http/request.js';
import { hmac, randomToken, safeEqual, sha256Hex } from './crypto.js';
import { coarsenIp } from './device.js';

export const SESSION_IDLE_MS = 14 * 24 * 3_600_000;
export const SESSION_ABSOLUTE_MS = 30 * 24 * 3_600_000;
const TOUCH_EVERY_MS = 60_000;
const PRE_SESSION_MAX_AGE_S = 24 * 3600;

export function cookieNames(secure: boolean) {
  return secure
    ? { session: '__Host-seshatlas', pre: '__Host-seshatlas-pre' }
    : { session: 'seshatlas', pre: 'seshatlas-pre' };
}

function cookieOptions(secure: boolean, maxAge?: number) {
  return {
    httpOnly: true,
    sameSite: 'Lax' as const,
    path: '/',
    secure,
    ...(maxAge === undefined ? {} : { maxAge }),
  };
}

/**
 * The valid session behind the request cookie, refreshing its idle timer; null otherwise. The account's status and role come
 * from the database on every request (one indexed join, MU.1): a disabled or missing account has no session, whatever the
 * cookie says, and a role change takes effect on the next request.
 */
export async function readSession(
  app: AppContext,
  c: Context,
  secure: boolean,
): Promise<SessionRef | null> {
  const token = getCookie(c, cookieNames(secure).session);
  if (!token || token.length > 128) return null;
  const tokenHash = sha256Hex(token);
  // scope: session lookup by token hash before the user is known
  const row = await app.db.row(
    app.db
      .select({
        user_id: sessions.user_id,
        last_seen_ms: sessions.last_seen_ms,
        expires_ms: sessions.expires_ms,
        role: users.role,
        status: users.status,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.user_id))
      .where(eq(sessions.token_hash, tokenHash)),
  );
  if (row?.status !== 'active') return null;
  const now = app.clock();
  if (now >= row.expires_ms || now - row.last_seen_ms >= SESSION_IDLE_MS) {
    // scope: drops the expired session found by its own token hash
    await app.db.exec(app.db.delete(sessions).where(eq(sessions.token_hash, tokenHash)));
    return null;
  }
  if (now - row.last_seen_ms >= TOUCH_EVERY_MS)
    // scope: touches the session found by its own token hash
    await app.db.exec(
      app.db.update(sessions).set({ last_seen_ms: now }).where(eq(sessions.token_hash, tokenHash)),
    );
  return { tokenHash, userId: row.user_id, role: row.role };
}

async function roleOf(db: Exec, userId: string): Promise<SessionRef['role']> {
  return (
    (await db.row(db.select({ role: users.role }).from(users).where(eq(users.id, userId))))?.role ??
    'member'
  );
}

/** New session for `userId`; sets the cookie and returns its reference. `db` is the caller's transaction, if any. */
export async function startSession(
  req: Req,
  userId: string,
  db: Exec = req.app.db,
): Promise<SessionRef> {
  const role = await roleOf(db, userId);
  const { app, c } = req;
  const token = randomToken();
  const tokenHash = sha256Hex(token);
  const now = app.clock();
  await db.exec(
    db.insert(sessions).values({
      token_hash: tokenHash,
      user_id: userId,
      created_ms: now,
      last_seen_ms: now,
      expires_ms: now + SESSION_ABSOLUTE_MS,
      user_agent: c.req.header('user-agent')?.slice(0, 200) ?? null,
      ip_coarse: coarsenIp(req.ip),
    }),
  );
  setCookie(
    c,
    cookieNames(req.secure).session,
    token,
    cookieOptions(req.secure, SESSION_ABSOLUTE_MS / 1000),
  );
  req.session = { tokenHash, userId, role };
  return req.session;
}

export async function endSession(req: Req, db: Exec = req.app.db): Promise<void> {
  if (req.session)
    // scope: ends the session of the request, by its own token hash
    await db.exec(db.delete(sessions).where(eq(sessions.token_hash, req.session.tokenHash)));
  deleteCookie(req.c, cookieNames(req.secure).session, cookieOptions(req.secure));
  req.session = null;
}

/** Revokes every other session of the user (after a passphrase change). */
export async function revokeOtherSessions(req: Req, db: Exec = req.app.db): Promise<number> {
  if (!req.session) return 0;
  return (
    await db.exec(
      db
        .delete(sessions)
        .where(
          and(
            eq(sessions.user_id, req.session.userId),
            ne(sessions.token_hash, req.session.tokenHash),
          ),
        ),
    )
  ).changes;
}

/** The pre-session cookie value, creating one when absent (CSRF for setup and login). */
function preSession(req: Req, create: boolean): string | undefined {
  const name = cookieNames(req.secure).pre;
  const existing = getCookie(req.c, name);
  if (existing && existing.length <= 128) return existing;
  if (!create) return undefined;
  const token = randomToken();
  setCookie(req.c, name, token, cookieOptions(req.secure, PRE_SESSION_MAX_AGE_S));
  return token;
}

/** The CSRF token to hand out: bound to the session, else to the pre-session cookie. */
export function csrfToken(req: Req): string {
  if (req.session) return hmac(req.app.secret, `csrf:s:${req.session.tokenHash}`);
  return hmac(req.app.secret, `csrf:p:${preSession(req, true)}`);
}

/** True when `presented` is the session's token, or (public routes) the pre-session's. */
export function csrfValid(req: Req, presented: string, allowPreSession: boolean): boolean {
  let ok = false;
  if (req.session)
    ok = safeEqual(presented, hmac(req.app.secret, `csrf:s:${req.session.tokenHash}`)) || ok;
  const pre = allowPreSession ? preSession(req, false) : undefined;
  if (pre) ok = safeEqual(presented, hmac(req.app.secret, `csrf:p:${pre}`)) || ok;
  return ok;
}
