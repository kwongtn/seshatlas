// What `seshatctl users` does on a data directory (MU.5b): the operator's way back in when no administrator can log in, and the
// way to remove a person without the app. It holds the files, so it may do what no route does (promote on a reset); it still keeps
// the last-administrator rule for disabling and deleting. Audit lines say `by: 'operator'` and never hold a name.
import { AppError, foldUsername, Passphrase } from '@seshatlas/core';
import { asc, eq } from 'drizzle-orm';
import { accountByUsername, assertNotLastAdmin } from '../auth/accounts.js';
import { assertRoom } from '../auth/invites.js';
import { hashPassphrase } from '../auth/passphrase.js';
import type { AppContext } from '../context.js';
import { users } from '../db/schema.js';
import { userNow } from '../time.js';
import { writeAudit } from './audit.js';
import { purgeAccount } from './purge.js';
import { revokeAccess } from './revoke.js';

export interface AccountLine {
  username: string;
  role: 'admin' | 'member';
  status: 'active' | 'disabled';
  /** Epoch ms of the last login; null = never. */
  last_login_ms: number | null;
}

/** Metadata only, oldest account first. */
export async function listAccounts(app: AppContext): Promise<AccountLine[]> {
  return (
    await app.db.rows(app.db.select().from(users).orderBy(asc(users.created_at), asc(users.id)))
  ).map((u) => ({
    username: u.username ?? u.id,
    role: u.role,
    status: u.status,
    last_login_ms: u.last_login_ms,
  }));
}

async function named(app: AppContext, username: string) {
  const a = await accountByUsername(app, username);
  if (!a) throw new Error(`no account named ${foldUsername(username)}`);
  return a;
}

const operatorAudit = async (
  app: AppContext,
  db: Parameters<typeof writeAudit>[0],
  id: string,
  action: string,
  details = {},
) =>
  await writeAudit(db, app, {
    userId: id,
    action,
    targetId: id,
    details: { by: 'operator', ...details },
  });

/** Signs the account out everywhere and revokes its connected apps; its data stays. */
export async function disableAccount(
  app: AppContext,
  username: string,
): Promise<{ sessions: number; tokens: number }> {
  const a = await named(app, username);
  return await app.db.tx(async (tx) => {
    await assertNotLastAdmin(tx, a.id);
    await tx.exec(
      tx
        .update(users)
        .set({ status: 'disabled', updated_at: await userNow(app, a.id) })
        .where(eq(users.id, a.id)),
    );
    const gone = await revokeAccess(app, tx, a.id);
    await operatorAudit(app, tx, a.id, 'account.disabled', {
      sessions: gone.sessions,
      tokens: gone.tokens,
    });
    return { sessions: gone.sessions, tokens: gone.tokens };
  });
}

export async function enableAccount(app: AppContext, username: string): Promise<void> {
  const a = await named(app, username);
  await app.db.tx(async (tx) => {
    if (a.status === 'active') return;
    await assertRoom(app, tx);
    await tx.exec(
      tx
        .update(users)
        .set({ status: 'active', updated_at: await userNow(app, a.id) })
        .where(eq(users.id, a.id)),
    );
    await operatorAudit(app, tx, a.id, 'account.enabled');
  });
}

/**
 * Sets a new passphrase (the account may have none yet, after `import mirror --as`), signs the account out everywhere and
 * revokes its apps; the person is told at the next sign-in, as after a reset link. `makeAdmin` promotes it: the way back in when
 * no administrator is left.
 */
export async function resetAccount(
  app: AppContext,
  username: string,
  passphrase: string,
  o: { makeAdmin?: boolean } = {},
): Promise<{ promoted: boolean }> {
  const ok = Passphrase.safeParse(passphrase);
  if (!ok.success) throw new Error(ok.error.issues[0]?.message ?? 'The passphrase is not valid');
  const a = await named(app, username);
  const hash = await hashPassphrase(passphrase, app.argon);
  const promote = o.makeAdmin === true && a.role !== 'admin';
  await app.db.tx(async (tx) => {
    await tx.exec(
      tx
        .update(users)
        .set({
          passphrase_hash: hash,
          ...(promote ? { role: 'admin' as const } : {}),
          updated_at: await userNow(app, a.id),
        })
        .where(eq(users.id, a.id)),
    );
    await revokeAccess(app, tx, a.id);
    await operatorAudit(app, tx, a.id, 'account.reset');
    if (promote)
      await operatorAudit(app, tx, a.id, 'account.role_changed', { from: a.role, to: 'admin' });
  });
  return { promoted: promote };
}

/** Removes the account and everything it holds (the same code as the app). `confirm` must be the username, typed. */
export async function deleteAccount(
  app: AppContext,
  username: string,
  confirm: string,
): Promise<void> {
  const a = await named(app, username);
  if (foldUsername(confirm) !== a.username_key) throw new AppError('PURGE_CONFIRMATION_MISMATCH');
  await purgeAccount(app, a.id); // refuses LAST_ADMIN inside its transaction
}
