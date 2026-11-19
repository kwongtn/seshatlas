// People, invitations and reset links (MU.2, ADR-0116). The list holds metadata only (P7): never a reading, an entity, a tag, an
// app or an audit line of anybody.
import { z } from 'zod';
import { IanaTz, Timestamp } from '../../domain/common.js';
import { AccountStatus } from '../../domain/people.js';
import { UiLocale } from '../../domain/settings.js';
import { Id } from '../../ids.js';
import { Passphrase, Role } from './session.js';

export const Person = z.object({
  id: Id,
  username: z.string().nullable(),
  display_name: z.string(),
  role: Role,
  status: AccountStatus,
  created_at: Timestamp,
  last_login_ms: z.int().min(0).nullable(),
  /** Sessions that are still valid. */
  sessions: z.int().min(0),
  attachment_bytes: z.int().min(0),
  /** The attachment bytes this account may hold (its own limit, else the instance default); null = no limit. */
  quota_bytes: z.int().min(1).nullable(),
  /** The caller's own row. */
  you: z.boolean(),
});
export type Person = z.infer<typeof Person>;

export const PeopleList = z.object({
  items: z.array(Person),
  /** `SESHATLAS_MAX_USERS`: 1 means the feature is off and nobody can be invited. */
  max_users: z.int().min(1),
  open_invites: z.int().min(0),
});
export type PeopleList = z.infer<typeof PeopleList>;

// ---- invitations ----

export const InviteStatus = z.enum(['open', 'used', 'expired', 'revoked']);
export type InviteStatus = z.infer<typeof InviteStatus>;

export const InviteView = z.object({
  id: Id,
  role: Role,
  created_at: Timestamp,
  expires_at: Timestamp,
  status: InviteStatus,
});
export type InviteView = z.infer<typeof InviteView>;

export const InviteList = z.object({ items: z.array(InviteView) });

/** An invitation for an administrator needs the admin's own passphrase again (step-up). */
export const CreateInvite = z.strictObject({
  role: Role,
  passphrase: z.string().min(1).max(2048).optional(),
});
export type CreateInvite = z.input<typeof CreateInvite>;

/** The only answer that ever holds the token: the link is shown once and cannot be read again. */
export const InviteCreated = InviteView.extend({
  token: z.string(),
  link: z.string(),
});
export type InviteCreated = z.infer<typeof InviteCreated>;

export const InviteRevoked = z.object({ id: Id });

/**
 * `POST /api/invites/accept` (public). The username is only looked at once the token is known to be good, so its rule is not
 * enforced here: a bad token never learns whether a name is free or well formed.
 */
export const AcceptInviteBody = z.strictObject({
  token: z.string().min(1).max(512),
  username: z.string().max(64),
  display_name: z.string().trim().min(1).max(100),
  passphrase: Passphrase,
  tz: IanaTz.optional(),
  ui_locale: UiLocale.optional(),
});
export type AcceptInviteBody = z.input<typeof AcceptInviteBody>;

// ---- reset links ----

/** An administrator's reset link takes over an account, so it asks for the administrator's passphrase again (MU.6b). */
export const ResetLinkBody = z.strictObject({
  passphrase: z.string().min(1).max(2048).optional(),
});
export type ResetLinkBody = z.input<typeof ResetLinkBody>;

export const ResetLink = z.object({
  token: z.string(),
  link: z.string(),
  expires_at: Timestamp,
});
export type ResetLink = z.infer<typeof ResetLink>;

export const AcceptResetBody = z.strictObject({
  token: z.string().min(1).max(512),
  passphrase: Passphrase,
});
export type AcceptResetBody = z.input<typeof AcceptResetBody>;

export const ResetNoticeDismissed = z.object({ dismissed: z.literal(true) });

// ---- changing an account ----

/** A role change needs the admin's passphrase; a status change does not. */
export const PatchPerson = z
  .strictObject({
    role: Role.optional(),
    status: AccountStatus.optional(),
    /** MU.5b: the attachment bytes this account may hold; `null` returns it to the instance default. */
    quota_bytes: z.int().min(1).nullable().optional(),
    passphrase: z.string().min(1).max(2048).optional(),
  })
  .refine((b) => b.role !== undefined || b.status !== undefined || b.quota_bytes !== undefined, {
    message: 'Send a role, a status, a quota or any of them',
  });
export type PatchPerson = z.input<typeof PatchPerson>;

/** Removing a disabled account for good: the admin's passphrase and the account's username typed again. */
export const RemovePerson = z.strictObject({
  passphrase: z.string().min(1).max(2048),
  confirm: z.string().max(64),
});
export type RemovePerson = z.input<typeof RemovePerson>;
