// People routes (MU.2, docs/handoffs/mu-contracts.md sections 3.5, 3.6 and 4): invitations, reset links, the account list and the
// changes an administrator may make to an account. Every `access: 'admin'` route is refused to a member by the dispatcher. No
// route here reads another account's content, and none may: the cross-user matrix proves it.
import { AppError, foldUsername, INVITE_TTL_MS, newId, toOffsetTimestamp } from '@seshatlas/core';
import { desc, eq } from 'drizzle-orm';
import { ADMINS_LOCKED, assertNotLastAdmin } from '../auth/accounts.js';
import {
  acceptInvite,
  assertInviteSlot,
  assertRoom,
  issueLink,
  kindOf,
  linkOf,
  ROOM_LOCKED,
} from '../auth/invites.js';
import { acceptReset, issueReset } from '../auth/reset.js';
import { sessionInfo } from '../auth/routes.js';
import type { Exec } from '../db/exec.js';
import { invites, users } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { reqNow, reqTz } from '../time.js';
import { auditAdminAction, writeAudit } from './audit.js';
import { accountById, peopleList, personView } from './list.js';
import { dismissResetNotice } from './notice.js';
import { purgeAccount } from './purge.js';
import { revokeAccess } from './revoke.js';
import { assertStillAdmin, stepUp } from './step-up.js';

const notFound = () => new AppError('NOT_FOUND', { detail: 'Account not found' });

function inviteStatus(r: typeof invites.$inferSelect, nowMs: number) {
  if (r.used_at) return 'used' as const;
  if (r.revoked_at) return 'revoked' as const;
  return r.expires_ms <= nowMs ? ('expired' as const) : ('open' as const);
}

async function inviteView(req: Req, r: typeof invites.$inferSelect) {
  return {
    id: r.id,
    role: r.role,
    created_at: r.created_at,
    expires_at: toOffsetTimestamp(r.expires_ms, await reqTz(req)),
    status: inviteStatus(r, req.app.clock()),
  };
}

