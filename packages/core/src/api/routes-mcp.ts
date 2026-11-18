// M4 routes (SPEC §8.6, §11, ADR-0021). Spread into `routes` (routes.ts). Every route is a cookie
// session route: a bearer token (MCP or OAuth) never reaches any of them, so an agent cannot accept,
// reject or edit what it wrote (P10, SPEC §15).
import { z } from 'zod';
import { Id } from '../ids.js';
import { CreatedInterpretation } from './views/llm.js';
import {
  AcceptBody,
  AuditPage,
  AuditQuery,
  ConnectedApp,
  ConnectedAppId,
  CreateLocalToken,
  DeletedApp,
  DenyPermissionBody,
  GrantPermissionBody,
  GrantPermissionResult,
  LocalTokenResult,
  McpStatus,
  OAuthDecisionBody,
  OAuthDecisionResult,
  OAuthRequestView,
  PatchConnectedApp,
  PendingCount,
  PendingPage,
  PendingQuery,
  PermissionRequestCount,
  PermissionRequestList,
  PermissionRequestQuery,
  PermissionRequestView,
  PermissionsOverview,
  RejectedState,
  ReleasedRequest,
  SetMcpEnabled,
} from './views/mcp.js';

const ById = z.strictObject({ id: Id });
const read = { auth: 'session', csrf: false } as const;
const write = { auth: 'session', csrf: true } as const;

