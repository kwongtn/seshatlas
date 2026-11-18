// M4: MCP clients, OAuth consent, the pending queue and the audit log (SPEC §8.6, §11, ADR-0021).
// The wire protocol routes (`/mcp`, `/oauth/*`, `/.well-known/*`) are not part of this contract; these
// are the session-authenticated routes the web app uses.
import { z } from 'zod';
import { Timestamp } from '../../domain/common.js';
import { RedactionProfile } from '../../domain/export.js';
import { Author } from '../../domain/interpretation.js';
import { Horizon } from '../../domain/prediction.js';
import { Trailer } from '../../domain/trailer.js';
import { Id } from '../../ids.js';

/** SPEC §11.2. `readings:write` and `followups:write` belong to v2 tools and are never granted in v1. */
export const McpScope = z.enum([
  'readings:read',
  'readings:write',
  'interpretations:write',
  'followups:write',
  'entities:read',
  'entities:read_sensitive',
  'packs:read',
  'context:read',
  'stats:read',
]);
export type McpScope = z.infer<typeof McpScope>;

/** The scopes a v1 server can grant (each unlocks at least one tool). */
export const GRANTABLE_SCOPES = [
  'packs:read',
  'readings:read',
  'entities:read',
  'entities:read_sensitive',
  'context:read',
  'stats:read',
  'interpretations:write',
] as const satisfies readonly McpScope[];
export type GrantableScope = (typeof GRANTABLE_SCOPES)[number];
export const GrantableScope = z.enum(GRANTABLE_SCOPES);

/**
 * What an OAuth authorization request without a `scope` parameter asks for (ADR-0030): moon and lunar-calendar
 * facts for a date, and nothing about the owner's life. `packs:read` is not here because the card meanings it
 * returns include the owner's personal overlay notes. More access is requested step by step (insufficient_scope,
 * permission requests) or granted by the owner.
 */
export const DEFAULT_OAUTH_SCOPES = ['context:read'] as const satisfies readonly GrantableScope[];
/** What a new local token gets (stdio, `seshatctl mcp token`): the same minimal set. The owner ticks more explicitly. */
export const DEFAULT_CLIENT_SCOPES = DEFAULT_OAUTH_SCOPES;
export const DEFAULT_RATE_LIMIT_PER_MIN = 60;

/** low: nothing personal; medium: the owner's journal data; high: birth data, stories, gender, or writes. */
export const ScopeRisk = z.enum(['low', 'medium', 'high']);
export type ScopeRisk = z.infer<typeof ScopeRisk>;

/** Server-generated text for the consent screen; the UI localises by `scope`, `label` is the English fallback. */
export const ScopeInfo = z.object({
  scope: GrantableScope,
  label: z.string(),
  /** Reaches birth data, stories or gender, or writes to the journal. */
  sensitive: z.boolean(),
  write: z.boolean(),
  /** Always present from the server. Optional only so older callers still compile. */
  risk: ScopeRisk.optional(),
  /** Translation key for the short description (`permission.<scope with ':' as '.'>`); `label` is the English text. */
  description_key: z.string().optional(),
});
export type ScopeInfo = z.infer<typeof ScopeInfo>;

export const ClientKind = z.enum(['oauth', 'local']);
export const ClientStatus = z.enum(['pending', 'approved', 'revoked']);
export type ClientStatus = z.infer<typeof ClientStatus>;

const ClientName = z.string().trim().min(1).max(80);

/**
 * Where an app came from and when (ADR-0035), for the consent screen and the permission dialog. Every part is a fact the
 * server recorded about the registration, not something the app said about itself, with one limit: `registered_from` is a
 * coarse network label (IPv4 /24, IPv6 /48, as in the session list), a hint and not proof, because anyone can register an app
 * from anywhere. A full address is never stored.
 */
export const AppProvenance = z.object({
  registered_at: Timestamp,
  approved_at: Timestamp.nullable(),
  last_used_at: Timestamp.nullable(),
  /** Null for apps registered before this was recorded ("unknown") and for local tokens (the owner made those here). */
  registered_from: z.string().nullable(),
  /** Hosts of the redirect URIs the app registered, de-duplicated (empty for a local token). */
  redirect_hosts: z.array(z.string()),
});
export type AppProvenance = z.infer<typeof AppProvenance>;

