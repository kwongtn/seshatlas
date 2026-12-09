// Session routes for connected apps, the consent screen and local tokens (contract: routes-mcp.ts).
// Every consent text comes from server data: scope labels from a fixed table, the redirect host parsed
// from the stored URI, the client name cleaned at registration.
import {
  AppError,
  DEFAULT_OAUTH_SCOPES,
  DEFAULT_RATE_LIMIT_PER_MIN,
  type GrantableScope,
  type OAuthRequestView,
  type RedactionProfile,
  toOffsetTimestamp,
} from '@seshatlas/core';
import { desc, eq } from 'drizzle-orm';
import { activeUserIds } from '../auth/accounts.js';
import type { Exec } from '../db/exec.js';
import { oauthClients, permissionRequests } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { saveInstance } from '../settings/instance.js';
import {
  mcpState,
  setStoredMcpEnabled,
  storedInstanceMcp,
  storedMcpEnabled,
} from '../settings/mcp.js';
import { reqNow, reqTz } from '../time.js';
import { recordAudit } from './audit.js';
import {
  appView,
  type ClientRow,
  cleanName,
  clientById,
  pendingClientCount,
  sweepClients,
} from './clients.js';
import { newClientId } from './crypto.js';
import { oauthEndpoints, oauthState, publicEndpoints } from './issuer.js';
import {
  denyPermissionRequest,
  grantPermissionRequest,
  listPermissionRequests,
  permissionRequestCount,
  permissionRequestView,
  permissionsOverview,
  setClientScopes,
} from './permissions.js';
import { provenanceOf } from './provenance.js';
import { isLoopbackHost } from './redirect.js';
import { knownScopes, riskOf, SCOPE_INFOS, scopeInfos } from './scopes.js';
import {
  approveRequest,
  assertClientUsable,
  claimRequest,
  createLocalToken,
  denyRequest,
  liveRequest,
  releaseRequest,
  revokeClientTokens,
} from './store.js';

/** The scopes a PATCH leaves the app with: the list as sent, or the named additions and removals on its current ones. */
async function scopesAfter(
  tx: Exec,
  clientId: string,
  b: {
    scopes?: GrantableScope[] | undefined;
    add_scopes?: GrantableScope[] | undefined;
    remove_scopes?: GrantableScope[] | undefined;
  },
): Promise<GrantableScope[]> {
  const now = knownScopes((await clientById(tx, clientId))?.scopes ?? []);
  const gone = new Set(b.remove_scopes ?? []);
  const next =
    b.scopes ?? [...new Set([...now, ...(b.add_scopes ?? [])])].filter((x) => !gone.has(x));
  if (next.length === 0)
    throw new AppError('VALIDATION_FAILED', {
      errors: [
        {
          code: 'LAST_PERMISSION',
          detail: 'An app keeps at least one permission; revoke the app to cut it off',
          pointer: '/body/remove_scopes',
        },
      ],
    });
  return next;
}

/**
 * The caller's own app, or the same 404 as for an id that does not exist. An app nobody has approved yet has no owner: it is
 * not anybody's here, and its consent page (the request that names it) is the only place it can be seen or decided (T8).
 */
const own = (client: ClientRow | undefined, userId: string): ClientRow => {
  if (!client || client.user_id !== userId)
    throw new AppError('NOT_FOUND', { detail: 'App not found' });
  return client;
};

function redirectParts(uri: string) {
  const u = new URL(uri);
  return { host: u.host, loopback: isLoopbackHost(u.hostname) };
}

/** What the Connected apps screen shows above the list, for the caller: the instance level and the account's own switch. */
async function mcpStatus(req: Req) {
  const { app } = req;
  const userId = uid(req);
  const eps = await oauthEndpoints(app, req.origin);
  const state = await mcpState(app, userId);
  const { enabled, source, locked_by_operator } = state;
  return {
    enabled,
    instance_enabled: state.instance,
    personal_enabled: state.personal,
    // Only an administrator is told whether the instance is a one-person one; nobody else learns how many accounts there are.
    ...(req.session?.role === 'admin'
      ? { only_account: (await activeUserIds(app)).length === 1 }
      : {}),
    source,
    locked_by_operator,
    default_scopes: [...DEFAULT_OAUTH_SCOPES],
    endpoint_url: !enabled
      ? null
      : 'endpoints' in eps
        ? eps.endpoints.resource
        : `${req.origin}/mcp`,
    oauth_enabled: 'endpoints' in eps,
    oauth_possible: 'endpoints' in publicEndpoints(app, req.origin),
    oauth_issuer: 'endpoints' in eps ? eps.endpoints.issuer : null,
    oauth_disabled_reason: 'off' in eps ? eps.off : null,
    resource: 'endpoints' in eps ? eps.endpoints.resource : null,
    scopes: [...SCOPE_INFOS],
    redirect_allow_patterns: app.config.mcp.redirectAllow,
    default_rate_limit_per_min: DEFAULT_RATE_LIMIT_PER_MIN,
    pending_clients: await pendingClientCount(app, userId),
  };
}