export const mcpRoutes = {
  'GET /api/mcp/status': {
    summary:
      'Is MCP on, the endpoint URL, whether hosted connectors can reach it, the scopes it can grant.',
    ...read,
    response: McpStatus,
  },

  'PUT /api/mcp/enabled': {
    summary:
      "The instance switch (an administrator's): MCP and OAuth answer on this server at all. Off by default. Read per request, audited. 409 while the operator set SESHATLAS_MCP_ENABLED. On an instance with one account it moves that account's own switch too.",
    ...write,
    access: 'admin',
    body: SetMcpEnabled,
    response: McpStatus,
    errors: ['ADMIN_ONLY', 'MCP_LOCKED_BY_OPERATOR'],
  },

  'PUT /api/me/mcp': {
    summary:
      'Switch MCP on or off for your own account (off by default). It counts only while the instance switch is on. Read per request, audited. 409 while the operator set SESHATLAS_MCP_ENABLED.',
    ...write,
    body: SetMcpEnabled,
    response: McpStatus,
    errors: ['MCP_LOCKED_BY_OPERATOR'],
  },

  // Connected apps
  'GET /api/connected-apps': {
    summary:
      'Your MCP clients (OAuth apps and local tokens), newest first. An app nobody has approved yet is shown only on its consent page.',
    ...read,
    response: z.array(ConnectedApp),
  },
  'GET /api/connected-apps/:id': {
    summary: 'One connected app.',
    ...read,
    params: ConnectedAppId,
    response: ConnectedApp,
  },
  'PATCH /api/connected-apps/:id': {
    summary:
      'Change scopes (the whole list, or add_scopes / remove_scopes for one change on what the app holds now), redaction profile, client-entity visibility or rate limit. Takes effect on the next call.',
    ...write,
    params: ConnectedAppId,
    body: PatchConnectedApp,
    response: ConnectedApp,
  },
  'POST /api/connected-apps/:id/revoke': {
    summary: 'Revoke the app: its access and refresh tokens stop working at once.',
    ...write,
    params: ConnectedAppId,
    response: ConnectedApp,
  },
  'DELETE /api/connected-apps/:id': {
    summary: 'Delete the app and its tokens. Its past audit events and exports stay.',
    ...write,
    params: ConnectedAppId,
    response: DeletedApp,
  },
  'POST /api/connected-apps/local-tokens': {
    summary:
      'Create a personal access token for the local stdio bridge (`seshatlas-mcp`). Shown once, stored hashed.',
    ...write,
    body: CreateLocalToken,
    response: LocalTokenResult,
    status: 201,
  },

  // OAuth consent (the SPA route /oauth/consent?request=<id>)
  'GET /api/oauth/requests/:id': {
    summary:
      'What an app is asking for, built from server data; the redaction profile that would apply.',
    ...read,
    params: z.strictObject({ id: z.string().min(8).max(100) }),
    response: OAuthRequestView,
    errors: ['OAUTH_REQUEST_CLOSED', 'APP_FOREIGN_USER'],
  },
  'POST /api/oauth/requests/:id/decision': {
    summary:
      'Approve (choosing scopes, redaction profile, client visibility) or deny. Approving a first-time app approves the app.',
    ...write,
    params: z.strictObject({ id: z.string().min(8).max(100) }),
    body: OAuthDecisionBody,
    response: OAuthDecisionResult,
    errors: ['OAUTH_REQUEST_CLOSED', 'APP_FOREIGN_USER'],
  },
  'POST /api/oauth/requests/:id/release': {
    summary:
      'Give up a request this account opened, so the account the person switches to can open it. A request nobody opened, or someone else did, answers like an unknown one.',
    ...write,
    params: z.strictObject({ id: z.string().min(8).max(100) }),
    response: ReleasedRequest,
  },

  // Pending queue
  'GET /api/pending': {
    summary: 'Interpretations agents delivered, waiting for you. Not on record until accepted.',
    ...read,
    query: PendingQuery,
    response: PendingPage,
  },
  'GET /api/pending/count': {
    summary: 'How many interpretations are waiting (the badge).',
    ...read,
    response: PendingCount,
  },
  'POST /api/interpretations/:id/accept': {
    summary:
      'Accept a pending interpretation, optionally with edited text. Creates its predictions and check-ins now.',
    ...write,
    params: ById,
    body: AcceptBody,
    response: CreatedInterpretation,
    errors: ['INTERPRETATION_NOT_PENDING'],
  },
  'POST /api/interpretations/:id/reject': {
    summary:
      'Reject a pending interpretation. It is kept for the audit log and shown nowhere else.',
    ...write,
    params: ById,
    response: RejectedState,
    errors: ['INTERPRETATION_NOT_PENDING'],
  },

  // Permission requests (an approved app was refused for lack of a scope) and the overview
  'GET /api/permission-requests': {
    summary:
      'Apps that were refused for lack of a permission and wait for you (pending), or every recent request (all). Session only: an app cannot see its own.',
    ...read,
    query: PermissionRequestQuery,
    response: PermissionRequestList,
  },
  'GET /api/permission-requests/count': {
    summary: 'How many permission requests wait for you (the badge).',
    ...read,
    response: PermissionRequestCount,
  },
  'POST /api/permission-requests/:id/grant': {
    summary:
      'Add scopes to the app (the ones it needed, fewer, or others you pick; powerful ones only when named). The token it already holds works on its next call.',
    ...write,
    params: ById,
    body: GrantPermissionBody,
    response: GrantPermissionResult,
    errors: ['PERMISSION_REQUEST_CLOSED'],
  },
  'POST /api/permission-requests/:id/deny': {
    summary:
      'Keep refusing. With mute_24h the app is still refused but nothing is queued for 24 hours.',
    ...write,
    params: ById,
    body: DenyPermissionBody,
    response: PermissionRequestView,
    errors: ['PERMISSION_REQUEST_CLOSED'],
  },
  'GET /api/permissions/overview': {
    summary:
      'Every approved app against the scope catalogue: granted, asked for, pending or denied requests, last use and call count.',
    ...read,
    response: PermissionsOverview,
  },

  // Audit
  'GET /api/audit-events': {
    summary: 'The audit log, newest first: what each client read or wrote (no content).',
    ...read,
    query: AuditQuery,
    response: AuditPage,
  },
} as const;
