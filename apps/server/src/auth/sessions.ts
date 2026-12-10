// Where you are logged in: list, revoke one, revoke all others (docs/IMPLEMENTATION.md §6). The list
// never shows a token hash. A session's public id is an HMAC of its stored hash under the server
// secret: stable between requests, useless as a credential and unrelated to the cookie. The network
// is kept coarse (IPv4 /24, IPv6 /48) and is recorded once, when the session starts.
import { AppError, type SessionView, toOffsetTimestamp } from '@seshatlas/core';
import { and, desc, eq, lte, or } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { sessions } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import { uid } from '../http/util.js';
import { audit } from '../jobs/audit.js';
import { reqTz } from '../time.js';
import { hmac } from './crypto.js';
import { summarizeUserAgent } from './device.js';
import { revokeOtherSessions, SESSION_IDLE_MS } from './session.js';

export const publicSessionId = (app: AppContext, tokenHash: string): string =>
  Buffer.from(hmac(app.secret, `session-id:${tokenHash}`), 'base64url')
    .toString('hex')
    .slice(0, 32);

export const sessionHandlers = {
  'GET /api/sessions': async (_i, req) => {
    const { app } = req;
    const now = app.clock();
    // Expired rows linger until someone presents their cookie; do not list them (and sweep them here).
    // scope: global expiry prune: removes every user's expired sessions, by design
    await app.db.exec(
      app.db
        .delete(sessions)
        .where(
          or(lte(sessions.expires_ms, now), lte(sessions.last_seen_ms, now - SESSION_IDLE_MS)),
        ),
    );
    const tz = await reqTz(req);
    const items: SessionView[] = (
      await app.db.rows(
        app.db
          .select()
          .from(sessions)
          .where(eq(sessions.user_id, uid(req)))
          .orderBy(desc(sessions.last_seen_ms)),
      )
    ).map((r) => ({
      id: publicSessionId(app, r.token_hash),
      created_at: toOffsetTimestamp(r.created_ms, tz),
      last_seen_at: toOffsetTimestamp(r.last_seen_ms, tz),
      expires_at: toOffsetTimestamp(r.expires_ms, tz),
      ...summarizeUserAgent(r.user_agent),
      network: r.ip_coarse,
      current: r.token_hash === req.session?.tokenHash,
    }));
    return { items };
  },

  'DELETE /api/sessions/:id': async ({ params }, req) => {
    const { app } = req;
    const mine = await app.db.rows(
      app.db
        .select()
        .from(sessions)
        .where(eq(sessions.user_id, uid(req))),
    );
    const target = mine.find((r) => publicSessionId(app, r.token_hash) === params.id);
    if (!target) throw new AppError('NOT_FOUND', { detail: 'Session not found' });
    if (target.token_hash === req.session?.tokenHash) throw new AppError('SESSION_CURRENT');
    // The revocation and its audit row are one transaction (ADR-0155): `audit` writes through `app.db`, which joins it here.
    await app.db.tx(async (tx) => {
      await tx.exec(
        tx
          .delete(sessions)
          .where(and(eq(sessions.token_hash, target.token_hash), eq(sessions.user_id, uid(req)))),
      );
      await audit(app, {
        userId: uid(req),
        actor: 'user',
        action: 'session.revoked',
        target_type: 'session',
        details: { count: 1 },
      });
    });
    return { id: params.id };
  },

  'POST /api/sessions/revoke-others': async (_i, req) => {
    const revoked = await req.app.db.tx(async (tx) => {
      const n = await revokeOtherSessions(req, tx);
      await audit(req.app, {
        userId: uid(req),
        actor: 'user',
        action: 'session.revoked',
        target_type: 'session',
        details: { count: n },
      });
      return n;
    });
    return { revoked };
  },
} satisfies Partial<Handlers>;
