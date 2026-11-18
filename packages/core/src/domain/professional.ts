// M9 Professional (SPEC §13, docs/handoffs/m9-contracts.md sections 2, 3, 5, 6, 8; ADR-0115): the client fields of an
// entity, the fields of a session reading, consent texts and channels, the disclaimers of the settings, the frozen
// report snapshot and the rows of retention and the per-client audit. Storage and write forms live here; the
// response envelopes are in `api/views/professional.ts`. Nothing here composes text: every string is the person's.
import { z } from 'zod';
import { Id } from '../ids.js';
import { Locale, ruleIssue, Timestamp } from './common.js';

/** How a consent was given. Recorded with the version of the consent text it was given against (D7). */
export const ConsentChannel = z.enum(['in_person', 'online', 'email', 'paper', 'other']);
export type ConsentChannel = z.infer<typeof ConsentChannel>;

/** The prefix of a field that `SESHATLAS_FIELD_KEY` encrypted (apps/server/src/auth/field-crypto.ts). */
export const ENCRYPTED_FIELD_PREFIX = 'enc:v1:';

// ---- Clients (the `entities.client` column; valid only while `is_client` is true) ----

const clientText = (max: number) => z.string().trim().min(1).max(max);
const months = z.int().min(1).max(240);

/**
 * `client` on `POST` / `PATCH /api/entities`. Each key that is sent replaces the stored value, `null` clears it,
 * and a key that is not sent keeps it (so a client form that cannot show a locked contact never wipes it). On
 * create a missing key is `null`. `contact` is plaintext on the wire; the server stores it encrypted (D4).
 */
export const ClientWrite = z.strictObject({
  contact: clientText(500).nullable().optional(),
  /** BCP 47 tag of the language the client prefers to be written to. */
  preferred_language: Locale.max(35).nullable().optional(),
  intake_notes: clientText(5000).nullable().optional(),
  referral_source: clientText(200).nullable().optional(),
  /** Months after the last contact when the client is due for review (retention, D11). */
  purge_after_months: months.nullable().optional(),
});
export type ClientWrite = z.input<typeof ClientWrite>;

/** What the `entities.client` column holds. Every key is always present; `contact` is never plaintext. */
export const ClientStored = z.strictObject({
  /** `enc:v1:<base64 iv|ciphertext|tag>`; the mirror and the backup carry this string as it is. */
  contact: z.string().startsWith(ENCRYPTED_FIELD_PREFIX).max(3000).nullable(),
  preferred_language: Locale.max(35).nullable(),
  intake_notes: clientText(5000).nullable(),
  referral_source: clientText(200).nullable(),
  purge_after_months: months.nullable(),
});
export type ClientStored = z.infer<typeof ClientStored>;

/**
 * What the owner sees. `contact` is decrypted; it is `null` with `contact_locked: true` when a contact is stored but
 * the key is missing or wrong (reading never fails).
 */
export const ClientView = z.object({
  contact: z.string().nullable(),
  contact_locked: z.boolean(),
  preferred_language: z.string().nullable(),
  intake_notes: z.string().nullable(),
  referral_source: z.string().nullable(),
  purge_after_months: months.nullable(),
});
export type ClientView = z.infer<typeof ClientView>;

// ---- Sessions (`readings.session`; required and only valid when `kind = 'session'`) ----

export const SessionMode = z.enum(['in_person', 'online', 'email', 'recorded']);
export type SessionMode = z.infer<typeof SessionMode>;

/** A currency amount with at most 2 decimals (D9). */
const Fee = z
  .number()
  .min(0)
  .max(1e9)
  // `toFixed` rounds the exact binary value, so every amount typed with 2 decimals passes (v * 100 drifts past 1e8).
  .refine((v) => Number(v.toFixed(2)) === v, {
    message: 'At most 2 decimals',
    params: { code: 'FEE_PRECISION' },
  });
/** ISO 4217 alphabetic code. */
const Currency = z.string().regex(/^[A-Z]{3}$/, 'Three capital letters (ISO 4217)');

export const SessionFields = z.strictObject({
  duration_min: z.int().min(1).max(1440).nullable().default(null),
  mode: SessionMode,
  fee: Fee.nullable().default(null),
  currency: Currency.nullable().default(null),
  /** The practitioner's booking reference or link (payments and booking are out of scope: a link field only). */
  booking_ref: clientText(500).nullable().default(null),
  /** The one session field a report may show (D13). */
  client_visible_summary: clientText(5000).nullable().default(null),
});
export type SessionFields = z.infer<typeof SessionFields>;

// ---- Consent texts (policy, not personal data: immutable once written, D5) ----

export const ConsentText = z.strictObject({
  id: Id,
  /** 1, 2, ...; a new text is a new version, an old one is never edited or deleted. */
  version: z.int().min(1),
  title: z.string().min(1).max(200),
  body: z.string().min(1).max(20_000),
  /** SHA-256 of `body`, lower-case hex. A consent record cites it. */
  text_hash: z.string().regex(/^[0-9a-f]{64}$/),
  created_at: Timestamp,
});
export type ConsentText = z.infer<typeof ConsentText>;