const lockedByOperator = () =>
  new AppError('MCP_LOCKED_BY_OPERATOR', {
    errors: [
      {
        code: 'MCP_LOCKED_BY_OPERATOR',
        detail: 'SESHATLAS_MCP_ENABLED is set',
        pointer: '/body/enabled',
      },
    ],
  });

export const oauthApiHandlers = {
  'GET /api/mcp/status': async (_i, req) => {
    uid(req);
    return await mcpStatus(req);
  },

  // The instance switch (an administrator's: the dispatcher refuses everybody else). On an instance with one account there is
  // only one person to ask, so the same click moves that account's own switch too: one switch, as before accounts existed.
  'PUT /api/mcp/enabled': async ({ body }, req) => {
    const { app } = req;
    const userId = uid(req);
    // The operator's variable decides: the switches are read-only while it is set (ADR-0029).
    if ((await mcpState(app)).locked_by_operator) throw lockedByOperator();
    await app.db.tx(async (tx) => {
      const alone = (await activeUserIds(app)).length === 1;
      const instanceChange = (await storedInstanceMcp(app)) !== body.enabled;
      const ownChange = alone && (await storedMcpEnabled(app, userId)) !== body.enabled;
      if (!instanceChange && !ownChange) return;
      if (instanceChange) await saveInstance(app, { mcp_available: body.enabled });
      if (ownChange) await setStoredMcpEnabled(tx, userId, body.enabled);
      await recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: body.enabled ? 'mcp.enabled' : 'mcp.disabled',
        targetType: 'settings',
        targetId: userId,
        details: { enabled: body.enabled },
      });
    });
    return await mcpStatus(req);
  },

  // The personal switch: this account's own say, which counts while the instance switch is on.
  'PUT /api/me/mcp': async ({ body }, req) => {
    const { app } = req;
    const userId = uid(req);
    if ((await mcpState(app)).locked_by_operator) throw lockedByOperator();
    await app.db.tx(async (tx) => {
      if ((await storedMcpEnabled(app, userId)) === body.enabled) return;
      await setStoredMcpEnabled(tx, userId, body.enabled);
      await recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: body.enabled ? 'mcp.enabled' : 'mcp.disabled',
        targetType: 'settings',
        targetId: userId,
        details: { enabled: body.enabled, own: true },
      });
    });
    return await mcpStatus(req);
  },

  'GET /api/connected-apps': async (_i, req) => {
    const { app } = req;
    const userId = uid(req);
    await sweepClients(app);
    // An app nobody has approved has no owner and is not listed: its consent page is the only place it is shown.
    return await Promise.all(
      (
        await app.db.rows(
          app.db
            .select()
            .from(oauthClients)
            .where(eq(oauthClients.user_id, userId))
            .orderBy(desc(oauthClients.created_ms)),
        )
      ).map((c) => appView(app, c)),
    );
  },

  'GET /api/connected-apps/:id': async ({ params }, req) =>
    await appView(req.app, own(await clientById(req.app.db, params.id), uid(req))),

  'PATCH /api/connected-apps/:id': async ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const set: Partial<ClientRow> = {};
    if (body.name !== undefined) set.name = cleanName(body.name);
    if (body.redaction_profile !== undefined) set.redaction_profile = body.redaction_profile;
    if (body.can_see_clients !== undefined) set.can_see_clients = body.can_see_clients;
    if (body.rate_limit_per_min !== undefined) set.rate_limit_per_min = body.rate_limit_per_min;
    const editsScopes =
      body.scopes !== undefined ||
      body.add_scopes !== undefined ||
      body.remove_scopes !== undefined;
    await app.db.tx(async (tx) => {
      // The app is read here, not before the transaction: another request may have revoked or deleted it since, and a
      // stale read would write an audit row for (or edit the scopes of) an app that serial order answers 404 for.
      const c = own(await clientById(tx, params.id), userId);
      // A client that was never approved or was revoked has no grant to edit.
      if (editsScopes && c.status !== 'approved')
        throw new AppError('NOT_FOUND', { detail: 'App not found' });
      if (Object.keys(set).length)
        // scope: by id after own(clientById, userId): the client is this account's own
        await tx.exec(tx.update(oauthClients).set(set).where(eq(oauthClients.id, c.id)));
      // Widening is as explicit as narrowing: the owner picks any grantable scope; tokens follow. A one-click
      // change names only the scope it changes and is applied to what the app holds now, not to what a screen
      // showed some minutes ago (J1).
      const next = editsScopes ? await scopesAfter(tx, c.id, body) : undefined;
      const change = next ? await setClientScopes(app, tx, c.id, next) : null;
      await recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: 'mcp.client_updated',
        targetType: 'oauth_client',
        targetId: c.id,
        details: {
          fields: [...Object.keys(set), ...(editsScopes ? ['scopes'] : [])],
          ...(change?.added.length ? { scopes_added: change.added } : {}),
          ...(change?.removed.length ? { scopes_removed: change.removed } : {}),
        },
      });
    });
    return await appView(app, own(await clientById(app.db, params.id), userId));
  },

  'POST /api/connected-apps/:id/revoke': async ({ params }, req) => {
    const { app } = req;
    const userId = uid(req);
    await app.db.tx(async (tx) => {
      // Read here, not before the transaction: an app another request deleted meanwhile is the 404 serial order gives.
      const c = own(await clientById(tx, params.id), userId);
      // scope: by id after own(clientById, userId): the client is this account's own
      await tx.exec(
        tx
          .update(oauthClients)
          .set({ status: 'revoked', revoked_at: await reqNow(req), expires_ms: null })
          .where(eq(oauthClients.id, c.id)),
      );
      await revokeClientTokens(app, tx, c.id);
      // A revoked app has nothing left to ask for.
      await tx.exec(tx.delete(permissionRequests).where(eq(permissionRequests.client_id, c.id)));
      await recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: 'mcp.client_revoked',
        targetType: 'oauth_client',
        targetId: c.id,
      });
    });
    return await appView(app, own(await clientById(app.db, params.id), userId));
  },

  'DELETE /api/connected-apps/:id': async ({ params }, req) => {
    const { app } = req;
    const userId = uid(req);
    await app.db.tx(async (tx) => {
      // Read here, not before the transaction: a second delete of the same app is the 404 serial order gives, not a second audit row.
      const c = own(await clientById(tx, params.id), userId);
      await recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: 'mcp.client_deleted',
        targetType: 'oauth_client',
        targetId: c.id,
        details: { name: c.name, kind: c.kind },
      });
      // scope: by id after own(clientById, userId): the client is this account's own
      await tx.exec(tx.delete(oauthClients).where(eq(oauthClients.id, c.id)));
    });
    oauthState(app).mcp.drop(`mcp:${params.id}`);
    return { id: params.id };
  },

  'POST /api/connected-apps/local-tokens': async ({ body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const id = newClientId();
    const token = await createLocalToken(app, userId, id, {
      name: cleanName(body.name, 'Local stdio'),
      scopes: [...new Set(body.scopes)],
      redaction_profile: body.redaction_profile,
      can_see_clients: body.can_see_clients,
      expires_in_days: body.expires_in_days,
    });
    return { app: await appView(app, own(await clientById(app.db, id), userId)), token };
  },

  'GET /api/oauth/requests/:id': async ({ params }, req) => {
    const { app } = req;
    const userId = uid(req);
    // The first account to open a request holds it; any other account (and an unknown id) gets the same 404.
    const row = await claimRequest(app, params.id, userId);
    if (!row) throw new AppError('NOT_FOUND', { detail: 'Authorization request not found' });
    // MCP was switched off since the app sent the owner here (the instance, or this account's own switch): nothing to
    // approve (ADR-0029).
    if (!(await mcpState(app, userId)).enabled) throw new AppError('OAUTH_REQUEST_CLOSED');
    const request = liveRequest(app, row);
    const client = await clientById(app.db, row.client_id);
    if (!request || !client || client.status === 'revoked')
      throw new AppError('OAUTH_REQUEST_CLOSED');
    // An app that another account set up cannot be authorised from this one (T8): say so instead of showing a consent screen.
    assertClientUsable(client, userId);
    const first = client.status === 'pending';
    const current = first
      ? null
      : {
          scopes: knownScopes(client.scopes),
          redaction_profile: client.redaction_profile as RedactionProfile,
          can_see_clients: client.can_see_clients,
        };
    const to = redirectParts(request.redirect_uri);
    const asked = knownScopes(request.scopes);
    const held = current?.scopes ?? [];
    const view: OAuthRequestView = {
      id: request.id,
      client_name: client.name,
      client_id: client.id,
      redirect_uri: request.redirect_uri,
      redirect_host: to.host,
      redirect_is_loopback: to.loopback,
      first_time: first,
      client_status: client.status,
      scopes_requested: scopeInfos(asked),
      scope_source: request.scope_defaulted ? 'default' : 'requested',
      // Pre-ticked: what a returning app already holds (so approving drops nothing) and what the app asked for, except a
      // powerful (high-risk) permission it does not hold yet: the owner ticks that on purpose (ADR-0035).
      scopes_default: [
        ...new Set([...asked.filter((x) => held.includes(x) || riskOf(x) !== 'high'), ...held]),
      ],
      scopes_new: asked.filter((x) => !held.includes(x)),
      scopes_grantable: [...SCOPE_INFOS],
      redaction_profile_default: current?.redaction_profile ?? 'pseudonymize',
      can_see_clients_default: current?.can_see_clients ?? false,
      rate_limit_per_min: client.rate_limit_per_min,
      current,
      resource: request.resource,
      expires_at: toOffsetTimestamp(request.expires_ms, await reqTz(req)),
      provenance: provenanceOf(client),
    };
    return view;
  },

  'POST /api/oauth/requests/:id/decision': async ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    // Another account's request and an unknown id are both "closed": a request id proves nothing to anyone but its holder.
    const held = await claimRequest(app, params.id, userId);
    const request = held && liveRequest(app, held);
    if (!request || !(await mcpState(app, userId)).enabled)
      throw new AppError('OAUTH_REQUEST_CLOSED');
    const to = new URL(request.redirect_uri);
    const eps = await oauthEndpoints(app, req.origin);
    const iss = 'endpoints' in eps ? eps.endpoints.issuer : null;
    if (iss === null) throw new AppError('OAUTH_REQUEST_CLOSED');
    const finish = (set: Record<string, string>) => {
      for (const [k, v] of Object.entries(set)) to.searchParams.set(k, v);
      if (request.state !== null) to.searchParams.set('state', request.state);
      to.searchParams.set('iss', iss);
      return { redirect_to: to.toString() };
    };
    if (body.decision === 'deny') {
      const named = await clientById(app.db, request.client_id);
      if (named) assertClientUsable(named, userId);
      if (!(await denyRequest(app, userId, request))) throw new AppError('OAUTH_REQUEST_CLOSED');
      return finish({ error: 'access_denied', error_description: 'The owner denied the request.' });
    }
    // The owner decides: fewer scopes than the app asked for, or more ("grant more"). The body schema
    // bounds every scope to the catalogue; `entities:read_sensitive` and the write scope stay marked high risk.
    const scopes = [...new Set(body.scopes)];
    const code = await approveRequest(app, userId, request, {
      scopes,
      redaction_profile: body.redaction_profile,
      can_see_clients: body.can_see_clients,
    });
    if (!code) throw new AppError('OAUTH_REQUEST_CLOSED');
    return finish({ code });
  },

  'POST /api/oauth/requests/:id/release': async ({ params }, req) => {
    // "Not you? Switch account": the account that opened the request lets go of it, so the one the person logs in as next can.
    if (!(await releaseRequest(req.app, params.id, uid(req))))
      throw new AppError('NOT_FOUND', { detail: 'Authorization request not found' });
    return { id: params.id };
  },

  'GET /api/permission-requests': async ({ query }, req) => ({
    items: await listPermissionRequests(req.app, uid(req), query.status),
  }),

  'GET /api/permission-requests/count': async (_i, req) => ({
    count: await permissionRequestCount(req.app, uid(req)),
  }),

  'POST /api/permission-requests/:id/grant': async ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const { row, client } = await app.db.tx(async (tx) => {
      const out = await grantPermissionRequest(app, tx, userId, params.id, body.scopes);
      await recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: 'permission.granted',
        targetType: 'oauth_client',
        targetId: out.client.id,
        details: {
          request_id: out.row.id,
          scopes_asked: out.row.scopes,
          scopes_added: out.added,
          // Beyond what the refused call needed: an explicit human act.
          scopes_beyond_request: out.beyond,
        },
      });
      return out;
    });
    return {
      request: await permissionRequestView(app, row, client),
      app: await appView(app, client),
    };
  },

  'POST /api/permission-requests/:id/deny': async ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const { row, client } = await app.db.tx(async (tx) => {
      const out = await denyPermissionRequest(app, userId, params.id, body.mute_24h);
      await recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: 'permission.denied',
        targetType: 'oauth_client',
        targetId: out.client.id,
        details: { request_id: out.row.id, scopes: out.row.scopes, mute_24h: body.mute_24h },
      });
      return out;
    });
    return await permissionRequestView(app, row, client);
  },

  'GET /api/permissions/overview': async (_i, req) => {
    uid(req);
    return await permissionsOverview(req.app, uid(req), DEFAULT_OAUTH_SCOPES);
  },
} satisfies Partial<Handlers>;
