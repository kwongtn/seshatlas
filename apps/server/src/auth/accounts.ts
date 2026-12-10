// Accounts (MU.1, ADR-0116): who exists, who may log in, the username rules, and the boot step that fills what SQL cannot
// (a username folded in TypeScript, the instance row). Roles and status are read from here on every request, never from a cookie.
import { AppError, foldUsername, isUsername, USERNAME_RULE } from '@seshatlas/core';
import { and, asc, count, eq, isNotNull, isNull, ne } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { INSTANCE_ID, instanceSettings, settings, users } from '../db/schema.js';
import { serverNow } from '../time.js';

export type Account = typeof users.$inferSelect;

/** The login name a display name would get: lower case `a-z0-9._-`, 3 to 32 characters, else `owner`. */
export function slugUsername(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-._]+/, '')
    .slice(0, 32)
    .replace(/[-._]+$/, '');
  return slug.length >= 3 ? slug : 'owner';
}

/** `base`, else `base-2`, `base-3`, ...: the first whose key nobody holds (the unique index stays the last word). */
export async function freeUsername(db: Exec, base: string): Promise<string> {
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? '' : `-${n}`;
    const name = base.slice(0, 32 - suffix.length) + suffix;
    if (
      !(await db.row(db.select({ id: users.id }).from(users).where(eq(users.username_key, name))))
    )
      return name;
  }
}

/** The folded, valid username, or USERNAME_INVALID; USERNAME_TAKEN when another account holds it (`exceptId` is the account itself). */
export async function checkUsername(db: Exec, raw: string, exceptId?: string): Promise<string> {
  const username = foldUsername(raw);
  if (!isUsername(username))
    throw new AppError('USERNAME_INVALID', {
      errors: [{ code: 'USERNAME_INVALID', detail: USERNAME_RULE, pointer: '/body/username' }],
    });
  const holder = await db.row(
    db.select({ id: users.id }).from(users).where(eq(users.username_key, username)),
  );
  if (holder && holder.id !== exceptId) throw new AppError('USERNAME_TAKEN');
  return username;
}

const loginRows = (app: AppContext) =>
  app.db
    .select()
    .from(users)
    .where(and(eq(users.status, 'active'), isNotNull(users.passphrase_hash)))
    .orderBy(asc(users.created_at), asc(users.id));

/** The accounts that can log in: active, with a passphrase. One predicate for the login path and `username_required`. */
export const loginAccounts = async (app: AppContext): Promise<Account[]> =>
  await app.db.rows(loginRows(app));

/**
 * The options of a transaction that claims the first account: the setup, and an import into an empty instance. On PostgreSQL the
 * gate of one process does not order two processes (the server and `seshatctl`): both could find the instance empty, and both
 * write. The lock `setup` makes the second wait for the first one's commit and look again (ADR-0149).
 */
export const SETUP_LOCKED = { lock: 'setup' } as const;

/** True once any account holds a passphrase (any status): from then on setup is closed. */
export async function hasPassphrase(db: Exec): Promise<boolean> {
  return (
    ((await db.row(db.select({ n: count() }).from(users).where(isNotNull(users.passphrase_hash))))
      ?.n ?? 0) > 0
  );
}

/** True when any account row exists, set up or not (a mirror import leaves one with no passphrase). */
export async function hasAnyUser(db: Exec): Promise<boolean> {
  return ((await db.row(db.select({ n: count() }).from(users)))?.n ?? 0) > 0;
}

/** The ids of the active accounts, oldest first: the loop of the jobs that run once per person. */
export async function activeUserIds(app: AppContext): Promise<string[]> {
  return (
    await app.db.rows(
      app.db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.status, 'active'))
        .orderBy(asc(users.created_at), asc(users.id)),
    )
  ).map((r) => r.id);
}

/** The account that holds this username (any status), looked up by its folded key. */
export async function accountByUsername(
  app: AppContext,
  raw: string,
): Promise<Account | undefined> {
  return await app.db.row(
    app.db
      .select()
      .from(users)
      .where(eq(users.username_key, foldUsername(raw))),
  );
}

/**
 * The account an offline command acts for: the one named with `--user`, else the only account that can log in.
 * Errors are plain sentences for the person at the terminal.
 */
export async function resolveAccount(app: AppContext, username?: string): Promise<Account> {
  const accounts = await loginAccounts(app);
  if (username !== undefined) {
    const named = accounts.find((a) => a.username_key === foldUsername(username));
    if (!named) throw new Error(`--user: no active account named ${foldUsername(username)}`);
    return named;
  }
  const [only, ...more] = accounts;
  if (!only) throw new Error('Set up Seshatlas in the browser first.');
  if (more.length)
    throw new Error('There is more than one account: say whose with --user <username>.');
  return only;
}