/** `POST /api/consent-texts`: the next version. */
export const CreateConsentText = z.strictObject({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(20_000),
});
export type CreateConsentText = z.input<typeof CreateConsentText>;

// ---- Settings: the `professional` group ----

export const Disclaimer = z.strictObject({
  /** A stable slug the report snapshots cite. */
  id: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]*$/, 'Lower case letters, digits and hyphens')
    .max(40),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(2000),
  /** Included in every report by default (the report request still names the ones it prints). */
  in_reports: z.boolean(),
});
export type Disclaimer = z.infer<typeof Disclaimer>;

export const ProfessionalSettings = z.strictObject({
  /** The switch. Off: no new screen and no new required field (acceptance 6). */
  enabled: z.boolean().default(false),
  practitioner_name: z.string().trim().min(1).max(200).nullable().default(null),
  disclaimers: z
    .array(Disclaimer)
    .max(10)
    .superRefine((ds, ctx) => {
      const seen = new Set<string>();
      ds.forEach((d, i) => {
        if (seen.has(d.id))
          ruleIssue(ctx, 'DISCLAIMER_DUPLICATE', `Disclaimer id "${d.id}" is used twice`, [
            i,
            'id',
          ]);
        seen.add(d.id);
      });
    })
    .default([]),
});
export type ProfessionalSettings = z.infer<typeof ProfessionalSettings>;

/** What a settings document without the group means. */
export const DEFAULT_PROFESSIONAL: ProfessionalSettings = {
  enabled: false,
  practitioner_name: null,
  disclaimers: [],
};

// ---- Reports (section 5): a frozen snapshot, versioned by `template_version` ----

/** The current print template; a stored report keeps the version it was made with. */
export const REPORT_TEMPLATE_VERSION = 1;

export const ReportPosition = z.strictObject({
  key: z.string(),
  /** The position's label in the report language; null when the spread was not installed (show the key). */
  label: z.string().nullable(),
  card_key: z.string().nullable(),
  /** The orientation key of the placement (`upright`, `reversed`, ...). */
  orientation: z.string(),
  card_name: z.string(),
  /** Set only when the deck's `export_policy.images_in_report` is true (D12). */
  image_ref: z.string().nullable(),
});

export const ReportContent = z.strictObject({
  title: z.string(),
  created_at: Timestamp,
  practitioner_name: z.string().nullable(),
  client: z.strictObject({ name: z.string() }),
  session: z.strictObject({
    occurred_at: Timestamp,
    tz: z.string(),
    duration_min: z.int().nullable(),
    mode: SessionMode,
    /** Only when the request said `include_fee`. */
    fee: z.strictObject({ amount: Fee, currency: Currency.nullable() }).optional(),
  }),
  /** Null for a session that has no spread; the print view then lists the cards it has. */
  spread: z
    .strictObject({ id: z.string(), name: z.string(), positions: z.array(ReportPosition) })
    .nullable(),
  /** `session.client_visible_summary`. */
  summary: z.string().nullable(),
  /** Accepted interpretations the person ticked (P10, D13). */
  interpretations: z.array(
    z.strictObject({ id: Id, body: z.string(), position_key: z.string().nullable() }),
  ),
  /** Present only when the request said `include_followups`. */
  followups: z.array(z.strictObject({ text: z.string() })).optional(),
  disclaimers: z.array(z.strictObject({ id: z.string(), title: z.string(), body: z.string() })),
});
export type ReportContent = z.infer<typeof ReportContent>;

/** `POST /api/readings/:id/reports`. */
export const ReportRequest = z.strictObject({
  interpretation_ids: z.array(Id).max(200).default([]),
  include_followups: z.boolean().default(false),
  include_fee: z.boolean().default(false),
  disclaimer_ids: z.array(Disclaimer.shape.id).max(10).default([]),
});
export type ReportRequest = z.input<typeof ReportRequest>;

// ---- Retention (section 6) and the per-client audit (section 8) ----

export const RetentionRow = z.object({
  entity_id: Id,
  name: z.string(),
  purge_after_months: months,
  /** The latest of the client's last live reading or session and its creation. */
  reference_at: Timestamp,
  /** `reference_at` plus `purge_after_months`, as a date in the owner's zone. */
  due_on: z.iso.date(),
});
export type RetentionRow = z.infer<typeof RetentionRow>;

export const ClientAuditKind = z.enum([
  'export',
  'mcp',
  'report',
  'consent',
  'subject_export',
  'retention',
]);
export type ClientAuditKind = z.infer<typeof ClientAuditKind>;

export const ClientAuditItem = z.object({
  at: Timestamp,
  kind: ClientAuditKind,
  /** A fixed phrase key the web translates; never user text. */
  summary: z.string(),
  ref: z.object({ type: z.string(), id: Id }).nullable(),
  actor: z.string(),
});
export type ClientAuditItem = z.infer<typeof ClientAuditItem>;
