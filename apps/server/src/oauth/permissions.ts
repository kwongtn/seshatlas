// Permission requests and per-scope usage (decision 12, ADR-0030). An approved app that is refused for
// lack of a scope leaves a request here; only the owner (cookie session, CSRF) can answer it, so an app
// can neither see nor grant its own. The table is bounded: one row per app and set of missing scopes (the
// tool catalogue fixes the sets), a per-app cap, a global cap, a 7 day expiry, and a mute the owner can set.
// Nothing here stores text a client chose: scope names, a tool name of this server, counters.
import {
  AppError,
  type AppPermission,
  type GrantableScope,
  type McpScope,
  newId,
  type PermissionRequestView,
  type PermissionsOverview,
  toOffsetTimestamp,
} from '@seshatlas/core';
import { and, count, eq, gt, inArray, isNull, lte, ne, sql } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import {
  clientScopeUsage,
  oauthClients,
  oauthGrants,
  oauthTokens,
  permissionRequests,
} from '../db/schema.js';
import { userTz } from '../time.js';
import type { ClientRow } from './clients.js';
import { provenanceOf } from './provenance.js';
import { highestRisk, isGrantable, knownScopes, riskOf, SCOPE_INFOS } from './scopes.js';

export const REQUEST_TTL_MS = 7 * 86_400_000;
export const MUTE_MS = 24 * 3_600_000;
/** Rows (any status) one app may hold: more distinct missing-scope sets than the tools can produce. */
export const MAX_REQUESTS_PER_CLIENT = 12;
/** Waiting requests over all of one account's apps; beyond this a refusal is still a refusal but queues nothing. */
export const MAX_PENDING_REQUESTS = 100;

type RequestRow = typeof permissionRequests.$inferSelect;

const sorted = (scopes: readonly string[]): GrantableScope[] =>
  [...new Set(scopes)].filter(isGrantable).sort();

/** Adds scopes to what an app has asked for so far (the overview's "asked for"). */
export async function noteRequested(
  db: Exec,
  clientId: string,
  scopes: readonly string[],
): Promise<void> {
  // scope: by client id of a verified principal or of an authorization request; not user data until approved (MU.4)
  const row = await db.row(
    db
      .select({ r: oauthClients.requested_scopes })
      .from(oauthClients)
      .where(eq(oauthClients.id, clientId)),
  );
  if (!row) return;
  const next = sorted([...row.r, ...scopes]);
  if (next.length !== sorted(row.r).length)
    // scope: by client id of a verified principal or of an authorization request; not user data until approved (MU.4)
    await db.exec(
      db.update(oauthClients).set({ requested_scopes: next }).where(eq(oauthClients.id, clientId)),
    );
}

/**
 * A call was refused: `missing` are the scopes the app lacked. Upserts the request unless the owner muted it,
 * and never throws into the refusal path. Returns nothing: the caller refuses either way.
 */
export async function recordPermissionRequest(
  app: AppContext,
  clientId: string,
  tool: string,
  missing: readonly McpScope[],
): Promise<void> {
  const scopes = sorted(missing);
  if (!scopes.length) return;
  try {
    const now = app.clock();
    await app.db.tx(async (tx) => {
      await noteRequested(tx, clientId, scopes);
      await tx.exec(tx.delete(permissionRequests).where(lte(permissionRequests.expires_ms, now)));
      // "Do not ask again for 24 hours" is the app's, not one set of scopes': another tool must not queue it again (K1).
      const muted =
        (
          await tx.row(
            tx
              .select({ n: count() })
              .from(permissionRequests)
              .where(
                and(
                  eq(permissionRequests.client_id, clientId),
                  gt(permissionRequests.muted_until_ms, now),
                ),
              ),
          )
        )?.n ?? 0;
      if (muted > 0) return;
      const key = scopes.join(' ');
      const row = await tx.row(
        tx
          .select()
          .from(permissionRequests)
          .where(
            and(eq(permissionRequests.client_id, clientId), eq(permissionRequests.scopes_key, key)),
          ),
      );
      if (row) {
        if ((row.muted_until_ms ?? 0) > now) return;
        await tx.exec(
          tx
            .update(permissionRequests)
            .set({
              status: 'pending',
              tool,
              count: sql`${permissionRequests.count} + 1`,
              last_seen_ms: now,
              expires_ms: now + REQUEST_TTL_MS,
              muted_until_ms: null,
              decided_ms: null,
            })
            .where(eq(permissionRequests.id, row.id)),
        );
        return;
      }
      const mine =
        (
          await tx.row(
            tx
              .select({ n: count() })
              .from(permissionRequests)
              .where(eq(permissionRequests.client_id, clientId)),
          )
        )?.n ?? 0;
      // One account's waiting requests: another account's apps cannot use up the room (the cap is per owner).
      // scope: the owner of the verified principal's client
      const client = await tx.row(
        tx
          .select({ u: oauthClients.user_id, status: oauthClients.status })
          .from(oauthClients)
          .where(eq(oauthClients.id, clientId)),
      );
      // A revoked app has nothing left to ask for (revoking it deleted its requests): the refusal that brought us here began
      // before that, and a request queued now would outlive the app's access.
      if (!client?.u || client.status !== 'approved') return;
      const owner = client.u;
      const waiting =
        (
          await tx.row(
            tx
              .select({ n: count() })
              .from(permissionRequests)
              .innerJoin(oauthClients, eq(oauthClients.id, permissionRequests.client_id))
              .where(
                and(eq(permissionRequests.status, 'pending'), eq(oauthClients.user_id, owner)),
              ),
          )
        )?.n ?? 0;
      if (mine >= MAX_REQUESTS_PER_CLIENT || waiting >= MAX_PENDING_REQUESTS) return;
      await tx.exec(
        tx.insert(permissionRequests).values({
          id: newId(),
          client_id: clientId,
          scopes,
          scopes_key: key,
          tool,
          status: 'pending',
          count: 1,
          first_seen_ms: now,
          last_seen_ms: now,
          expires_ms: now + REQUEST_TTL_MS,
          muted_until_ms: null,
          decided_ms: null,
        }),
      );
    });
  } catch (e) {
    app.log.warn({ err: e }, 'permission request not recorded');
  }
}

