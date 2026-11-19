// People routes (MU.2, docs/handoffs/mu-contracts.md sections 3.5, 3.6 and 4, ADR-0116). Spread into `routes` (routes.ts).
// Every route with `access: 'admin'` answers 403 ADMIN_ONLY to a member before its handler runs. They read metadata only: there is
// no route here, and none anywhere else, that reads another account's content.
import { z } from 'zod';
import { Id } from '../ids.js';
import {
  AcceptInviteBody,
  AcceptResetBody,
  CreateInvite,
  InviteCreated,
  InviteList,
  InviteRevoked,
  PatchPerson,
  PeopleList,
  Person,
  RemovePerson,
  ResetLink,
  ResetLinkBody,
  ResetNoticeDismissed,
} from './views/people.js';
import { SessionInfo } from './views/session.js';

const ById = z.strictObject({ id: Id });
const admin = { auth: 'session', access: 'admin', csrf: false } as const;
const adminWrite = { auth: 'session', access: 'admin', csrf: true } as const;

export const peopleRoutes = {
  'GET /api/people': {
    summary:
      'The accounts of this instance, as metadata only: username, display name, role, status, created, last login, sessions, attachment bytes, quota. Never a reading, an entity, a tag, an app or an audit line. With `SESHATLAS_MAX_USERS=1` it lists the one administrator.',
    ...admin,
    response: PeopleList,
    errors: ['ADMIN_ONLY'],
  },
  'POST /api/people/invites': {
    summary:
      'Invite a person: a link for one use that lives 72 hours. The token is in the answer once, in the link fragment, and is stored only as a SHA-256. An invitation for an administrator needs `passphrase` (the caller own). At most 10 are open; accounts plus open invitations never exceed `SESHATLAS_MAX_USERS`.',
    ...adminWrite,
    body: CreateInvite,
    response: InviteCreated,
    status: 201,
    errors: ['ADMIN_ONLY', 'STEP_UP_REQUIRED', 'AUTH_FAILED', 'MAX_USERS_REACHED', 'RATE_LIMITED'],
  },
  'GET /api/people/invites': {
    summary:
      'Recent invitations: role, created, expires and whether each is open, used, expired or withdrawn. Never the token.',
    ...admin,
    response: InviteList,
    errors: ['ADMIN_ONLY'],
  },
  'DELETE /api/people/invites/:id': {
    summary: 'Withdraw an open invitation: its link stops working at once.',
    ...adminWrite,
    params: ById,
    response: InviteRevoked,
    errors: ['ADMIN_ONLY'],
  },
  'POST /api/invites/accept': {
    summary:
      'Accept an invitation: choose a username, a name and a passphrase. Every failure of the token (unknown, used, expired, withdrawn) answers the same INVITE_INVALID. The username is checked only once the token is good. Starts the session of the new account.',
    auth: 'public',
    csrf: true,
    body: AcceptInviteBody,
    response: SessionInfo,
    status: 201,
    errors: ['INVITE_INVALID', 'USERNAME_INVALID', 'USERNAME_TAKEN', 'MAX_USERS_REACHED'],
  },
  'PATCH /api/people/:id': {
    summary:
      'Change an account: its role (needs the caller passphrase), its status and/or its storage limit (`quota_bytes`; null = the instance default). The last active administrator cannot be demoted or disabled. Disabling signs the account out everywhere and revokes its connected apps; enabling is refused when accounts plus open invitations would exceed the limit. Each change is written to the audit of the person it concerns.',
    ...adminWrite,
    params: ById,
    body: PatchPerson,
    response: Person,
    errors: [
      'ADMIN_ONLY',
      'STEP_UP_REQUIRED',
      'AUTH_FAILED',
      'LAST_ADMIN',
      'MAX_USERS_REACHED',
      'RATE_LIMITED',
    ],
  },
  'POST /api/people/:id/reset-link': {
    summary:
      'Issue a one-time link (24 hours) that lets the person set a new passphrase. Needs `passphrase` (the caller own), as a role change does: a stolen session alone cannot take an account over. Using it signs the account out everywhere and revokes its connected apps; the person sees it in their audit and is told at the next sign-in. An administrator who opens the link takes the account over: the screen says so.',
    ...adminWrite,
    params: ById,
    body: ResetLinkBody,
    response: ResetLink,
    status: 201,
    errors: ['ADMIN_ONLY', 'STEP_UP_REQUIRED', 'AUTH_FAILED', 'RATE_LIMITED'],
  },
  'POST /api/reset/accept': {
    summary:
      'Use a reset link: set a new passphrase. Every failure of the token answers the same INVITE_INVALID. Revokes every session and connected app of the account, writes an audit line the person sees, and signs in.',
    auth: 'public',
    csrf: true,
    body: AcceptResetBody,
    response: SessionInfo,
    errors: ['INVITE_INVALID'],
  },
  'POST /api/reset/dismiss': {
    summary: 'Dismiss the notice that an administrator reset this passphrase.',
    auth: 'session',
    csrf: true,
    response: ResetNoticeDismissed,
  },
  'DELETE /api/people/:id': {
    summary:
      "Remove a DISABLED account and everything it holds, for good (the second step after disabling). Needs the caller passphrase and the account username typed again. Readings, people, photos, reports, apps, sessions, invitations and audit lines of the account go in one step; a photo another account also holds stays for it; backups keep a copy until they rotate. The caller's own audit gets one `account.purged` line with counts and no name.",
    ...adminWrite,
    params: ById,
    body: RemovePerson,
    response: z.object({ id: Id }),
    errors: [
      'ADMIN_ONLY',
      'STEP_UP_REQUIRED',
      'AUTH_FAILED',
      'LAST_ADMIN',
      'PURGE_CONFIRMATION_MISMATCH',
      'RATE_LIMITED',
    ],
  },
} as const;
