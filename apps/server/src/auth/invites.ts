// Invitations (MU.2, docs/handoffs/mu-contracts.md section 3.5, ADR-0116) and the machinery reset links share. A token is 256 bits
// of randomness, handed over once in a link fragment and stored only as its SHA-256. It is used once, and every failure of it
// (unknown, used, expired, withdrawn, or the other kind of link) is the same INVITE_INVALID.
//
// shortcut: `invites` has no kind or target column and MU.2 owns no migration, so a reset link is a row whose id is
// `reset.<account id>.<uuid>`: the kind and the account it resets live in the id. A later migration can make them columns.
import { type AcceptInviteBody, AppError, linkFor, MAX_OPEN_INVITES, newId } from '@seshatlas/core';
import { and, count, eq, gt, isNull } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { type Exec, isRetryable } from '../db/exec.js';
import { invites, settings, users } from '../db/schema.js';
import { rateLimited } from '../http/dispatch.js';
import type { Req } from '../http/request.js';
import { writeAudit } from '../people/audit.js';
import { instanceDoc } from '../settings/instance.js';
import { defaultSettings } from '../settings/store.js';
import { serverNow } from '../time.js';
import { checkUsername } from './accounts.js';
import { randomToken, sha256Hex } from './crypto.js';
import { hashPassphrase } from './passphrase.js';
import { endSession, startSession } from './session.js';

export type LinkKind = 'invite' | 'reset';
export type LinkRow = typeof invites.$inferSelect;

const RESET_ID = /^reset\.([0-9a-f-]{36})\.[0-9a-f-]{36}$/;
export const kindOf = (id: string): LinkKind => (id.startsWith('reset.') ? 'reset' : 'invite');
/** The account a reset link is for. */
export const resetTarget = (id: string): string | undefined => RESET_ID.exec(id)?.[1];
export const newResetId = (accountId: string): string => `reset.${accountId}.${newId()}`;

/** Writes a link row and returns its token: the only time the token exists in readable form. */
export async function issueLink(
  db: Exec,
  o: {
    id: string;
    role: LinkRow['role'];
    createdBy: string;
    createdAt: string;
    nowMs: number;
    ttlMs: number;
  },
): Promise<{ id: string; token: string; expires_ms: number }> {
  const token = randomToken();
  const expires_ms = o.nowMs + o.ttlMs;
  await db.exec(
    db.insert(invites).values({
      id: o.id,
      token_hash: sha256Hex(token),
      role: o.role,
      created_by: o.createdBy,
      created_at: o.createdAt,
      expires_ms,
    }),
  );
  return { id: o.id, token, expires_ms };
}

/** The open link of this kind behind a token, else undefined: the one question every accept route asks. */
export async function openLink(
  db: Exec,
  token: string,
  kind: LinkKind,
  nowMs: number,
): Promise<LinkRow | undefined> {
  const row = await db.row(
    db
      .select()
      .from(invites)
      .where(eq(invites.token_hash, sha256Hex(token))),
  );
  if (!row || kindOf(row.id) !== kind) return undefined;
  if (row.used_at || row.revoked_at || row.expires_ms <= nowMs) return undefined;
  return (await makerHolds(db, row)) ? row : undefined;
}

/** A link is only as good as the authority of the administrator who made it: demoted, disabled or gone, their open links are dead (MU.6b). */
async function makerHolds(db: Exec, row: LinkRow): Promise<boolean> {
  const maker = await db.row(
    db
      .select({ role: users.role, status: users.status })
      .from(users)
      .where(eq(users.id, row.created_by)),
  );
  return maker?.role === 'admin' && maker.status === 'active';
}

/**
 * Marks a link used; false when somebody got there first (single use holds under concurrent requests) or its maker lost the
 * authority since `openLink` (the argon2 hash runs in between). Call it in the transaction that acts on the claim.
 */
export async function claimLink(
  db: Exec,
  row: LinkRow,
  at: string,
  by: string,
  nowMs: number,
): Promise<boolean> {
  if (!(await makerHolds(db, row))) return false;
  return (
    (
      await db.exec(
        db
          .update(invites)
          .set({ used_at: at, used_by: by })
          .where(
            and(
              eq(invites.id, row.id),
              isNull(invites.used_at),
              isNull(invites.revoked_at),
              gt(invites.expires_ms, nowMs),
            ),
          ),
      )
    ).changes === 1
  );
}

/** The invitations that can still be used (reset links are not counted). */
export const openInvites = async (db: Exec, nowMs: number): Promise<LinkRow[]> =>
  (
    await db.rows(
      db
        .select()
        .from(invites)
        .where(
          and(isNull(invites.used_at), isNull(invites.revoked_at), gt(invites.expires_ms, nowMs)),
        ),
    )
  ).filter((r) => kindOf(r.id) === 'invite');