/** A successful call used these scopes: the overview's last use and call count. */
export async function recordScopeUse(
  app: AppContext,
  clientId: string,
  scopes: readonly string[],
): Promise<void> {
  const names = sorted(scopes);
  if (names.length === 0) return;
  const now = app.clock();
  // One transaction: the app may have been deleted since the call that is counted began, and the counter's foreign key
  // would answer the finished call with an error.
  await app.db.tx(async (tx) => {
    // scope: by client id of a verified principal; not user data
    const alive = await tx.row(
      tx.select({ id: oauthClients.id }).from(oauthClients).where(eq(oauthClients.id, clientId)),
    );
    if (!alive) return;
    for (const scope of names)
      await tx.exec(
        tx
          .insert(clientScopeUsage)
          .values({ client_id: clientId, scope, call_count: 1, last_used_ms: now })
          .onConflictDoUpdate({
            target: [clientScopeUsage.client_id, clientScopeUsage.scope],
            set: { call_count: sql`${clientScopeUsage.call_count} + 1`, last_used_ms: now },
          }),
      );
  });
}

// ---- owner side ----

/** Requests of approved apps of this owner that have not expired; `sweep` also deletes the expired rows. */
async function liveRows(app: AppContext, userId: string, pendingOnly: boolean, sweep = true) {
  const now = app.clock();
  if (sweep)
    await app.db.exec(
      app.db.delete(permissionRequests).where(lte(permissionRequests.expires_ms, now)),
    );
  return await app.db.rows(
    app.db
      .select({ r: permissionRequests, c: oauthClients })
      .from(permissionRequests)
      .innerJoin(oauthClients, eq(oauthClients.id, permissionRequests.client_id))
      .where(
        and(
          eq(oauthClients.status, 'approved'),
          eq(oauthClients.user_id, userId),
          gt(permissionRequests.expires_ms, now),
          pendingOnly ? eq(permissionRequests.status, 'pending') : undefined,
        ),
      )
      .orderBy(sql`${permissionRequests.last_seen_ms} desc`),
  );
}

/** The badge: read on every session summary, so it never writes. */
export async function permissionRequestCount(app: AppContext, userId: string): Promise<number> {
  return (await liveRows(app, userId, true, false)).length;
}

async function view(app: AppContext, r: RequestRow, c: ClientRow): Promise<PermissionRequestView> {
  const at = async (ms: number) => toOffsetTimestamp(ms, await userTz(app, c.user_id));
  const scopes = sorted(r.scopes);
  return {
    id: r.id,
    client: { id: c.id, name: c.name, kind: c.kind, status: c.status },
    scopes,
    risk: highestRisk(scopes),
    current_scopes: knownScopes(c.scopes),
    tool: r.tool,
    status: r.status,
    count: r.count,
    first_seen_at: await at(r.first_seen_ms),
    last_seen_at: await at(r.last_seen_ms),
    expires_at: await at(r.expires_ms),
    muted_until:
      r.muted_until_ms && r.muted_until_ms > app.clock() ? await at(r.muted_until_ms) : null,
    provenance: provenanceOf(c),
  };
}

