// MRE routes (docs/handoffs/mre-contracts.md section 6, ADR-0101). Spread into `routes` (routes.ts). Every route is a cookie
// session route: a bearer token (MCP or OAuth) never reaches any of them, so an agent cannot read or write a case (P10).
// The shapes are in `rectify/api.ts` and `rectify/types.ts`; nothing here invents one.
import {
  AdoptBody,
  AdoptResult,
  AdoptUndoResult,
  AnswerParams,
  CaseListQuery,
  CasePage,
  CaseParams,
  CasePurgeBody,
  CasePurgeResult,
  CaseRevisionList,
  CaseRevisionParams,
  CaseRevisionSummary,
  CaseRevisionView,
  CaseView,
  CreateCase,
  DeriveRequest,
  DeriveResponse,
  EstimateQuery,
  JobParams,
  JobView,
  PackQuery,
  PatchCase,
  PutSummaryBody,
  PutSummaryResult,
  RectifyCapabilities,
  RectifyPackView,
  SaveVersionBody,
  SoftDeleteState,
  TzSegmentsQuery,
  TzSegmentsView,
} from '../rectify/api.js';
import { Estimate } from '../rectify/types.js';

const read = { auth: 'session', csrf: false } as const;
const write = { auth: 'session', csrf: true } as const;

export const rectifyRoutes = {
  'GET /api/rectify/capabilities': {
    summary:
      'What the runners provide here and whether server-side compute is on (the operator switch AND the person switch).',
    ...read,
    response: RectifyCapabilities,
  },

  // Cases
  'GET /api/rectify/cases': {
    summary: 'The cases, newest change first. `deleted=only` lists the trash.',
    ...read,
    query: CaseListQuery,
    response: CasePage,
  },
  'POST /api/rectify/cases': {
    summary:
      'Start a case. Only the title is required; settings default, answers are empty, the active rectification pack is recorded.',
    ...write,
    body: CreateCase,
    response: CaseView,
    status: 201,
    errors: ['REFERENCE_INVALID'],
  },
  'GET /api/rectify/cases/:id': {
    summary: 'One case with its answers and settings. Never writes.',
    ...read,
    params: CaseParams,
    response: CaseView,
  },
  'PATCH /api/rectify/cases/:id': {
    summary:
      'Autosave. Answers merge by key (the replaced answer moves into a five-deep history), settings replace the group. Last write wins per answer.',
    ...write,
    params: CaseParams,
    body: PatchCase,
    response: CaseView,
    errors: ['REFERENCE_INVALID'],
  },
  'POST /api/rectify/cases/:id/answers/:key/undo': {
    summary: 'Put back the previous state of one answer (a second undo goes further back).',
    ...write,
    params: AnswerParams,
    response: CaseView,
  },
  'DELETE /api/rectify/cases/:id': {
    summary: 'Move the case to the trash.',
    ...write,
    params: CaseParams,
    response: SoftDeleteState,
  },
  'POST /api/rectify/cases/:id/restore': {
    summary: 'Take the case out of the trash.',
    ...write,
    params: CaseParams,
    response: SoftDeleteState,
  },
  'POST /api/rectify/cases/:id/purge': {
    summary:
      'Delete a trashed case and its saved versions for good. Needs the short id typed as confirmation; leaves a tombstone.',
    ...write,
    params: CaseParams,
    body: CasePurgeBody,
    response: CasePurgeResult,
    errors: ['PURGE_CONFIRMATION_MISMATCH'],
  },

  // Saved versions
  'GET /api/rectify/cases/:id/revisions': {
    summary: 'The saved versions of a case, newest first (no content).',
    ...read,
    params: CaseParams,
    response: CaseRevisionList,
  },
  'POST /api/rectify/cases/:id/revisions': {
    summary: 'Save a version now (manual, or when the person leaves the case).',
    ...write,
    params: CaseParams,
    body: SaveVersionBody,
    response: CaseRevisionSummary,
    status: 201,
  },
  'GET /api/rectify/cases/:id/revisions/:revision': {
    summary: 'One saved version with its snapshot.',
    ...read,
    params: CaseRevisionParams,
    response: CaseRevisionView,
  },
  'POST /api/rectify/cases/:id/revisions/:revision/restore': {
    summary:
      'Replace answers, settings, packs and selection with a saved version. The current state is saved first; the person birth data is never touched.',
    ...write,
    params: CaseRevisionParams,
    response: CaseView,
  },

  // Summary cache written back by the browser
  'PUT /api/rectify/cases/:id/summary': {
    summary:
      'Store the small summary the browser computed (a cache with its input hash). Refused when it is from another engine version.',
    ...write,
    params: CaseParams,
    body: PutSummaryBody,
    response: PutSummaryResult,
  },

  // The pack, the civil-time data
  'GET /api/rectify/pack': {
    summary:
      'The question pack: the one in use for new cases, or the one named by `ref` (a case may have been made with an older one).',
    ...read,
    query: PackQuery,
    response: RectifyPackView,
  },
  'GET /api/rectify/tz-segments': {
    summary:
      'UTC offsets in force for one IANA zone over a date range, from this server (one data set for both runners).',
    ...read,
    access: 'shared',
    query: TzSegmentsQuery,
    response: TzSegmentsView,
  },

  // Server-side derive
  'GET /api/rectify/cases/:id/estimate': {
    summary:
      'The server estimate of a search: a range of milliseconds and the level (auto, run, confirm).',
    ...read,
    params: CaseParams,
    query: EstimateQuery,
    response: Estimate,
    errors: ['COMPUTE_DISABLED'],
  },
  'POST /api/rectify/cases/:id/derive': {
    summary:
      'Run a search on the server: answered now when small, else a job to poll. Refused while server compute is off.',
    ...write,
    params: CaseParams,
    body: DeriveRequest,
    response: DeriveResponse,
    errors: ['COMPUTE_DISABLED', 'COMPUTE_TOO_LARGE', 'COMPUTE_BUSY'],
  },
  'GET /api/rectify/cases/:id/derive/:job': {
    summary: 'State, progress and result of a server search.',
    ...read,
    params: JobParams,
    response: JobView,
  },
  'DELETE /api/rectify/cases/:id/derive/:job': {
    summary: 'Cancel a server search. Nothing was written, so there is nothing to undo.',
    ...write,
    params: JobParams,
    response: JobView,
  },

  // Adopt
  'POST /api/rectify/cases/:id/adopt': {
    summary:
      'Write a chosen time inside a candidate window to the person birth data as an approximate, provenance-marked value. The previous value is kept for Restore.',
    ...write,
    params: CaseParams,
    body: AdoptBody,
    response: AdoptResult,
    errors: ['ADOPT_REPLACES_DOCUMENTED', 'REFERENCE_INVALID'],
  },
  'POST /api/rectify/cases/:id/adopt/undo': {
    summary: 'Put back the birth data that was there before the last adopt, and reopen the case.',
    ...write,
    params: CaseParams,
    response: AdoptUndoResult,
  },
} as const;