/** One scope as seen on one app: what it holds, what it asked for, how much it used it. */
export const AppPermission = z.object({
  scope: GrantableScope,
  risk: ScopeRisk,
  /** In the app's grant now: its tokens may use it. */
  granted: z.boolean(),
  /** The app asked for it (at authorization, or by being refused for lack of it), whatever the answer was. */
  requested_by_app: z.boolean(),
  /** A permission request for this scope waits for the owner, or the owner denied one (and it has not expired). */
  request: z.enum(['none', 'pending', 'denied']),
  /** The last successful tool, resource or prompt call that needed it. */
  last_used_at: Timestamp.nullable(),
  call_count: z.int().min(0),
});
export type AppPermission = z.infer<typeof AppPermission>;

/** A connected app (an OAuth client or a local stdio token). Names and URIs are untrusted text. */
export const ConnectedApp = z.object({
  id: z.string(),
  kind: ClientKind,
  status: ClientStatus,
  name: z.string(),
  redirect_uris: z.array(z.string()),
  /** Hosts of the redirect URIs, de-duplicated: show these prominently. */
  redirect_hosts: z.array(z.string()),
  client_uri: z.string().nullable(),
  /** The coarse network the registration came from (a hint, not proof); null when unknown. Always present from the server. */
  registered_from: z.string().nullable().optional(),
  confidential: z.boolean(),
  scopes: z.array(GrantableScope),
  redaction_profile: RedactionProfile,
  can_see_clients: z.boolean(),
  rate_limit_per_min: z.int().min(1).max(6000),
  created_at: Timestamp,
  approved_at: Timestamp.nullable(),
  revoked_at: Timestamp.nullable(),
  last_used_at: Timestamp.nullable(),
  /** Pending clients that are never approved disappear at this time. */
  pending_expires_at: Timestamp.nullable(),
  /** Unexpired, unrevoked access, refresh and personal tokens. */
  active_tokens: z.int().min(0),
  /** Interpretations of this client waiting in the queue. */
  pending_interpretations: z.int().min(0),
  /** `kind: local`: when the token stops working. */
  token_expires_at: Timestamp.nullable(),
  /** One entry per grantable scope, catalogue order. Always present from the server; optional only so older callers compile. */
  permissions: z.array(AppPermission).optional(),
});
export type ConnectedApp = z.infer<typeof ConnectedApp>;

const ScopeDelta = z.array(GrantableScope).min(1).max(GRANTABLE_SCOPES.length);

export const PatchConnectedApp = z
  .strictObject({
    name: ClientName.optional(),
    /** The whole list, as a form the owner has just reviewed shows it. A one-click change uses the two below. */
    scopes: z.array(GrantableScope).min(1).max(GRANTABLE_SCOPES.length).optional(),
    /** Add or take away single permissions without restating the rest: a stale screen cannot undo another change (J1). */
    add_scopes: ScopeDelta.optional(),
    remove_scopes: ScopeDelta.optional(),
    redaction_profile: RedactionProfile.optional(),
    can_see_clients: z.boolean().optional(),
    rate_limit_per_min: z.int().min(1).max(6000).optional(),
  })
  .refine((p) => Object.keys(p).length > 0, {
    message: 'Nothing to change',
    params: { code: 'PATCH_EMPTY' },
  })
  .refine(
    (p) => p.scopes === undefined || (p.add_scopes === undefined && p.remove_scopes === undefined),
    {
      message: 'Send the whole list in scopes, or add_scopes and remove_scopes, not both',
      path: ['scopes'],
    },
  )
  .refine((p) => !p.add_scopes?.some((s) => p.remove_scopes?.includes(s)), {
    message: 'A scope cannot be added and removed at once',
    path: ['remove_scopes'],
  });
export type PatchConnectedApp = z.input<typeof PatchConnectedApp>;

export const CreateLocalToken = z.strictObject({
  name: ClientName.default('Local stdio'),
  scopes: z
    .array(GrantableScope)
    .min(1)
    .max(GRANTABLE_SCOPES.length)
    .default([...DEFAULT_CLIENT_SCOPES]),
  redaction_profile: RedactionProfile.default('pseudonymize'),
  can_see_clients: z.boolean().default(false),
  expires_in_days: z.int().min(1).max(365).default(90),
});
export type CreateLocalToken = z.input<typeof CreateLocalToken>;