export const listPermissionRequests = async (
  app: AppContext,
  userId: string,
  status: 'pending' | 'all',
): Promise<PermissionRequestView[]> =>
  await Promise.all(
    (await liveRows(app, userId, status === 'pending')).map(({ r, c }) => view(app, r, c)),
  );

/** A row of this owner's approved app, or a 404 (an unknown id and someone else's are the same). */
async function ownRow(app: AppContext, userId: string, id: string) {
  const hit = (await liveRows(app, userId, false)).find((x) => x.r.id === id);
  if (!hit) throw new AppError('NOT_FOUND', { detail: 'Permission request not found' });
  return hit;
}

/** Marks every pending row of the client whose scopes the grant now covers as granted. */
export async function settleRequests(
  app: AppContext,
  db: Exec,
  clientId: string,
  granted: readonly string[],
): Promise<void> {
  const rows = (
    await db.rows(
      db
        .select()
        .from(permissionRequests)
        .where(
          and(eq(permissionRequests.client_id, clientId), ne(permissionRequests.status, 'granted')),
        ),
    )
  ).filter((r) => r.scopes.every((s) => granted.includes(s)));
  if (rows.length)
    await db.exec(
      db
        .update(permissionRequests)
        .set({ status: 'granted', decided_ms: app.clock(), muted_until_ms: null })
        .where(
          inArray(
            permissionRequests.id,
            rows.map((r) => r.id),
          ),
        ),
    );
}

export async function denyPermissionRequest(
  app: AppContext,
  userId: string,
  id: string,
  mute24h: boolean,
): Promise<{ row: RequestRow; client: ClientRow }> {
  const { r, c } = await ownRow(app, userId, id);
  if (r.status === 'granted') throw new AppError('PERMISSION_REQUEST_CLOSED');
  const now = app.clock();
  const patch = {
    status: 'denied' as const,
    decided_ms: now,
    muted_until_ms: mute24h ? now + MUTE_MS : null,
  };
  await app.db.exec(
    app.db.update(permissionRequests).set(patch).where(eq(permissionRequests.id, r.id)),
  );
  return { row: { ...r, ...patch }, client: c };
}

/**
 * The only writer of a client's scope ceiling (ADR-0030). Narrowing needs nothing more: a token is capped by
 * the client's live scopes on every call. Widening also adds the new scopes to the app's live tokens and
 * grants, so the token it already holds works on its next call without a new authorization, and settles the
 * permission requests the new scopes cover. A token can never hold more than the client does.
 */
export async function setClientScopes(
  app: AppContext,
  db: Exec,
  clientId: string,
  next: readonly GrantableScope[],
): Promise<{ added: GrantableScope[]; removed: GrantableScope[] }> {
  // scope: by client id; callers: own() in the app routes, the permission grant, approveRequest (MU.4)
  const client = await db.row(db.select().from(oauthClients).where(eq(oauthClients.id, clientId)));
  if (!client) return { added: [], removed: [] };
  const before = knownScopes(client.scopes);
  const after = [...new Set(next)];
  const added = after.filter((x) => !before.includes(x));
  const removed = before.filter((x) => !after.includes(x));
  // scope: by client id; callers: own() in the app routes, the permission grant, approveRequest (MU.4)
  await db.exec(
    db.update(oauthClients).set({ scopes: after }).where(eq(oauthClients.id, clientId)),
  );
  if (added.length) {
    const now = app.clock();
    const widen = (scopes: readonly string[]) => [...new Set([...scopes, ...added])];
    // scope: tokens of the client scopes are being changed for
    for (const t of await db.rows(
      db
        .select()
        .from(oauthTokens)
        .where(
          and(
            eq(oauthTokens.client_id, clientId),
            isNull(oauthTokens.revoked_ms),
            isNull(oauthTokens.used_ms),
            gt(oauthTokens.expires_ms, now),
          ),
        ),
    ))
      await db.exec(
        db
          .update(oauthTokens)
          .set({ scopes: widen(t.scopes) })
          .where(eq(oauthTokens.token_hash, t.token_hash)),
      );
    // scope: grants of the client scopes are being changed for
    for (const g of await db.rows(
      db
        .select()
        .from(oauthGrants)
        .where(and(eq(oauthGrants.client_id, clientId), isNull(oauthGrants.revoked_ms))),
    ))
      await db.exec(
        db
          .update(oauthGrants)
          .set({ scopes: widen(g.scopes) })
          .where(eq(oauthGrants.id, g.id)),
      );
  }
  await settleRequests(app, db, clientId, after);
  return { added, removed };
}

