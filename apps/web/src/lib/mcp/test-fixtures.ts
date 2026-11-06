// Test data for the connected-apps screens (tests only): records that pass the real response schemas.
import {
  type AppPermission,
  type AuditEventView,
  type ConnectedApp,
  GRANTABLE_SCOPES,
  type GrantableScope,
  type McpStatus,
  type OAuthRequestView,
  type PendingItem,
  type PermissionRequestView,
  type PermissionsOverview,
  type ScopeInfo,
  type ScopeRisk,
} from '@seshatlas/core';
import { ids } from '../../test/fixtures.js';
import { AT, uid } from '../llm/test-fixtures.svelte.js';

// What the fake server says about each scope (the real catalogue is the server's: `apps/server/src/oauth/scopes.ts`).
const INFO: Record<string, { sensitive: boolean; write: boolean; risk: ScopeRisk }> = {
  'packs:read': { sensitive: false, write: false, risk: 'low' },
  'context:read': { sensitive: false, write: false, risk: 'low' },
  'readings:read': { sensitive: false, write: false, risk: 'medium' },
  'entities:read': { sensitive: false, write: false, risk: 'medium' },
  'stats:read': { sensitive: false, write: false, risk: 'medium' },
  'entities:read_sensitive': { sensitive: true, write: false, risk: 'high' },
  'interpretations:write': { sensitive: true, write: true, risk: 'high' },
};

export const scopeInfos = (scopes: readonly string[] = GRANTABLE_SCOPES): ScopeInfo[] =>
  scopes.map((scope) => ({
    scope: scope as ScopeInfo['scope'],
    label: scope,
    sensitive: INFO[scope]?.sensitive ?? false,
    write: INFO[scope]?.write ?? false,
    risk: INFO[scope]?.risk ?? 'medium',
    description_key: `permission.${scope.replace(':', '.')}`,
  }));

/** What the fake server starts a new app with. Tests read it from the status; none repeats this list. */
export const FAKE_DEFAULTS: GrantableScope[] = ['context:read'];

export function oauthRequest(over: Partial<OAuthRequestView> = {}): OAuthRequestView {
  return {
    id: 'req_0001abcdefgh',
    client_name: 'Claude',
    client_id: 'mcp_claude',
    redirect_uri: 'https://claude.ai/api/mcp/auth_callback',
    redirect_host: 'claude.ai',
    redirect_is_loopback: false,
    first_time: true,
    client_status: 'pending',
    scopes_requested: scopeInfos(),
    scope_source: 'requested',
    // As the server says: a powerful (high-risk) permission the app asked for is never ticked for the owner (ADR-0035).
    scopes_default: GRANTABLE_SCOPES.filter((s) => INFO[s]?.risk !== 'high'),
    scopes_new: [...GRANTABLE_SCOPES],
    scopes_grantable: scopeInfos(),
    redaction_profile_default: 'pseudonymize',
    can_see_clients_default: false,
    rate_limit_per_min: 60,
    current: null,
    resource: 'https://journal.example/mcp',
    expires_at: '2026-10-31T17:58:00+08:00',
    provenance: {
      registered_at: AT,
      approved_at: null,
      last_used_at: null,
      registered_from: '203.0.113.0/24',
      redirect_hosts: ['claude.ai'],
    },
    ...over,
  };
}

export function connectedApp(over: Partial<ConnectedApp> = {}): ConnectedApp {
  return {
    id: 'mcp_claude',
    kind: 'oauth',
    status: 'approved',
    name: 'Claude',
    redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
    redirect_hosts: ['claude.ai'],
    client_uri: null,
    registered_from: '203.0.113.0/24',
    confidential: false,
    scopes: [...GRANTABLE_SCOPES],
    redaction_profile: 'pseudonymize',
    can_see_clients: false,
    rate_limit_per_min: 60,
    created_at: AT,
    approved_at: AT,
    revoked_at: null,
    last_used_at: '2026-10-31T18:30:00+08:00',
    pending_expires_at: null,
    active_tokens: 2,
    pending_interpretations: 0,
    token_expires_at: null,
    ...over,
  };
}

