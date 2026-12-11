// RFC 9457 problem details with stable UPPER_SNAKE codes (ADR-0001). The server throws AppError and
// serialises `toProblem()`; the API client turns problem+json bodies back into AppError.
import { z } from 'zod';

/** Every code with its HTTP status and a stable, generic title. Add codes; never change one's meaning. */
export const ERRORS = {
  BAD_REQUEST: [400, 'The request could not be read.'],
  UNAUTHENTICATED: [401, 'Log in to continue.'],
  AUTH_FAILED: [401, 'The passphrase was not accepted.'],
  SETUP_CODE_INVALID: [401, 'The setup code was not accepted.'],
  CSRF_FAILED: [403, 'The request failed the cross-site request check.'],
  // MU accounts and roles (docs/handoffs/mu-contracts.md section 4).
  ADMIN_ONLY: [403, 'Only an administrator of this instance can do this.'],
  STEP_UP_REQUIRED: [403, 'Enter your passphrase again to confirm this change.'],
  COMPUTE_DISABLED: [403, 'Server-side compute is switched off here.'],
  NOT_FOUND: [404, 'Not found.'],
  // One answer for an unknown, used, expired or withdrawn invitation or reset link: nothing tells them apart (T2).
  INVITE_INVALID: [404, 'This link is not valid.'],
  METHOD_NOT_ALLOWED: [405, 'This method is not allowed here.'],
  SETUP_REQUIRED: [409, 'Set up Seshatlas first.'],
  SETUP_ALREADY_DONE: [409, 'Seshatlas is already set up.'],
  REVISION_CONFLICT: [409, 'The reading changed since you loaded it.'],
  READING_NOT_DELETED: [409, 'Move the reading to the trash before purging it.'],
  INTERPRETATION_IMMUTABLE: [
    409,
    'A pasted or received interpretation keeps its text as received.',
  ],
  PACK_CONFLICT: [409, 'Another pack with this id is installed; choose replace or rename.'],
  PACK_ALREADY_INSTALLED: [409, 'This pack version is already installed.'],
  CONSENT_REQUIRED: [409, 'An entity in this export has not consented to LLM export.'],
  ENTITY_NOT_DELETED: [409, 'Move the entity to the trash before purging it.'],
  ENTITY_IN_USE: [
    409,
    'The entity is the querent or reader of readings; change or purge those readings first.',
  ],
  PSEUDONYM_TAKEN: [409, 'Another entity already uses this pseudonym.'],
  IMPORT_BUSY: [409, 'Another import is running on this server; try again in a minute.'],
  OAUTH_REQUEST_CLOSED: [409, 'This authorization request has expired or was already decided.'],
  INTERPRETATION_NOT_PENDING: [409, 'This interpretation is not waiting for review.'],
  PERMISSION_REQUEST_CLOSED: [409, 'This permission request was already granted.'],
  APP_FOREIGN_USER: [
    409,
    'This app was set up by another account. Add the app again from your account.',
  ],
  MCP_LOCKED_BY_OPERATOR: [
    409,
    'The server operator set SESHATLAS_MCP_ENABLED; it cannot be changed here.',
  ],
  JOB_RUNNING: [409, 'A backup is already running; wait for it to finish.'],
  ADOPT_REPLACES_DOCUMENTED: [
    409,
    "This person's birth data is documented. Confirm the replacement by typing.",
  ],
  SESSION_CURRENT: [409, 'This is the session you are using; log out instead.'],
  LAST_ADMIN: [409, 'The last active administrator cannot be demoted, disabled or removed.'],
  USERNAME_TAKEN: [409, 'Another account already uses this username.'],
  MAX_USERS_REACHED: [
    409,
    'This server already has as many accounts and open invitations as it allows.',
  ],
  // M9 Professional (docs/handoffs/m9-contracts.md section 3). SESSION_FIELDS_REQUIRED, SESSION_ONLY and
  // DISCLAIMER_DUPLICATE are schema-level rules: they arrive as VALIDATION_FAILED findings, not as codes of their own.
  FIELD_KEY_REQUIRED: [
    409,
    'Set SESHATLAS_FIELD_KEY on the server before saving a client contact; it is never stored in plain text.',
  ],
  CLIENT_DATA_PRESENT: [
    409,
    'This person still has client details. Clear them (send client: null) before removing the client flag.',
  ],
  CONSENT_TEXT_UNCHANGED: [409, 'This is the same text as the newest consent text.'],
  NOT_A_CLIENT: [409, 'This is only for people marked as clients.'],
  PAYLOAD_TOO_LARGE: [413, 'The upload is too large.'],
  // MU.5: `GET /api/me/export` builds the zip in memory; over the cap the operator exports it with `seshatctl users export`.
  EXPORT_TOO_LARGE: [
    413,
    'Your photos are too large for one download. Ask whoever runs this server to export your data with seshatctl.',
  ],
  // MU.5b: an account over its storage limit (413, like PAYLOAD_TOO_LARGE) and a data directory short of free disk (507).
  QUOTA_EXCEEDED: [
    413,
    'This photo would take you over your storage limit. Delete a photo or ask whoever runs this server for more room.',
  ],
  UNSUPPORTED_MEDIA_TYPE: [415, 'This file type is not supported.'],
  VALIDATION_FAILED: [422, 'The request did not pass validation.'],
  READING_INVALID: [422, 'The reading does not fit its method, deck or spread.'],
  REFERENCE_INVALID: [422, 'A referenced record does not exist or belongs to another record.'],
  PURGE_CONFIRMATION_MISMATCH: [422, 'The confirmation text does not match.'],
  // ET.1: a placeholder name that another entry of the transfer file already has (ADR-0117).
  PLACEHOLDER_NAME_TAKEN: [422, 'Another entry in this file already has this name.'],
  // ET.2: the import half of an entity transfer (ADR-0117).
  TRANSFER_INVALID: [422, 'This is not a valid entity transfer file.'],
  TRANSFER_BLOCKED: [
    422,
    'The import cannot go ahead until the issues the dry run lists are settled.',
  ],
  USERNAME_INVALID: [
    422,
    'A username has 3 to 32 characters: a to z, 0 to 9, dot, dash and underscore.',
  ],
  CLIENT_REQUIRED: [422, 'Client details can only be saved for a person marked as a client.'],
  // MM.7.1: `property` facts on an entity of another type (SPEC 5.9). FACING_INVALID and PERIOD_INVALID are findings of VALIDATION_FAILED.
  PROPERTY_NOT_ALLOWED: [422, 'Property facts can only be saved for an entity of type property.'],
  SESSION_CLIENT_REQUIRED: [422, 'A session needs a client as its querent.'],
  CONSENT_TEXT_REQUIRED: [
    422,
    'Choose the consent text version and how the consent was given to record this consent.',
  ],
  REPORT_NOT_SESSION: [422, 'Reports are made for sessions only.'],
  REPORT_NOTHING_SELECTED: [
    422,
    'The report would be empty: add a summary or tick an interpretation.',
  ],
  INTERPRETATION_NOT_ACCEPTED: [
    422,
    'Only accepted interpretations of this reading can go into a report.',
  ],
  PACK_INVALID: [422, 'The pack did not pass validation.'],
  // CP phase 3 (ADR-0134). DIAGRAM_PACK_UNKNOWN: a picture of a diagram pack was asked for and the pack cannot draw it; the `detail` is one
  // word, the reason (`not_installed`, `disabled`, `invalid`, `incompatible`), and nothing else. DIAGRAM_ACK_REQUIRED: a diagram pack is
  // imported without the acknowledgement of the sentence that the importer has the right to use and store it.
  DIAGRAM_PACK_UNKNOWN: [422, 'The diagram pack for this picture is not available.'],
  DIAGRAM_ACK_REQUIRED: [
    422,
    'Confirm that you have the right to use and store this diagram pack before importing it.',
  ],
  COMPUTE_TOO_LARGE: [
    422,
    'This search is too large for the server. Narrow it or run it in your browser.',
  ],
  RATE_LIMITED: [429, 'Too many attempts. Wait a moment and try again.'],
  COMPUTE_BUSY: [429, 'The server is busy with another search. Try again in a moment.'],
  INTERNAL: [500, 'Something went wrong on the server.'],
  BACKUP_FAILED: [500, 'The backup could not be written.'],
  NOT_IMPLEMENTED: [501, 'This is not implemented yet.'],
  // The connection to the database was lost at the instant of COMMIT, or after a write outside a transaction was sent (ADR-0155): the
  // change may be saved or not. No Retry-After: a blind retry of a write could save it twice, so a client looks first.
  OUTCOME_UNKNOWN: [
    503,
    'The connection to the database was lost while saving. The change may or may not have been saved: check before you try again.',
  ],
  DISK_LOW: [
    507,
    'This server is almost out of disk space. Try again later or tell whoever runs it.',
  ],
  // Raised by the API client, never sent by the server.
  RESPONSE_INVALID: [502, 'The server sent a response this app does not understand.'],
  NETWORK_ERROR: [503, 'The server could not be reached.'],
  SERVICE_UNAVAILABLE: [503, 'The server is not ready yet.'],
} as const satisfies Record<string, readonly [number, string]>;