export async function grantPermissionRequest(
  app: AppContext,
  db: Exec,
  userId: string,
  id: string,
  scopes: readonly GrantableScope[] | undefined,
): Promise<{
  row: RequestRow;
  client: ClientRow;
  added: GrantableScope[];
  beyond: GrantableScope[];
}> {
  const { r, c } = await ownRow(app, userId, id);
  if (r.status === 'granted') throw new AppError('PERMISSION_REQUEST_CLOSED');
  // Without a list the grant is what the refused call needed minus the powerful permissions: a high-risk one is only
  // ever given when the owner names it (ADR-0035). The server gives exactly the list it is sent, no more.
  const grant = scopes ?? sorted(r.scopes).filter((x) => riskOf(x) !== 'high');
  if (grant.length === 0)
    throw new AppError('VALIDATION_FAILED', {
      errors: [
        {
          code: 'HIGH_RISK_MUST_BE_NAMED',
          detail: 'This request is only for high-risk permissions; name the ones to give in scopes',
          pointer: '/body/scopes',
        },
      ],
    });
  // Only adds: a grant never narrows what the app already has.
  const { added } = await setClientScopes(app, db, c.id, [
    ...new Set([...knownScopes(c.scopes), ...grant]),
  ]);
  const patch = { status: 'granted' as const, decided_ms: app.clock(), muted_until_ms: null };
  await db.exec(db.update(permissionRequests).set(patch).where(eq(permissionRequests.id, r.id)));
  return {
    row: { ...r, ...patch },
    client: { ...c, scopes: [...new Set([...c.scopes, ...added])] },
    added,
    beyond: grant.filter((x) => !r.scopes.includes(x)),
  };
}

// ---- the overview ----

export async function appPermissions(app: AppContext, c: ClientRow): Promise<AppPermission[]> {
  const at = async (ms: number) => toOffsetTimestamp(ms, await userTz(app, c.user_id));
  const now = app.clock();
  const granted = new Set(knownScopes(c.scopes));
  const asked = new Set(knownScopes(c.requested_scopes));
  const usage = new Map(
    (
      await app.db.rows(
        app.db.select().from(clientScopeUsage).where(eq(clientScopeUsage.client_id, c.id)),
      )
    ).map((u) => [u.scope, u]),
  );
  const state = new Map<string, 'pending' | 'denied'>();
  for (const r of await app.db.rows(
    app.db
      .select()
      .from(permissionRequests)
      .where(
        and(
          eq(permissionRequests.client_id, c.id),
          ne(permissionRequests.status, 'granted'),
          sql`${permissionRequests.expires_ms} > ${now}`,
        ),
      ),
  ))
    for (const s of r.scopes) {
      asked.add(s as GrantableScope);
      // a pending request wins over an older denial of another set
      if (r.status === 'pending' || !state.has(s))
        state.set(s, r.status === 'pending' ? 'pending' : 'denied');
    }
  return await Promise.all(
    SCOPE_INFOS.map(async ({ scope }) => {
      const u = usage.get(scope);
      return {
        scope,
        risk: riskOf(scope),
        granted: granted.has(scope),
        requested_by_app: asked.has(scope),
        request: granted.has(scope) ? 'none' : (state.get(scope) ?? 'none'),
        last_used_at: u ? await at(u.last_used_ms) : null,
        call_count: u?.call_count ?? 0,
      };
    }),
  );
}

export async function permissionsOverview(
  app: AppContext,
  userId: string,
  defaults: readonly GrantableScope[],
): Promise<PermissionsOverview> {
  const clients = await app.db.rows(
    app.db
      .select()
      .from(oauthClients)
      .where(
        and(
          eq(oauthClients.status, 'approved'),
          eq(oauthClients.user_id, userId),
          sql`${oauthClients.revoked_at} is null`,
        ),
      )
      .orderBy(sql`${oauthClients.created_ms} desc`),
  );
  const waiting = new Map<string, number>();
  for (const { r } of await liveRows(app, userId, true))
    waiting.set(r.client_id, (waiting.get(r.client_id) ?? 0) + 1);
  return {
    catalogue: [...SCOPE_INFOS],
    default_scopes: [...defaults],
    apps: await Promise.all(
      clients.map(async (c) => ({
        id: c.id,
        name: c.name,
        kind: c.kind,
        status: c.status,
        permissions: await appPermissions(app, c),
        pending_requests: waiting.get(c.id) ?? 0,
      })),
    ),
  };
}

export { view as permissionRequestView };
