// Entity (SPEC §5.9, §9) in its storage / mirror form (schemas/entity.v1.json), plus the strict write
// forms of the M3 entity routes. Every write has a human origin (P10); there is no agent write path.
import { z } from 'zod';
import { Id } from '../ids.js';
import {
  checkOffset,
  IanaTz,
  IsoDate,
  Location,
  Markdown,
  ruleIssue,
  TagList,
  Timestamp,
} from './common.js';
import { RedactionProfile } from './export.js';
import { ClientStored, ClientWrite, ConsentChannel } from './professional.js';
import { ContextSnapshot } from './records.js';

export const EntityType = z.enum([
  'person',
  'property',
  'project',
  'pet',
  'event',
  'organization',
  'other',
]);
export type EntityType = z.infer<typeof EntityType>;
export const PrivacyClass = z.enum(['private', 'client', 'public_figure']);
export const Gender = z.enum(['female', 'male', 'other']);
export const TimeKnown = z.enum(['exact', 'approximate', 'date_only', 'unknown']);
/** Rodden-style grade of birth data (SPEC 5.9, A.10); a time found by MRE is graded C. */
export const BirthReliability = z.enum(['AA', 'A', 'B', 'C', 'DD', 'X', 'XX']);
export type BirthReliability = z.infer<typeof BirthReliability>;

export const EntityBirth = z.strictObject({
  datetime: Timestamp,
  tz: z.string(),
  location: Location.optional(),
  time_known: TimeKnown,
  calendar: z.enum(['solar', 'lunar']).optional(),
  source: z.string().optional(),
  reliability: BirthReliability.optional(),
});
export type EntityBirth = z.infer<typeof EntityBirth>;

/**
 * Facts of an entity of type `property` (SPEC 5.9, A.10): two numbers the person typed. The facing is as measured with
 * a compass; the app suggests none and corrects nothing for magnetic declination. `custom`, not `number()`, so that a
 * value that is not finite (or not a number) says FACING_INVALID like one outside the range.
 */