export function mcpStatus(over: Partial<McpStatus> = {}): McpStatus {
  return {
    enabled: true,
    source: 'setting',
    locked_by_operator: false,
    default_scopes: [...FAKE_DEFAULTS],
    oauth_possible: false,
    endpoint_url: 'http://127.0.0.1:8731/mcp',
    oauth_enabled: false,
    oauth_issuer: null,
    oauth_disabled_reason: 'no_https_public_url',
    resource: null,
    scopes: scopeInfos(),
    redirect_allow_patterns: ['http://127.0.0.1:*/*'],
    default_rate_limit_per_min: 60,
    pending_clients: 0,
    ...over,
  };
}

/** One entry per catalogue scope for an app that holds `granted`. */
export function permissions(
  granted: readonly GrantableScope[],
  over: Partial<Record<GrantableScope, Partial<AppPermission>>> = {},
): AppPermission[] {
  return GRANTABLE_SCOPES.map((scope) => ({
    scope,
    risk: INFO[scope]?.risk ?? 'medium',
    granted: granted.includes(scope),
    requested_by_app: granted.includes(scope),
    request: 'none' as const,
    last_used_at: null,
    call_count: 0,
    ...over[scope],
  }));
}

export function permissionRequest(
  over: Partial<PermissionRequestView> = {},
): PermissionRequestView {
  return {
    id: uid('7', 1),
    client: { id: 'mcp_claude', name: 'Claude', kind: 'oauth', status: 'approved' },
    scopes: ['readings:read'],
    risk: 'medium',
    current_scopes: [...FAKE_DEFAULTS],
    tool: 'search_readings',
    status: 'pending',
    count: 3,
    first_seen_at: '2026-10-31T18:00:00+08:00',
    last_seen_at: '2026-10-31T18:30:00+08:00',
    expires_at: '2026-11-07T18:30:00+08:00',
    muted_until: null,
    provenance: {
      registered_at: AT,
      approved_at: AT,
      last_used_at: '2026-10-31T18:30:00+08:00',
      registered_from: '203.0.113.0/24',
      redirect_hosts: ['claude.ai'],
    },
    ...over,
  };
}

export function overview(over: Partial<PermissionsOverview> = {}): PermissionsOverview {
  return {
    catalogue: scopeInfos(),
    default_scopes: [...FAKE_DEFAULTS],
    apps: [
      {
        id: 'mcp_claude',
        name: 'Claude',
        kind: 'oauth',
        status: 'approved',
        permissions: permissions([...FAKE_DEFAULTS, 'readings:read']),
        pending_requests: 0,
      },
    ],
    ...over,
  };
}

export function pendingItem(n = 1, over: Partial<PendingItem> = {}): PendingItem {
  return {
    id: uid('8', n),
    reading: {
      id: ids.reading,
      occurred_at: AT,
      tz: 'Asia/Kuala_Lumpur',
      question: `Question ${n}`,
      revision: 1,
    },
    stale: false,
    reading_revision: 1,
    author: {
      type: 'llm',
      name: 'Claude',
      provider: 'anthropic',
      model: 'claude-fable-5-1',
      client_id: 'mcp_claude',
    },
    client: { id: 'mcp_claude', name: 'Claude app', status: 'approved' },
    received_at: '2026-10-31T18:00:00+08:00',
    body_markdown: `The **Moon** asks for patience (${n}).`,
    structured: null,
    trailer_error: null,
    language: 'en',
    predictions: [],
    invented_cards: [],
    warnings: [],
    ...over,
  };
}

export function auditEvent(n: number, over: Partial<AuditEventView> = {}): AuditEventView {
  return {
    id: uid('9', n),
    actor: 'mcp:mcp_claude',
    action: 'mcp.tool_call',
    target_type: 'reading',
    target_id: ids.reading,
    details: { tool: 'get_reading', result: 'ok' },
    created_at: '2026-10-31T18:00:00+08:00',
    ...over,
  };
}