export type ErrorCode = keyof typeof ERRORS;
export const ErrorCode = z.enum(Object.keys(ERRORS) as [ErrorCode, ...ErrorCode[]]);

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

/** One finding inside a problem: a field error, an adapter error or a pack validator issue. */
export const ProblemDetail = z.object({
  /** UPPER_SNAKE: a Zod issue code (`INVALID_TYPE`), a domain rule (`POSITION_KEY_REQUIRED`) or a pack issue code. */
  code: z.string(),
  detail: z.string(),
  /** RFC 6901 pointer prefixed by the request part: `/body/placements/0/role`, `/query/limit`. */
  pointer: z.string().optional(),
  /** Pack issues: file inside the pack and position. */
  file: z.string().optional(),
  line: z.int().optional(),
  column: z.int().optional(),
  hint: z.string().optional(),
});
export type ProblemDetail = z.infer<typeof ProblemDetail>;

export const Problem = z.object({
  type: z.string(),
  title: z.string(),
  status: z.int().min(400).max(599),
  code: ErrorCode,
  detail: z.string().optional(),
  instance: z.string().optional(),
  errors: z.array(ProblemDetail).optional(),
});
export type Problem = z.infer<typeof Problem>;

export function problemType(code: ErrorCode): string {
  return `https://seshatlas.local/problems/${code.toLowerCase().replaceAll('_', '-')}`;
}