export const peopleHandlers = {
  'GET /api/people': async (_i, req) => await peopleList(req, uid(req)),

  'POST /api/people/invites': async ({ body }, req) => {
    const { app } = req;
    const adminId = uid(req);
    const at = await reqNow(req);
    await assertRoom(app, app.db); // with SESHATLAS_MAX_USERS=1 the feature is off, whatever else is wrong with the request
    if (body.role === 'admin') await stepUp(req, body.passphrase);
    const issued = await app.db.tx(async (tx) => {
      await assertStillAdmin(tx, req.session);
      await assertRoom(app, tx);
      await assertInviteSlot(tx, app.clock());
      const i = await issueLink(tx, {
        id: newId(),
        role: body.role,
        createdBy: adminId,
        createdAt: at,
        nowMs: app.clock(),
        ttlMs: INVITE_TTL_MS,
      });
      await writeAudit(tx, app, {
        userId: adminId,
        action: 'invite.created',
        targetType: 'invite',
        targetId: i.id,
        details: { role: body.role },
      });
      return i;
    }, ROOM_LOCKED);
    return {
      id: issued.id,
      role: body.role,
      created_at: at,
      expires_at: toOffsetTimestamp(issued.expires_ms, await reqTz(req)),
      status: 'open' as const,
      token: issued.token,
      link: linkOf(req, 'invite', issued.token),
    };
  },

  'GET /api/people/invites': async (_i, req) => ({
    items: await Promise.all(
      (
        await req.app.db.rows(
          req.app.db.select().from(invites).orderBy(desc(invites.id)).limit(200),
        )
      )
        .filter((r) => kindOf(r.id) === 'invite')
        .slice(0, 50)
        .map((r) => inviteView(req, r)),
    ),
  }),

  'DELETE /api/people/invites/:id': async ({ params }, req) => {
    const { app } = req;
    const adminId = uid(req);
    await app.db.tx(async (tx) => {
      const r = await tx.row(tx.select().from(invites).where(eq(invites.id, params.id)));
      if (!r || kindOf(r.id) !== 'invite' || r.used_at || r.revoked_at)
        throw new AppError('NOT_FOUND', { detail: 'Invitation not found' });
      await tx.exec(
        tx
          .update(invites)
          .set({ revoked_at: await reqNow(req) })
          .where(eq(invites.id, r.id)),
      );
      await writeAudit(tx, app, {
        userId: adminId,
        action: 'invite.revoked',
        targetType: 'invite',
        targetId: r.id,
        details: { role: r.role },
      });
    });
    return { id: params.id };
  },

  'POST /api/invites/accept': async ({ body }, req) => {
    await acceptInvite(req, body);
    return await sessionInfo(req);
  },

  'PATCH /api/people/:id': async ({ params, body }, req) => {
    const { app } = req;
    const adminId = uid(req);
    const before = await accountById(app.db, params.id);
    if (!before) throw notFound();
    const steppedUp = body.role !== undefined && body.role !== before.role;
    if (steppedUp) await stepUp(req, body.passphrase);
    // `room` too when the change can enable the account: the one way `assertRoom` runs here (ADR-0155)
    const locks =
      body.status === 'active' ? ({ lock: ['admins', 'room'] } as const) : ADMINS_LOCKED;
    await app.db.tx(async (tx) => {
      await assertStillAdmin(tx, req.session);
      const u = await accountById(tx, params.id);
      if (!u) throw notFound();
      // The role may have changed since `before`: a change that is one only now was not stepped up (argon2 cannot run in here).
      if (body.role !== undefined && body.role !== u.role && !steppedUp)
        throw new AppError('STEP_UP_REQUIRED');
      const role = body.role ?? u.role;
      const status = body.status ?? u.status;
      const leaving =
        u.role === 'admin' && u.status === 'active' && (role !== 'admin' || status !== 'active');
      if (leaving) await assertNotLastAdmin(tx, u.id);
      if (status === 'active' && u.status === 'disabled') await assertRoom(app, tx);
      const quota = body.quota_bytes === undefined ? u.quota_bytes : body.quota_bytes;
      if (role === u.role && status === u.status && quota === u.quota_bytes) return;
      await tx.exec(
        tx
          .update(users)
          .set({ role, status, quota_bytes: quota, updated_at: await reqNow(req) })
          .where(eq(users.id, u.id)),
      );
      const act = async (action: string, details = {}) =>
        await auditAdminAction(tx, app, { adminId, accountId: u.id, action, details });
      if (quota !== u.quota_bytes)
        await act('account.quota_changed', { from: u.quota_bytes, to: quota });
      if (role !== u.role) await act('account.role_changed', { from: u.role, to: role });
      if (status !== u.status) {
        // A disabled account is signed out at once, everywhere, and its connected apps stop working.
        if (status === 'disabled') {
          const gone = await revokeAccess(app, tx, u.id);
          await act('account.disabled', { sessions: gone.sessions, tokens: gone.tokens });
        } else await act('account.enabled');
      }
    }, locks);
    return await personView(app, (await accountById(app.db, params.id)) ?? before, adminId);
  },

  'POST /api/people/:id/reset-link': async ({ params, body }, req) => {
    const { app } = req;
    const adminId = uid(req);
    const resettable = async (db: Exec) => {
      const t = await accountById(db, params.id);
      if (!t) throw notFound();
      if (t.id === adminId || t.status !== 'active')
        throw new AppError('VALIDATION_FAILED', {
          detail: 'A reset link is for another account that is active.',
        });
      return t;
    };
    const target = await resettable(app.db);
    // A reset link is a way into the account, so it asks for the passphrase like a role change: a stolen cookie is not enough (MU.6b).
    await stepUp(req, body.passphrase);
    const issued = await app.db.tx(async (tx) => {
      await assertStillAdmin(tx, req.session);
      await resettable(tx); // again: the account may have been disabled or removed during the step-up
      const i = await issueReset(tx, req, adminId, target.id);
      await auditAdminAction(tx, app, {
        adminId,
        accountId: target.id,
        action: 'account.reset_issued',
        details: { link: i.id },
      });
      return i;
    });
    return {
      token: issued.token,
      link: linkOf(req, 'reset', issued.token),
      expires_at: toOffsetTimestamp(issued.expires_ms, await reqTz(req)),
    };
  },

  'POST /api/reset/accept': async ({ body }, req) => {
    await acceptReset(req, body);
    return await sessionInfo(req);
  },

  'POST /api/reset/dismiss': async (_i, req) => {
    await dismissResetNotice(req.app, uid(req));
    return { dismissed: true as const };
  },

  'DELETE /api/people/:id': async ({ params, body }, req) => {
    const { app } = req;
    const target = await accountById(app.db, params.id);
    if (!target) throw notFound();
    if (target.status !== 'disabled')
      throw new AppError('VALIDATION_FAILED', {
        detail: 'Disable the account before removing it.',
      });
    if (foldUsername(body.confirm) !== target.username_key)
      throw new AppError('PURGE_CONFIRMATION_MISMATCH');
    await stepUp(req, body.passphrase);
    // re-checked inside the purge transaction: the account may have been enabled during the step-up
    await purgeAccount(app, target.id, {
      by: uid(req),
      requireDisabled: true,
      caller: req.session,
    });
    return { id: target.id };
  },
} satisfies Partial<Handlers>;
