// Reset links (MU.2, docs/handoffs/mu-contracts.md section 3.6): an administrator hands over a link for one use that lives 24
// hours; using it sets a new passphrase, ends every session and connected app of the account, and tells the person.
// The honest limit: an administrator who opens the link takes the account over. The screen and docs/DEPLOY.md say so.
import { type AcceptResetBody, AppError, RESET_TTL_MS } from '@seshatlas/core';
import { and, eq, isNull } from 'drizzle-orm';
import type { Exec } from '../db/exec.js';
import { invites, users } from '../db/schema.js';
import type { Req } from '../http/request.js';
import { writeAudit } from '../people/audit.js';
import { revokeAccess } from '../people/revoke.js';
import { reqNow } from '../time.js';
import {
  claimLink,
  issueLink,
  kindOf,
  newResetId,
  openLink,
  resetTarget,
  throttleLink,
} from './invites.js';
import { hashPassphrase } from './passphrase.js';
import { endSession, startSession } from './session.js';

/** A new reset link for `accountId`; the ones still open for it are withdrawn, so only the newest works. */
export async function issueReset(
  db: Exec,
  req: Req,
  adminId: string,
  accountId: string,
): Promise<{ id: string; token: string; expires_ms: number }> {
  const nowMs = req.app.clock();
  const at = await reqNow(req);
  for (const r of await db.rows(
    db
      .select()
      .from(invites)
      .where(and(isNull(invites.used_at), isNull(invites.revoked_at))),
  ))
    if (kindOf(r.id) === 'reset' && resetTarget(r.id) === accountId)
      await db.exec(db.update(invites).set({ revoked_at: at }).where(eq(invites.id, r.id)));
  return await issueLink(db, {
    id: newResetId(accountId),
    role: 'member',
    createdBy: adminId,
    createdAt: at,
    nowMs,
    ttlMs: RESET_TTL_MS,
  });
}

/** Sets the new passphrase behind a reset link and signs the account in. Returns the account id. */
export async function acceptReset(req: Req, body: AcceptResetBody): Promise<string> {
  const { app } = req;
  const keys = throttleLink(req, 'reset', body.token);
  const row = await openLink(app.db, body.token, 'reset', app.clock());
  const id = row ? resetTarget(row.id) : undefined;
  if (!row || !id) throw new AppError('INVITE_INVALID');
  const active = async (db: Exec) =>
    await db.row(
      db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, id), eq(users.status, 'active'))),
    );
  if (!(await active(app.db))) throw new AppError('INVITE_INVALID'); // a disabled account cannot be reset into
  const hash = await hashPassphrase(body.passphrase, app.argon);
  await app.db.tx(async (tx) => {
    const nowMs = app.clock();
    const now = await reqNow(req);
    if (!(await active(tx)) || !(await claimLink(tx, row, now, id, nowMs)))
      throw new AppError('INVITE_INVALID');
    await tx.exec(
      tx
        .update(users)
        .set({ passphrase_hash: hash, updated_at: now, last_login_ms: nowMs })
        .where(eq(users.id, id)),
    );
    await revokeAccess(app, tx, id); // before the new session exists, or it would be revoked too
    await writeAudit(tx, app, {
      userId: id,
      action: 'account.reset',
      targetId: id,
      details: { by: row.created_by, link: row.id },
    });
    // In the transaction: a disable that lands after it also ends this session.
    await endSession(req, tx);
    await startSession(req, id, tx);
  });
  app.throttle.succeed(keys, false);
  app.log.info({ user: id }, 'passphrase reset with a link');
  return id;
}
