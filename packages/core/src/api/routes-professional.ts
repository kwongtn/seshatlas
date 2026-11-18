// M9 Professional routes (docs/handoffs/m9-contracts.md section 3, ADR-0115). Spread into `routes` (routes.ts). Every
// route is a cookie session route: a bearer token (MCP or OAuth) never reaches any of them, and there is no MCP tool or
// resource for clients, sessions, reports or consent texts (D14). Each spec carries `// M9: scoped by uid` for MU.0's triage.
import { z } from 'zod';
import { CreateConsentText, ReportRequest } from '../domain/professional.js';
import { Id } from '../ids.js';
import {
  ClientAuditPage,
  ClientAuditQuery,
  ConsentTextList,
  ConsentTextView,
  ReportDeleted,
  ReportList,
  ReportView,
  RetentionList,
} from './views/professional.js';

const ById = z.strictObject({ id: Id });
const Binary = z.instanceof(Blob);
const read = { auth: 'session', csrf: false } as const;
const write = { auth: 'session', csrf: true } as const;

export const professionalRoutes = {
  // Consent texts: policy, immutable once written; a new version is a new row (D5)
  // M9: scoped by uid
  'GET /api/consent-texts': {
    summary: 'Every version of the consent text, newest first, body included.',
    ...read,
    response: ConsentTextList,
  },
  // M9: scoped by uid
  'POST /api/consent-texts': {
    summary:
      'Write the next version of the consent text. Earlier versions stay: consent records cite them. The same body as the newest version is refused.',
    ...write,
    body: CreateConsentText,
    response: ConsentTextView,
    status: 201,
    errors: ['CONSENT_TEXT_UNCHANGED'],
  },

  // Reports: a frozen snapshot of a session, printed by the browser (D1, D3)
  // M9: scoped by uid
  'POST /api/readings/:id/reports': {
    summary:
      'Freeze a report of a session: the summary, the accepted interpretations the person ticked, optional follow-ups and fee, the chosen disclaimers. Audit `report.create`.',
    ...write,
    params: ById,
    body: ReportRequest,
    response: ReportView,
    status: 201,
    errors: ['REPORT_NOT_SESSION', 'REPORT_NOTHING_SELECTED', 'INTERPRETATION_NOT_ACCEPTED'],
  },
  // M9: scoped by uid
  'GET /api/readings/:id/reports': {
    summary: 'The reports of a reading, newest first.',
    ...read,
    params: ById,
    response: ReportList,
  },
  // M9: scoped by uid
  'GET /api/reports/:id': {
    summary: 'One report with its frozen snapshot.',
    ...read,
    params: ById,
    response: ReportView,
  },
  // M9: scoped by uid
  'DELETE /api/reports/:id': {
    summary: 'Delete a report for good (the reading is untouched). Audit `report.delete`.',
    ...write,
    params: ById,
    response: ReportDeleted,
  },

  // Retention, subject access and the per-client audit (clients only)
  // M9: scoped by uid
  'GET /api/clients/retention': {
    summary:
      'Clients past their retention policy (`due`) and those due within 60 days (`upcoming`), computed live. Nothing is deleted by itself.',
    ...read,
    response: RetentionList,
  },
  // M9: scoped by uid
  'GET /api/entities/:id/subject-export': {
    summary:
      'Everything held about a client as a zip written for the client (contact decrypted, consent texts cited, readings, reports, photos, audit). Recorded in the audit log.',
    ...read,
    params: ById,
    response: Binary,
    responseType: 'binary',
    errors: ['NOT_A_CLIENT'],
  },
  // M9: scoped by uid
  'GET /api/entities/:id/audit': {
    summary:
      "The client's merged timeline: exports, MCP reads, reports, consent, subject exports, retention. Fixed phrases, never user text; keyset cursor.",
    ...read,
    params: ById,
    query: ClientAuditQuery,
    response: ClientAuditPage,
    errors: ['NOT_A_CLIENT'],
  },
} as const;