/** The token is shown once and never stored. */
export const LocalTokenResult = z.object({ app: ConnectedApp, token: z.string() });
export type LocalTokenResult = z.infer<typeof LocalTokenResult>;

export const ConnectedAppId = z.strictObject({ id: z.string().min(1).max(200) });
export const DeletedApp = z.object({ id: z.string() });

/**
 * `PUT /api/mcp/enabled` (the instance switch, an administrator's) and `PUT /api/me/mcp` (the personal switch, each account's
 * own): ADR-0029, MU.4. Not part of the settings document, so a stale tab cannot flip them.
 */
export const SetMcpEnabled = z.strictObject({ enabled: z.boolean() });
export type SetMcpEnabled = z.input<typeof SetMcpEnabled>;

/** `GET /api/mcp/status`: what the Connected apps screen shows above the list. */
export const McpStatus = z.object({
  /**
   * What the server does for THIS account now: `SESHATLAS_MCP_ENABLED` when the operator set it, else the instance switch
   * and the account's own switch both on. Off by default.
   */
  enabled: z.boolean(),
  /** The instance level (the operator's variable, else the administrator's switch): MCP and OAuth answer on this server at all. */
  instance_enabled: z.boolean().optional(),
  /** This account's own switch as stored (it counts only while the instance level is on and the operator did not decide). */
  personal_enabled: z.boolean().optional(),
  /** Administrators only: this instance has no other active account, so one switch is all there is to show. */
  only_account: z.boolean().optional(),
  /** Who decides: the owner's switch (`PUT /api/mcp/enabled`), or the operator's environment variable. Always present. */
  source: z.enum(['setting', 'operator']).optional(),
  /** The operator's variable is set: the switch cannot be changed (`PUT /api/mcp/enabled` is `409 MCP_LOCKED_BY_OPERATOR`). Always present. */
  locked_by_operator: z.boolean().optional(),
  /** Scopes an authorization request without `scope` receives. Always present. */
  default_scopes: z.array(GrantableScope).optional(),
  /** `<public url>/mcp`, or the URL this request arrived on; null when MCP is off. */
  endpoint_url: z.string().nullable(),
  /** Hosted connectors (claude.ai, ChatGPT) need OAuth over https; false when `SESHATLAS_PUBLIC_URL` is not an https URL. */
  oauth_enabled: z.boolean(),
  /**
   * Hosted connectors could reach this server once MCP is on: an https (or loopback) `SESHATLAS_PUBLIC_URL` is set. Unlike
   * `oauth_enabled` it does not depend on the switch, so the Settings dialog can warn before the owner turns MCP on.
   * Always present from the server; optional only so older callers compile.
   */
  oauth_possible: z.boolean().optional(),
  oauth_issuer: z.string().nullable(),
  /** Why OAuth is off, when it is. */
  oauth_disabled_reason: z.enum(['mcp_disabled', 'no_https_public_url']).nullable(),
  resource: z.string().nullable(),
  scopes: z.array(ScopeInfo),
  /** Redirect URI patterns a new client may register (`*` is the only wildcard). */
  redirect_allow_patterns: z.array(z.string()),
  default_rate_limit_per_min: z.int(),
  pending_clients: z.int().min(0),
});
export type McpStatus = z.infer<typeof McpStatus>;

// ---- Consent ----

