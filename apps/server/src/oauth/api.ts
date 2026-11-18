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
import type { Exec } from '../db/open.js';
import { oauthClients, oauthRequests, permissionRequests } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { uid } from '../http/util.js';
import { mcpState, setStoredMcpEnabled, storedMcpEnabled } from '../settings/mcp.js';
import { ownerTz, serverNow } from '../time.js';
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
  createLocalToken,
  denyRequest,
  openRequest,
  revokeClientTokens,
} from './store.js';

/** The scopes a PATCH leaves the app with: the list as sent, or the named additions and removals on its current ones. */
function scopesAfter(
  tx: Exec,
  clientId: string,
  b: {
    scopes?: GrantableScope[] | undefined;
    add_scopes?: GrantableScope[] | undefined;
    remove_scopes?: GrantableScope[] | undefined;
  },
): GrantableScope[] {
  const now = knownScopes(clientById(tx, clientId)?.scopes ?? []);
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

const own = (client: ClientRow | undefined, userId: string): ClientRow => {
  // A pending registration is anonymous (no user yet); every other client belongs to the owner.
  if (!client || (client.user_id !== null && client.user_id !== userId))
    throw new AppError('NOT_FOUND', { detail: 'App not found' });
  return client;
};

function redirectParts(uri: string) {
  const u = new URL(uri);
  return { host: u.host, loopback: isLoopbackHost(u.hostname) };
}

/** What the Connected apps screen shows above the list. */
function mcpStatus(req: Req) {
  const { app } = req;
  const eps = oauthEndpoints(app, req.origin);
  const { enabled, source, locked_by_operator } = mcpState(app);
  return {
    enabled,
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
    pending_clients: pendingClientCount(app),
  };
}

export const oauthApiHandlers = {
  'GET /api/mcp/status': (_i, req) => {
    uid(req);
    return mcpStatus(req);
  },

  'PUT /api/mcp/enabled': ({ body }, req) => {
    const { app } = req;
    const userId = uid(req);
    // The operator's variable decides: the owner's switch is read-only while it is set (ADR-0029).
    if (mcpState(app).locked_by_operator)
      throw new AppError('MCP_LOCKED_BY_OPERATOR', {
        errors: [
          {
            code: 'MCP_LOCKED_BY_OPERATOR',
            detail: 'SESHATLAS_MCP_ENABLED is set',
            pointer: '/body/enabled',
          },
        ],
      });
    app.db.transaction((tx) => {
      if (storedMcpEnabled(app) === body.enabled) return;
      setStoredMcpEnabled(tx, userId, body.enabled);
      recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: body.enabled ? 'mcp.enabled' : 'mcp.disabled',
        targetType: 'settings',
        targetId: userId,
        details: { enabled: body.enabled },
      });
    });
    return mcpStatus(req);
  },

  'GET /api/connected-apps': (_i, req) => {
    const { app } = req;
    uid(req);
    sweepClients(app);
    // scope: single-user assumption, MU.4: lists every client, not the caller's apps
    return app.db
      .select()
      .from(oauthClients)
      .orderBy(desc(oauthClients.created_ms))
      .all()
      .map((c) => appView(app, c));
  },

  'GET /api/connected-apps/:id': ({ params }, req) =>
    appView(req.app, own(clientById(req.app.db, params.id), uid(req))),

  'PATCH /api/connected-apps/:id': ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const c = own(clientById(app.db, params.id), userId);
    const set: Partial<ClientRow> = {};
    if (body.name !== undefined) set.name = cleanName(body.name);
    if (body.redaction_profile !== undefined) set.redaction_profile = body.redaction_profile;
    if (body.can_see_clients !== undefined) set.can_see_clients = body.can_see_clients;
    if (body.rate_limit_per_min !== undefined) set.rate_limit_per_min = body.rate_limit_per_min;
    const editsScopes =
      body.scopes !== undefined ||
      body.add_scopes !== undefined ||
      body.remove_scopes !== undefined;
    // A client that was never approved or was revoked has no grant to edit.
    if (editsScopes && c.status !== 'approved')
      throw new AppError('NOT_FOUND', { detail: 'App not found' });
    app.db.transaction((tx) => {
      if (Object.keys(set).length)
        // scope: by id after own(clientById, userId); own() treats a null-owner client as everyone's (MU.4)
        tx.update(oauthClients).set(set).where(eq(oauthClients.id, c.id)).run();
      // Widening is as explicit as narrowing: the owner picks any grantable scope; tokens follow. A one-click
      // change names only the scope it changes and is applied to what the app holds now, not to what a screen
      // showed some minutes ago (J1).
      const next = editsScopes ? scopesAfter(tx, c.id, body) : undefined;
      const change = next ? setClientScopes(app, tx, c.id, next) : null;
      recordAudit(app, tx, {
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
    return appView(app, own(clientById(app.db, c.id), userId));
  },

  'POST /api/connected-apps/:id/revoke': ({ params }, req) => {
    const { app } = req;
    const userId = uid(req);
    const c = own(clientById(app.db, params.id), userId);
    app.db.transaction((tx) => {
      // scope: by id after own(clientById, userId); own() treats a null-owner client as everyone's (MU.4)
      tx.update(oauthClients)
        .set({ status: 'revoked', revoked_at: serverNow(app), expires_ms: null })
        .where(eq(oauthClients.id, c.id))
        .run();
      revokeClientTokens(app, tx, c.id);
      // A revoked app has nothing left to ask for.
      tx.delete(permissionRequests).where(eq(permissionRequests.client_id, c.id)).run();
      recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: 'mcp.client_revoked',
        targetType: 'oauth_client',
        targetId: c.id,
      });
    });
    return appView(app, own(clientById(app.db, c.id), userId));
  },

  'DELETE /api/connected-apps/:id': ({ params }, req) => {
    const { app } = req;
    const userId = uid(req);
    const c = own(clientById(app.db, params.id), userId);
    app.db.transaction((tx) => {
      recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: 'mcp.client_deleted',
        targetType: 'oauth_client',
        targetId: c.id,
        details: { name: c.name, kind: c.kind },
      });
      // scope: by id after own(clientById, userId); own() treats a null-owner client as everyone's (MU.4)
      tx.delete(oauthClients).where(eq(oauthClients.id, c.id)).run();
    });
    oauthState(app).mcp.drop(`mcp:${c.id}`);
    return { id: c.id };
  },

  'POST /api/connected-apps/local-tokens': ({ body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const id = newClientId();
    const token = createLocalToken(app, userId, id, {
      name: cleanName(body.name, 'Local stdio'),
      scopes: [...new Set(body.scopes)],
      redaction_profile: body.redaction_profile,
      can_see_clients: body.can_see_clients,
      expires_in_days: body.expires_in_days,
    });
    return { app: appView(app, own(clientById(app.db, id), userId)), token };
  },

  'GET /api/oauth/requests/:id': ({ params }, req) => {
    const { app } = req;
    uid(req);
    const row = app.db.select().from(oauthRequests).where(eq(oauthRequests.id, params.id)).get();
    if (!row) throw new AppError('NOT_FOUND', { detail: 'Authorization request not found' });
    // MCP was switched off since the app sent the owner here: nothing to approve (ADR-0029).
    if (!mcpState(app).enabled) throw new AppError('OAUTH_REQUEST_CLOSED');
    const request = openRequest(app, params.id);
    const client = clientById(app.db, row.client_id);
    if (!request || !client || client.status === 'revoked')
      throw new AppError('OAUTH_REQUEST_CLOSED');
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
      expires_at: toOffsetTimestamp(request.expires_ms, ownerTz(app)),
      provenance: provenanceOf(client),
    };
    return view;
  },

  'POST /api/oauth/requests/:id/decision': ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const request = openRequest(app, params.id);
    if (!request) throw new AppError('OAUTH_REQUEST_CLOSED');
    const to = new URL(request.redirect_uri);
    const eps = oauthEndpoints(app, req.origin);
    const iss = 'endpoints' in eps ? eps.endpoints.issuer : null;
    if (iss === null) throw new AppError('OAUTH_REQUEST_CLOSED');
    const finish = (set: Record<string, string>) => {
      for (const [k, v] of Object.entries(set)) to.searchParams.set(k, v);
      if (request.state !== null) to.searchParams.set('state', request.state);
      to.searchParams.set('iss', iss);
      return { redirect_to: to.toString() };
    };
    if (body.decision === 'deny') {
      if (!denyRequest(app, userId, request)) throw new AppError('OAUTH_REQUEST_CLOSED');
      return finish({ error: 'access_denied', error_description: 'The owner denied the request.' });
    }
    // The owner decides: fewer scopes than the app asked for, or more ("grant more"). The body schema
    // bounds every scope to the catalogue; `entities:read_sensitive` and the write scope stay marked high risk.
    const scopes = [...new Set(body.scopes)];
    const code = approveRequest(app, userId, request, {
      scopes,
      redaction_profile: body.redaction_profile,
      can_see_clients: body.can_see_clients,
    });
    if (!code) throw new AppError('OAUTH_REQUEST_CLOSED');
    return finish({ code });
  },

  'GET /api/permission-requests': ({ query }, req) => ({
    items: listPermissionRequests(req.app, uid(req), query.status),
  }),

  'GET /api/permission-requests/count': (_i, req) => ({
    count: permissionRequestCount(req.app, uid(req)),
  }),

  'POST /api/permission-requests/:id/grant': ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const { row, client } = app.db.transaction((tx) => {
      const out = grantPermissionRequest(app, tx, userId, params.id, body.scopes);
      recordAudit(app, tx, {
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
    return { request: permissionRequestView(app, row, client), app: appView(app, client) };
  },

  'POST /api/permission-requests/:id/deny': ({ params, body }, req) => {
    const { app } = req;
    const userId = uid(req);
    const { row, client } = app.db.transaction((tx) => {
      const out = denyPermissionRequest(app, userId, params.id, body.mute_24h);
      recordAudit(app, tx, {
        userId,
        actor: 'user',
        action: 'permission.denied',
        targetType: 'oauth_client',
        targetId: out.client.id,
        details: { request_id: out.row.id, scopes: out.row.scopes, mute_24h: body.mute_24h },
      });
      return out;
    });
    return permissionRequestView(app, row, client);
  },

  'GET /api/permissions/overview': (_i, req) => {
    uid(req);
    return permissionsOverview(req.app, uid(req), DEFAULT_OAUTH_SCOPES);
  },
} satisfies Partial<Handlers>;