/**
 * The options of every transaction that applies the last-administrator rule (`assertNotLastAdmin`). On PostgreSQL the gate
 * of one process does not order two processes (the server and `seshatctl`): each could count the other administrator and
 * both take theirs away. The lock `admins` makes the second wait for the first one's commit and count again (ADR-0149).
 */
export const ADMINS_LOCKED = { lock: 'admins' } as const;

/**
 * The last active admin cannot be demoted, disabled or deleted. MU.2 calls this before it changes a role or a status;
 * nothing else may leave an instance with nobody to run it. Call it inside a transaction opened with `ADMINS_LOCKED`.
 */
export async function assertNotLastAdmin(db: Exec, userId: string): Promise<void> {
  const me = await db.row(
    db.select({ role: users.role, status: users.status }).from(users).where(eq(users.id, userId)),
  );
  if (me?.role !== 'admin' || me.status !== 'active') return;
  const others =
    (
      await db.row(
        db
          .select({ n: count() })
          .from(users)
          .where(and(eq(users.role, 'admin'), eq(users.status, 'active'), ne(users.id, userId))),
      )
    )?.n ?? 0;
  if (others === 0) throw new AppError('LAST_ADMIN');
}

/** Creates the instance row (first writer wins) from the first account's choices; a no-op when it exists. */
export async function ensureInstanceRow(
  db: Exec,
  app: AppContext,
  seed: {
    tz: string;
    ui_locale: 'en' | 'zh-CN' | 'zh-TW';
    backup_enabled?: boolean;
    backup_time?: string;
    backup_keep?: number;
    /** MCP was on in the first account's settings before MU.4 split the switch: the instance starts on too (one-person upgrade). */
    mcp_available?: boolean;
  },
  at?: string,
): Promise<void> {
  const stamp = at ?? (await serverNow(app, seed.tz));
  await db.exec(
    db
      .insert(instanceSettings)
      .values({
        id: INSTANCE_ID,
        default_tz: seed.tz,
        default_locale: seed.ui_locale,
        ...(seed.backup_enabled === undefined ? {} : { backup_enabled: seed.backup_enabled }),
        ...(seed.backup_time === undefined ? {} : { backup_time: seed.backup_time }),
        ...(seed.backup_keep === undefined ? {} : { backup_keep: seed.backup_keep }),
        ...(seed.mcp_available ? { mcp_available: true } : {}),
        updated_at: stamp,
      })
      .onConflictDoNothing(),
  );
}

/**
 * At startup, next to `prepareSetup`: gives every account without a username one (the slug of its display name, made
 * unique with a number), and creates the instance row from the first account's settings when it is missing.
 * The server and `seshatctl` both run it: on PostgreSQL the two could each pick names before the other's commit and name the
 * same accounts twice, so the naming holds the `setup` lock (which the setup's own naming holds too) and reads the accounts
 * without a username again after it (ADR-0155). Only a legacy database has any: elsewhere no lock is taken, so a start never
 * waits behind a long import into an empty instance.
 */
export async function bootAccounts(app: AppContext): Promise<void> {
  // scope: boot names every account that has no username, whoever it belongs to
  const legacy = await app.db.row(
    app.db.select({ id: users.id }).from(users).where(isNull(users.username_key)).limit(1),
  );
  const lock = legacy ? SETUP_LOCKED : undefined;
  await app.db.tx(async (tx) => {
    const nameless = await tx.rows(
      tx
        .select({ id: users.id })
        .from(users)
        .where(isNull(users.username_key))
        .orderBy(asc(users.created_at), asc(users.id)),
    );
    for (const { id } of nameless) {
      const name = (
        await tx.row(
          tx.select({ data: settings.data }).from(settings).where(eq(settings.user_id, id)),
        )
      )?.data.name;
      const username = await freeUsername(tx, slugUsername(name ?? ''));
      await tx.exec(
        tx.update(users).set({ username, username_key: username }).where(eq(users.id, id)),
      );
    }
    const first = await tx.row(
      tx
        .select({ data: settings.data, mcp: settings.mcp_enabled })
        .from(settings)
        .innerJoin(users, eq(users.id, settings.user_id))
        .orderBy(asc(users.created_at), asc(users.id)),
    );
    if (first)
      await ensureInstanceRow(tx, app, {
        tz: first.data.tz,
        ui_locale: first.data.ui_locale,
        mcp_available: first.mcp,
        ...(first.data.backup_enabled === undefined
          ? {}
          : { backup_enabled: first.data.backup_enabled }),
        ...(first.data.backup_time === undefined ? {} : { backup_time: first.data.backup_time }),
        ...(first.data.backup_keep === undefined ? {} : { backup_keep: first.data.backup_keep }),
      });
  }, lock);
}