/** The redaction profile that WILL apply, with the plain-language consequence. */
export const OAuthRequestView = z.object({
  id: z.string(),
  /** Untrusted: capped and cleaned by the server, shown as plain text only. */
  client_name: z.string(),
  client_id: z.string(),
  /** Where the browser goes next. Show the host prominently. */
  redirect_uri: z.string(),
  redirect_host: z.string(),
  /** The host is loopback: any program on this computer could be listening there. */
  redirect_is_loopback: z.boolean(),
  first_time: z.boolean(),
  client_status: ClientStatus,
  /** What the app asked for (only scopes this server can grant). Without a `scope` parameter: the default set. */
  scopes_requested: z.array(ScopeInfo),
  /** `default`: the app sent no scope, so these are the server's minimal defaults. Always present. */
  scope_source: z.enum(['requested', 'default']).optional(),
  /**
   * What is ticked when the screen opens: the requested ones plus what a returning app already holds, except that a
   * high-risk permission the app asks for and does not hold yet is never ticked for the owner (ADR-0035).
   */
  scopes_default: z.array(GrantableScope),
  /** Requested scopes the app does not hold yet ("this app already has X and is asking for Y": Y). Always present. */
  scopes_new: z.array(GrantableScope).optional(),
  /**
   * The whole catalogue, for "grant more": the owner may tick scopes the app did not ask for (the decision
   * accepts any of these). Always present.
   */
  scopes_grantable: z.array(ScopeInfo).optional(),
  redaction_profile_default: RedactionProfile,
  can_see_clients_default: z.boolean(),
  rate_limit_per_min: z.int(),
  /** Current settings of a returning client, else null. */
  current: z
    .object({
      scopes: z.array(GrantableScope),
      redaction_profile: RedactionProfile,
      can_see_clients: z.boolean(),
    })
    .nullable(),
  resource: z.string(),
  expires_at: Timestamp,
  /** When the app registered, was approved and last used, and the coarse network it registered from. Always present. */
  provenance: AppProvenance.optional(),
});
export type OAuthRequestView = z.infer<typeof OAuthRequestView>;

export const OAuthDecisionBody = z.discriminatedUnion('decision', [
  z.strictObject({
    decision: z.literal('approve'),
    scopes: z.array(GrantableScope).min(1).max(GRANTABLE_SCOPES.length),
    redaction_profile: RedactionProfile,
    can_see_clients: z.boolean(),
  }),
  z.strictObject({ decision: z.literal('deny') }),
]);
export type OAuthDecisionBody = z.input<typeof OAuthDecisionBody>;

/** Navigate the browser here (`window.location.assign`): the app's redirect URI with the code or the error. */
export const OAuthDecisionResult = z.object({ redirect_to: z.string() });
export type OAuthDecisionResult = z.infer<typeof OAuthDecisionResult>;

/** `POST /api/oauth/requests/:id/release`: the account that opened a request gives it up ("Not you? Switch account"). */
export const ReleasedRequest = z.object({ id: z.string() });
export type ReleasedRequest = z.infer<typeof ReleasedRequest>;

// ---- Pending queue (SPEC §8.6) ----

export const PendingPrediction = z.object({
  text: z.string(),
  horizon: Horizon,
  confidence: z.number().nullable(),
  check_in_at: Timestamp,
});

/** An interpretation an agent delivered, waiting for the person. Nothing here is on record yet. */
export const PendingItem = z.object({
  id: Id,
  reading: z.object({
    id: Id,
    occurred_at: Timestamp,
    tz: z.string(),
    question: z.string(),
    revision: z.int(),
  }),
  /** The reading changed after the agent answered it. */
  stale: z.boolean(),
  reading_revision: z.int(),
  author: Author,
  /** The connected app that delivered it; null when it was deleted since. */
  client: z.object({ id: z.string(), name: z.string(), status: ClientStatus }).nullable(),
  received_at: Timestamp,
  body_markdown: z.string(),
  structured: Trailer.nullable(),
  trailer_error: z.string().nullable(),
  language: z.string(),
  /** What accepting would create (no record exists until then). */
  predictions: z.array(PendingPrediction),
  /** Warnings: cards named that are not in the draw. */
  invented_cards: z.array(z.string()),
  warnings: z.array(z.enum(['invented_card', 'trailer_error', 'stale_reading', 'no_trailer'])),
});
export type PendingItem = z.infer<typeof PendingItem>;

export const PendingQuery = z.strictObject({
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  client_id: z.string().max(200).optional(),
});
export const PendingPage = z.object({
  items: z.array(PendingItem),
  next_cursor: z.string().nullable(),
});
export const PendingCount = z.object({ count: z.int().min(0) });

/** Accept as received, or edit first (the text only; the trailer's predictions are what was shown). */
export const AcceptBody = z.strictObject({
  body_markdown: z.string().min(1).max(200_000).optional(),
});
export type AcceptBody = z.input<typeof AcceptBody>;