/**
 * The options of every transaction that checks the room (`assertRoom`) and then adds an active account or an open invitation.
 * On PostgreSQL the gate of one process does not order two processes (the server and `seshatctl`): both could count one place
 * left and both take it. The lock `room` makes the second wait for the first one's commit and count again (ADR-0149). An
 * accepted invitation adds nothing to the count, but `assertRoom` is two statements: a commit between them would make the
 * other process count one too few, so it holds the lock as well.
 */
export const ROOM_LOCKED = { lock: 'room' } as const;

/**
 * One more account would fit: active accounts plus open invitations plus the new one stay within `SESHATLAS_MAX_USERS`.
 * `except` is the invitation being accepted, which is already counted as that account. With the default of 1 nothing fits.
 * Call it inside a transaction opened with `ROOM_LOCKED` (a check before it, outside, only refuses early).
 */
export async function assertRoom(app: AppContext, db: Exec, except?: string): Promise<void> {
  const active =
    (await db.row(db.select({ n: count() }).from(users).where(eq(users.status, 'active'))))?.n ?? 0;
  const open = (await openInvites(db, app.clock())).filter((r) => r.id !== except).length;
  if (active + open + 1 > app.config.maxUsers) throw new AppError('MAX_USERS_REACHED');
}

export async function assertInviteSlot(db: Exec, nowMs: number): Promise<void> {
  if ((await openInvites(db, nowMs)).length >= MAX_OPEN_INVITES)
    throw new AppError('MAX_USERS_REACHED', {
      detail: 'Ten invitations are already open. Withdraw one first.',
    });
}

/** The link to hand over, from an origin and a token. */
export const linkOf = (req: Req, kind: LinkKind, token: string): string =>
  linkFor(req.origin, kind, token);

/**
 * Throttles by address and by token hash (T2). Keys are prefixed so a failed invitation never slows a login from the same
 * address, and the global login counter is untouched. `attempt` counts a failure up front; `succeed` gives it back.
 */
export function throttleLink(req: Req, kind: LinkKind, token: string): readonly string[] {
  const keys = [`${kind}-ip:${req.ip}`, `${kind}-tok:${sha256Hex(token)}`];
  const wait = req.app.throttle.attempt(keys, req.app.clock(), false);
  if (wait > 0) throw rateLimited(wait);
  return keys;
}

/** What an accepted invitation becomes: the account, its settings, and the audit lines. Returns the new account id. */
export async function acceptInvite(req: Req, body: AcceptInviteBody): Promise<string> {
  const { app } = req;
  const keys = throttleLink(req, 'invite', body.token);
  const row = await openLink(app.db, body.token, 'invite', app.clock());
  if (!row) throw new AppError('INVITE_INVALID');
  // The token is good: only now is the username looked at, so a bad token learns nothing about names.
  await checkUsername(app.db, body.username);
  await assertRoom(app, app.db, row.id);
  const hash = await hashPassphrase(body.passphrase, app.argon);
  const instance = await instanceDoc(app);
  const tz = body.tz ?? instance.default_tz;
  const defaultDeck = app.packs.resolve('deck', 'rws-1909') ? 'rws-1909' : null;
  const id = newId();
  const accepted = app.db.tx(async (tx) => {
    const nowMs = app.clock();
    const now = await serverNow(app, tz);
    if (!(await claimLink(tx, row, now, id, nowMs))) throw new AppError('INVITE_INVALID');
    const username = await checkUsername(tx, body.username); // the index is the last word: a race is a 409, not a 500
    await assertRoom(app, tx, row.id);
    await tx.exec(
      tx.insert(users).values({
        id,
        passphrase_hash: hash,
        role: row.role,
        status: 'active',
        username,
        username_key: username,
        last_login_ms: nowMs,
        created_at: now,
        updated_at: now,
      }),
    );
    await tx.exec(
      tx.insert(settings).values({
        user_id: id,
        data: defaultSettings(
          app.config,
          { name: body.display_name, tz, ui_locale: body.ui_locale ?? instance.default_locale },
          defaultDeck,
        ),
        ics_feed_id: null,
        updated_at: now,
      }),
    );
    for (const [userId, action, details] of [
      [id, 'account.created', { invite: row.id, role: row.role, by: row.created_by }],
      [row.created_by, 'invite.accepted', { invite: row.id, account: id }],
    ] as const)
      await writeAudit(tx, app, { userId, action, targetId: id, details });
    // In the transaction: a disable that lands after it also ends this session.
    await endSession(req, tx); // rotate: whatever cookie the browser held dies
    await startSession(req, id, tx);
  }, ROOM_LOCKED);
  // A busy `room` lock (`import mirror --as` holds it for its whole import) or an outage is not a wrong code, so it does not count
  // (review R4 N1). `succeed` clears the keys, as the accept that follows would: only a link that openLink found good gets here.
  await accepted.catch((e: unknown) => {
    if (isRetryable(e)) app.throttle.succeed(keys, false);
    throw e;
  });
  app.throttle.succeed(keys, false);
  app.log.info({ user: id }, 'invitation accepted');
  return id;
}
