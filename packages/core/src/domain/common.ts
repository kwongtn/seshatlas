// Shared primitives (SPEC §5.2, Appendix A.1). Patterns are copied from schemas/common.v1.json.
// Convention: writes are strict and validate hard; read forms stay lenient where a valid record could
// otherwise fail in an older browser (time-zone names).
import { z } from 'zod';
import { isTimestamp, isValidTimeZone, offsetMatchesTz } from '../time.js';

const PACK_ID = '([a-z0-9][a-z0-9-]{1,62}/)?[a-z0-9][a-z0-9-]{1,62}';
const SEMVER =
  '(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(-[0-9A-Za-z.-]+)?(\\+[0-9A-Za-z.-]+)?';
const CARD_KEY = '[a-z0-9][a-z0-9-]{0,62}';

export const PackId = z.string().regex(new RegExp(`^${PACK_ID}$`), 'Invalid pack id');
export const Semver = z.string().regex(new RegExp(`^${SEMVER}$`), 'Invalid semver');
/** `<pack-id>@<version>`, e.g. `rws-1909@1.0.0`, `kwongtn/rws-personal@0.3.0`. */
export const PackRef = z.string().regex(new RegExp(`^${PACK_ID}@${SEMVER}$`), 'Invalid pack ref');
/** A pack id (newest installed version) or a pinned ref. Used by catalog routes. */
export const PackIdOrRef = z.union([PackRef, PackId]);
export const CardKey = z.string().regex(new RegExp(`^${CARD_KEY}$`), 'Invalid card key');
/** `<deck-id>/<card-key>`, e.g. `rws-1909/cups-03`. */
export const CardRef = z.string().regex(new RegExp(`^${PACK_ID}/${CARD_KEY}$`), 'Invalid card ref');
export const PositionKey = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,62}$/, 'Invalid position key');
export const OrientationKey = z.string().regex(/^[a-z][a-z0-9_]*$/, 'Invalid orientation key');
/** What a placement stores: a model key, or `deg:<n>` for continuous models (SPEC §5.6). */
export const PlacementOrientationKey = z.union([OrientationKey, z.string().regex(/^deg:\d{1,3}$/)]);
export const CanonicalKey = z
  .string()
  .regex(/^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*(:[a-z0-9][a-z0-9-]*)*$/, 'Invalid canonical key');
export const Locale = z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, 'Invalid locale');
/** Method / system id (`tarot`, `lenormand`, `playing-cards`). */
export const MethodId = z.string().regex(/^[a-z][a-z0-9-]*$/, 'Invalid method id');
export const BlockId = z
  .string()
  .regex(/^(persona|method|context|question|output|guardrail)\.[a-z0-9][a-z0-9-]*$/);
export const TemplateId = z.string().regex(/^tpl\.[a-z0-9][a-z0-9-]*$/);
export const Sha256Hex = z.string().regex(/^[0-9a-f]{64}$/);
/** `sha256:<hex>` of the exact bundle Markdown (SPEC §10.1). */
export const BundleHash = z.string().regex(/^sha256:[0-9a-f]{64}$/);

export type PackId = z.infer<typeof PackId>;
export type PackRef = z.infer<typeof PackRef>;
export type CardRef = z.infer<typeof CardRef>;
export type CanonicalKey = z.infer<typeof CanonicalKey>;
export type Locale = z.infer<typeof Locale>;

/** RFC 3339 with an offset (`Z` allowed); seconds required. */
export const Timestamp = z.iso.datetime({ offset: true });
export const IsoDate = z.iso.date();
/** A known IANA zone. Writes only; read forms accept any string. */
export const IanaTz = z.string().refine(isValidTimeZone, {
  message: 'Unknown IANA time zone',
  params: { code: 'TZ_UNKNOWN' },
});
export type Timestamp = z.infer<typeof Timestamp>;

/** Plain JSON object (not an array). */
export const JsonObject = z.record(z.string(), z.unknown());
export type JsonObject = z.infer<typeof JsonObject>;

/** Pack text: a plain string (the pack's default locale) or `{ <locale>: text }`. */
export const I18n = z.union([
  z.string(),
  z
    .record(Locale, z.string())
    .refine((o) => Object.keys(o).length > 0, 'Needs at least one locale'),
]);
/** The normalised form the API returns: always an object. */
export const I18nObject = z.record(Locale, z.string());
export type I18n = z.infer<typeof I18n>;
export type I18nObject = z.infer<typeof I18nObject>;

export const Location = z
  .strictObject({
    name: z.string().trim().min(1).max(200).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lon: z.number().min(-180).max(180).optional(),
  })
  .refine((l) => (l.lat === undefined) === (l.lon === undefined), {
    message: 'lat and lon go together',
    params: { code: 'LAT_LON_PAIR' },
  })
  .refine((l) => l.name !== undefined || l.lat !== undefined, {
    message: 'A location needs a name or coordinates',
    params: { code: 'LOCATION_EMPTY' },
  });
export type Location = z.infer<typeof Location>;

export const Degrees = z.number().min(0).lt(360);
export const Rating = z.int().min(1).max(5);

/** Free tag: trimmed, lowercase, NFC (SPEC §5.3). */
export const TagName = z
  .string()
  .trim()
  .normalize('NFC')
  .toLowerCase()
  .min(1)
  .max(64)
  .regex(/^[^\p{Cc},#]+$/u, 'Tags cannot contain commas, # or control characters');
/** Deduplicated tag list for writes. */
export const TagList = z
  .array(TagName)
  .max(50)
  .transform((tags) => [...new Set(tags)]);

/** Markdown typed or pasted by a person (bounded so one field cannot exhaust the body limit). */
export const Markdown = z.string().max(200_000);

/** Issue helper for refinements: a stable UPPER_SNAKE code in `params.code`, read by appErrorFromZod. */
export function ruleIssue(
  ctx: z.RefinementCtx,
  code: string,
  message: string,
  path: PropertyKey[] = [],
): void {
  ctx.addIssue({ code: 'custom', message, path, params: { code } });
}

/**
 * The human's offset and zone must agree (docs/IMPLEMENTATION.md §4). Cross-field rules skip values
 * that already failed their own format check (Zod v4 still runs refinements after format issues).
 */
export function checkOffset(
  ctx: z.RefinementCtx,
  ts: string,
  tz: string,
  path: PropertyKey[],
): void {
  if (isTimestamp(ts) && isValidTimeZone(tz) && !offsetMatchesTz(ts, tz))
    ruleIssue(
      ctx,
      'OFFSET_TZ_MISMATCH',
      `The offset in ${ts} is not the offset of ${tz} at that time`,
      path,
    );
}

/** Splits `<id>@<version>`. */
export function parsePackRef(ref: string): { id: string; version: string } {
  const at = ref.lastIndexOf('@');
  return { id: ref.slice(0, at), version: ref.slice(at + 1) };
}

/** Splits `<deck-id>/<card-key>`; deck ids may contain one `/` (publisher namespace). */
export function parseCardRef(ref: string): { deck_id: string; card_key: string } {
  const slash = ref.lastIndexOf('/');
  return { deck_id: ref.slice(0, slash), card_key: ref.slice(slash + 1) };
}