export const EntityProperty = z.strictObject({
  facing_degrees: z
    .custom<number>((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 360, {
      message: 'A facing is a number from 0 up to but not including 360 degrees',
      params: { code: 'FACING_INVALID' },
    })
    .optional(),
  period: z
    .custom<number>((v) => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 9, {
      message: 'A period is a whole number from 1 to 9',
      params: { code: 'PERIOD_INVALID' },
    })
    .optional(),
});
export type EntityProperty = z.infer<typeof EntityProperty>;

// Hebrew points and accents (U+0591 to U+05BD, U+05BF, U+05C1, U+05C2, U+05C4, U+05C5, U+05C7) and the direction marks
// U+200E and U+200F: removed when a Hebrew spelling is saved (SPEC 5.9). Maqaf, paseq, sof pasuq and nun hafukha stay, so
// they are refused below.
const HEBREW_MARKS = /[֑-ׇֽֿׁׂׅׄ‎‏]/gu;
const HEBREW_SPELLING = /^[א-ת]+(?: [א-ת]+)*$/u;
const CONTROL = /\p{Cc}/u;

/**
 * One spelling field, as the person typed it (SPEC 5.9): NFC, trimmed, 1 to 200 characters, no control character; for
 * `hebrew` the points, accents and direction marks are removed first and only the 22 letters, the five final forms and
 * single spaces may remain. Every failure is `SPELLING_INVALID` at the field's own pointer (a finding of
 * VALIDATION_FAILED). Stricter than schemas/entity.v1.json, which holds the lengths and the Hebrew alphabet only.
 */
const spellingText = (hebrew: boolean) =>
  z.string().transform((raw, ctx) => {
    let s = raw.normalize('NFC');
    if (hebrew) s = s.replace(HEBREW_MARKS, '').replace(/\p{Zs}+/gu, ' ');
    s = s.trim();
    const bad = (message: string) => {
      ctx.addIssue({ code: 'custom', message, params: { code: 'SPELLING_INVALID' } });
      return z.NEVER;
    };
    if (!s) return bad('A spelling cannot be empty');
    if ([...s].length > 200) return bad('A spelling has at most 200 characters');
    if (CONTROL.test(s)) return bad('No control characters');
    if (hebrew && !HEBREW_SPELLING.test(s))
      return bad('A Hebrew spelling holds the Hebrew letters and single spaces only');
    return s;
  });

/**
 * How the person writes the name for the systems that count letters (SPEC 5.9, 12.15, 12.16). Typed by the person and
 * never taken from `name`; never in the bundle's entity block or the MCP entity reads; a name term for redaction.
 */
export const Spellings = z.strictObject({
  latin: spellingText(false).optional(),
  hebrew: spellingText(true).optional(),
});
export type Spellings = z.infer<typeof Spellings>;

/** The spellings as redaction name terms (SPEC 10.5); none for null or an empty object. */
export const spellingTerms = (s: Spellings | null | undefined): string[] =>
  [s?.latin, s?.hebrew].filter((x): x is string => !!x);

/**
 * What is stored: the object as a save would keep it (a file that was validated but not parsed, such as a mirror or a
 * transfer zip, may still hold points; the same rules are applied again, and saved values come back unchanged), or null
 * when it holds no key, like an absent one.
 */
export const spellingsOrNull = (s: Spellings | null | undefined): Spellings | null => {
  const saved = s ? Spellings.parse(s) : null;
  return saved && spellingTerms(saved).length ? saved : null;
};

export const EntityConsent = z.strictObject({
  llm_export: z.boolean(),
  redaction_min: RedactionProfile.optional(),
  recorded_at: Timestamp.optional(),
  note: z.string().optional(),
});
export type EntityConsent = z.infer<typeof EntityConsent>;

export const EntityStory = z.strictObject({
  id: Id,
  date: IsoDate,
  text: z.string(),
  tags: z.array(z.string()).optional(),
});
export const EntityLink = z.strictObject({
  entity_id: Id,
  relation: z.string(),
  note: z.string().optional(),
});

export const Entity = z
  .strictObject({
    schema: z.literal('seshatlas/entity/v1'),
    id: Id,
    type: EntityType,
    name: z.string().min(1),
    aliases: z.array(z.string()).optional(),
    relationship: z.string().nullable().optional(),
    summary: z.string().optional(),
    pseudonym: z.string().optional(),
    privacy_class: PrivacyClass.optional(),
    is_client: z.boolean().optional(),
    consent: EntityConsent.optional(),
    gender: Gender.nullable().optional(),
    spellings: Spellings.nullable().optional(),
    birth: EntityBirth.nullable().optional(),
    property: EntityProperty.nullable().optional(),
    stories: z.array(EntityStory).optional(),
    links: z.array(EntityLink).optional(),
    client: ClientStored.nullable().optional(),
    derived_charts: z.array(ContextSnapshot).optional(),
    created_at: Timestamp.optional(),
    updated_at: Timestamp.optional(),
    deleted_at: Timestamp.nullable().optional(),
  })
  .superRefine((e, ctx) => {
    // Cross-field, so stricter than schemas/entity.v1.json (as `client`): a mirror or a transfer file is refused too.
    if (e.property && e.type !== 'property')
      ruleIssue(
        ctx,
        'PROPERTY_NOT_ALLOWED',
        'property facts belong to an entity of type property',
        ['property'],
      );
  });
export type Entity = z.infer<typeof Entity>;

// ---- Writes (M3 routes) ----

/** A name or alias as the person writes it: trimmed, NFC, no control characters. */
const NameText = (max: number) =>
  z
    .string()
    .trim()
    .normalize('NFC')
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}]+$/u, 'No control characters');