export interface AppErrorOptions {
  detail?: string | undefined;
  errors?: readonly ProblemDetail[] | undefined;
  cause?: unknown;
}

export class AppError extends Error {
  override readonly name = 'AppError';
  readonly code: ErrorCode;
  readonly status: number;
  readonly detail: string | undefined;
  readonly errors: readonly ProblemDetail[];

  constructor(code: ErrorCode, options: AppErrorOptions = {}) {
    const [status, title] = ERRORS[code];
    super(
      options.detail ?? title,
      options.cause === undefined ? undefined : { cause: options.cause },
    );
    this.code = code;
    this.status = status;
    this.detail = options.detail;
    this.errors = options.errors ?? [];
  }

  /** The response body. `detail` is for developers; the UI shows text for `code` in the user's locale. */
  toProblem(): Problem {
    const p: Problem = {
      type: problemType(this.code),
      title: ERRORS[this.code][1],
      status: this.status,
      code: this.code,
    };
    if (this.detail !== undefined) p.detail = this.detail;
    if (this.errors.length) p.errors = [...this.errors];
    return p;
  }

  static fromProblem(problem: Problem): AppError {
    return new AppError(problem.code, { detail: problem.detail, errors: problem.errors });
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export type RequestPart = 'params' | 'query' | 'body' | 'response';

function pointer(part: RequestPart, path: readonly PropertyKey[]): string {
  const segments = path.map((s) => String(s).replaceAll('~', '~0').replaceAll('/', '~1'));
  return `/${[part, ...segments].join('/')}`;
}

/**
 * A Zod failure as VALIDATION_FAILED (or RESPONSE_INVALID for a response). Domain refinements put their
 * code in `params.code`; other issues use Zod's code in UPPER_SNAKE.
 */
export function appErrorFromZod(error: z.ZodError, part: RequestPart): AppError {
  const errors = error.issues.map((issue) => {
    const custom = issue.code === 'custom' ? issue.params?.code : undefined;
    return {
      code: typeof custom === 'string' ? custom : issue.code.toUpperCase(),
      detail: issue.message,
      pointer: pointer(part, issue.path),
    };
  });
  return part === 'response'
    ? new AppError('RESPONSE_INVALID', { errors, cause: error })
    : new AppError('VALIDATION_FAILED', { errors });
}