export const RejectedState = z.object({
  id: Id,
  status: z.literal('rejected'),
  status_changed_at: Timestamp,
});

// ---- Audit log ----

export const AuditEventView = z.object({
  id: Id,
  /** `user`, `system`, `mcp:<client_id>` or `oauth:<client_id>`. */
  actor: z.string(),
  action: z.string(),
  target_type: z.string(),
  target_id: z.string().nullable(),
  /** Metadata only (tool name, result code, counts); never reading text. */
  details: z.record(z.string(), z.unknown()),
  created_at: Timestamp,
});
export type AuditEventView = z.infer<typeof AuditEventView>;

export const AuditQuery = z.strictObject({
  /** Exact actor, or a prefix ending in `:` (`mcp:`). */
  actor: z.string().max(200).optional(),
  action: z.string().max(100).optional(),
  target_type: z.string().max(60).optional(),
  cursor: z.string().max(512).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export const AuditPage = z.object({
  items: z.array(AuditEventView),
  next_cursor: z.string().nullable(),
});

// ---- Permission requests and the overview (decision 12, ADR-0030) ----

export const PermissionRequestStatus = z.enum(['pending', 'granted', 'denied']);
export type PermissionRequestStatus = z.infer<typeof PermissionRequestStatus>;

/**
 * An approved app was refused for lack of a scope. One row per app and set of missing scopes, so a hostile app
 * cannot fill the screen; it expires 7 days after it was last seen.
 */
export const PermissionRequestView = z.object({
  id: Id,
  client: z.object({ id: z.string(), name: z.string(), kind: ClientKind, status: ClientStatus }),
  /** The scopes the refused call needed and the app lacked (sorted). */
  scopes: z.array(GrantableScope).min(1),
  /** The highest risk among them. */
  risk: ScopeRisk,
  /** What the app holds now. */
  current_scopes: z.array(GrantableScope),
  /** The last tool, `resource:<name>` or `prompt:<id>` that was refused (names of this server, never client text). */
  tool: z.string(),
  status: PermissionRequestStatus,
  /** Refused calls seen. */
  count: z.int().min(1),
  first_seen_at: Timestamp,
  last_seen_at: Timestamp,
  expires_at: Timestamp,
  /** Denied with "do not ask again": until then the app is still refused but nothing is queued. */
  muted_until: Timestamp.nullable(),
  /** Where the app came from and when (ADR-0035). Always present from the server. */
  provenance: AppProvenance.optional(),
});
export type PermissionRequestView = z.infer<typeof PermissionRequestView>;

export const PermissionRequestList = z.object({ items: z.array(PermissionRequestView) });
export const PermissionRequestQuery = z.strictObject({
  /** Default `pending`. */
  status: z.enum(['pending', 'all']).default('pending'),
});
export const PermissionRequestCount = z.object({ count: z.int().min(0) });

/**
 * Grant: the scopes to add to the app. Exactly these, no more. Left out, it means the scopes the refused call needed except
 * the high-risk ones (a powerful permission is only ever given when it is named, ADR-0035). Any grantable scope, never fewer than one.
 */
export const GrantPermissionBody = z.strictObject({
  scopes: z.array(GrantableScope).min(1).max(GRANTABLE_SCOPES.length).optional(),
});
export type GrantPermissionBody = z.input<typeof GrantPermissionBody>;
export const GrantPermissionResult = z.object({
  request: PermissionRequestView,
  app: ConnectedApp,
});
export type GrantPermissionResult = z.infer<typeof GrantPermissionResult>;

export const DenyPermissionBody = z.strictObject({
  /** "Do not ask again for 24 h": the app stays refused and nothing is queued until then. */
  mute_24h: z.boolean().default(false),
});
export type DenyPermissionBody = z.input<typeof DenyPermissionBody>;

/** `GET /api/permissions/overview`: every approved app against the whole catalogue. */
export const PermissionsOverview = z.object({
  catalogue: z.array(ScopeInfo),
  default_scopes: z.array(GrantableScope),
  apps: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      kind: ClientKind,
      status: ClientStatus,
      permissions: z.array(AppPermission),
      pending_requests: z.int().min(0),
    }),
  ),
});
export type PermissionsOverview = z.infer<typeof PermissionsOverview>;