/** Nicknames for `@` matching and redaction; duplicates dropped (case-insensitive), order kept. */
export const AliasList = z
  .array(NameText(100))
  .max(50)
  .transform((xs) => {
    const seen = new Set<string>();
    return xs.filter((x) => !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
  });

/** A 农历 date as entered (SPEC §9 birth data); `leap_month` is 闰月. */
export const LunarDate = z.strictObject({
  year: z.int().min(1901).max(2099),
  month: z.int().min(1).max(12),
  day: z.int().min(1).max(30),
  leap_month: z.boolean().default(false),
});
export type LunarDate = z.output<typeof LunarDate>;

/**
 * Birth data entry (SPEC §9). Solar: `datetime` with the offset of `tz`. Lunar: `lunar` plus the local
 * wall time `time` (`HH:mm`, default `00:00`); the server converts it with the lunar provider's
 * calendar and stores both (`birth.datetime` with `calendar: lunar`, and `birth_lunar`).
 */
export const BirthInput = z
  .strictObject({
    calendar: z.enum(['solar', 'lunar']).default('solar'),
    datetime: Timestamp.optional(),
    lunar: LunarDate.optional(),
    time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm')
      .optional(),
    tz: IanaTz,
    location: Location.optional(),
    time_known: TimeKnown,
    source: z.string().trim().min(1).max(500).optional(),
    reliability: BirthReliability.optional(),
  })
  .superRefine((b, ctx) => {
    if (b.calendar === 'solar') {
      if (!b.datetime)
        ruleIssue(ctx, 'DATETIME_REQUIRED', 'Solar input needs datetime', ['datetime']);
      else checkOffset(ctx, b.datetime, b.tz, ['datetime']);
      if (b.lunar || b.time)
        ruleIssue(ctx, 'LUNAR_FIELDS_UNEXPECTED', 'lunar and time are for lunar input', ['lunar']);
    } else {
      if (!b.lunar) ruleIssue(ctx, 'LUNAR_REQUIRED', 'Lunar input needs lunar', ['lunar']);
      if (b.datetime)
        ruleIssue(ctx, 'DATETIME_UNEXPECTED', 'Lunar input is converted by the server', [
          'datetime',
        ]);
    }
  });
export type BirthInput = z.output<typeof BirthInput>;

const entityFields = {
  type: EntityType,
  name: NameText(200),
  aliases: AliasList,
  /** To the owner ("sister", "landlord", "my condo"); the role word under `strip`. */
  relationship: NameText(100).nullable(),
  summary: Markdown,
  /** Stable alias for redaction; unique; auto-assigned ("Person A") when omitted on create. */
  pseudonym: NameText(60).refine((s) => [...s].length >= 2, {
    message: 'At least 2 characters',
    params: { code: 'PSEUDONYM_TOO_SHORT' },
  }),
  privacy_class: PrivacyClass,
  is_client: z.boolean(),
  gender: Gender.nullable(),
  /** A sent object replaces the stored one (no merge of keys), `null` clears it. */
  spellings: Spellings.nullable(),
  birth: BirthInput.nullable(),
  /** Only on type `property` (PROPERTY_NOT_ALLOWED otherwise, at save); a sent object replaces the stored one, `null` clears it. */
  property: EntityProperty.nullable(),
  /** Only while `is_client` is true (CLIENT_REQUIRED otherwise); see `ClientWrite` for the key-by-key merge. */
  client: ClientWrite.nullable(),
};

/** `POST /api/entities`. Consent is recorded separately (`POST /api/entities/:id/consent`). */
export const CreateEntity = z.strictObject({
  ...entityFields,
  aliases: entityFields.aliases.default([]),
  relationship: entityFields.relationship.default(null),
  summary: entityFields.summary.default(''),
  pseudonym: entityFields.pseudonym.optional(),
  privacy_class: entityFields.privacy_class.default('private'),
  is_client: entityFields.is_client.default(false),
  gender: entityFields.gender.default(null),
  spellings: entityFields.spellings.default(null),
  birth: entityFields.birth.default(null),
  property: entityFields.property.default(null),
  client: entityFields.client.default(null),
});
export type CreateEntity = z.input<typeof CreateEntity>;

/** `PATCH /api/entities/:id`. Renaming never rewrites text already written (SPEC §9). */
export const PatchEntity = z
  .strictObject(entityFields)
  .partial()
  .refine((p) => Object.keys(p).length > 0, {
    message: 'Nothing to change',
    params: { code: 'PATCH_EMPTY' },
  });
export type PatchEntity = z.input<typeof PatchEntity>;

const storyFields = {
  date: IsoDate,
  text: z.string().trim().min(1).max(20_000),
  tags: TagList,
};
export const CreateStory = z.strictObject({ ...storyFields, tags: storyFields.tags.default([]) });
export type CreateStory = z.input<typeof CreateStory>;
export const PatchStory = z
  .strictObject(storyFields)
  .partial()
  .refine((p) => Object.keys(p).length > 0, {
    message: 'Nothing to change',
    params: { code: 'PATCH_EMPTY' },
  });
export type PatchStory = z.input<typeof PatchStory>;

/** `PUT /api/entities/:id/links`: the whole list of outgoing links. */
export const PutEntityLinks = z.strictObject({
  links: z
    .array(
      z.strictObject({
        entity_id: Id,
        relation: z.string().trim().min(1).max(100),
        note: z.string().trim().min(1).max(500).optional(),
      }),
    )
    .max(100),
});
export type PutEntityLinks = z.input<typeof PutEntityLinks>;

/**
 * `POST /api/entities/:id/consent`: records consent as the person states it; every call adds a
 * history row and becomes the current consent. `recorded_at` defaults to now.
 */
export const RecordConsent = z.strictObject({
  llm_export: z.boolean(),
  redaction_min: RedactionProfile.optional(),
  recorded_at: Timestamp.optional(),
  note: z.string().trim().min(1).max(1000).optional(),
  /** The consent text version this consent was given against; required for a client who agrees to LLM export while `professional.enabled` is on (D7). */
  text_version: z.int().min(1).optional(),
  channel: ConsentChannel.optional(),
});
export type RecordConsent = z.input<typeof RecordConsent>;
