// Guide pack responses (SPEC §6.10, ADR-0079). Guide text is reference content, not the record: it is read
// by the web and by nothing else (no bundle, export or MCP tool carries it). Display text is resolved by the
// server in the person's locale chain in the scope view; the per-file views return a locale's data as written.
import { z } from 'zod';
import { I18nObject, Locale, PackId, PackRef, Semver } from '../../domain/common.js';
import { PackInstall } from '../../domain/records.js';

const Scope = z
  .string()
  .regex(/^[a-z][a-z0-9-]*$/)
  .max(63);
export const GuideTermId = z.string().regex(/^[a-z][a-z0-9-]*:[^\s:/?#]{1,80}$/);
const EntryId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/);

export const GuideSourceView = z.object({
  cite: z.string(),
  url: z.string().exactOptional(),
  accessed: z.string().exactOptional(),
  quote: z.string().exactOptional(),
  quote_license: z.string().exactOptional(),
  reports_dispute: z.boolean().exactOptional(),
});

export const GuideReviewView = z.object({
  status: z.enum(['draft', 'reviewed']),
  drafted_by: z.enum(['agent', 'human']),
  checked_by: z.string().exactOptional(),
  date: z.string(),
});

const GuideEntryTargetView = z.union([
  z.object({ kind: z.literal('deck'), id: PackId }),
  z.object({ kind: z.literal('card'), deck: PackId, key: z.string() }),
  z.object({ kind: z.literal('spread'), id: PackId }),
  z.object({ kind: z.literal('position'), spread: PackId, key: z.string() }),
  z.object({ kind: z.literal('method'), id: PackId }),
  z.object({ kind: z.literal('term'), id: GuideTermId }),
]);

/** Which guide supplied a text and in which language (shown as "From the guide: {name}"). */
export const GuideFromView = z.object({
  guide: PackId,
  version: Semver,
  name: z.string(),
  builtin: z.boolean(),
  /** The locale of the file the text was read from; use it for `lang`. */
  locale: Locale,
  /** True when a Simplified text was converted for a Traditional reader. */
  converted: z.literal(true).exactOptional(),
});

/** An installed guide pack: `GET /api/guides`. */
export const GuideSummary = z.object({
  ref: PackRef,
  id: PackId,
  version: Semver,
  name: z.string(),
  name_i18n: I18nObject,
  description: z.string().nullable(),
  source: PackInstall.shape.source,
  builtin: z.boolean(),
  enabled: z.boolean(),
  /** The newest installed version of this guide id. */
  latest: z.boolean(),
  license_spdx: z.string(),
  scope: Scope,
  namespaces: z.array(z.string()),
  locales: z.array(Locale),
  targets: z.array(
    z.object({
      kind: z.enum(['deck', 'spread', 'method']),
      id: PackId,
      range: z.string().exactOptional(),
    }),
  ),
  /** Locales that have a terms file, and a background file. */
  has: z.object({ terms: z.array(Locale), background: z.array(Locale) }),
  /** Distinct term ids and entry ids across the locales. */
  counts: z.object({ terms: z.int(), entries: z.int() }),
  /** Terms and entries of every locale file: drafts show a "Draft, not yet reviewed" badge, unmarked ones none. */
  review: z.object({ draft: z.int(), reviewed: z.int(), unmarked: z.int() }),
  /** The guide that answers its scope in the first place (the person's choice, else the default). */
  active: z.boolean(),
  /** The guide a scope shows when nothing is chosen: the built-in of the scope, else the first enabled. */
  default: z.boolean(),
});
export type GuideSummary = z.infer<typeof GuideSummary>;

export const GuideList = z.object({
  items: z.array(GuideSummary),
  /** The person's choice per scope (`settings.guide_packs.active`), only for guides that are installed. */
  active: z.record(Scope, PackId),
  /** Every scope with at least one enabled guide, built-in scopes first. */
  scopes: z.array(Scope),
});
export type GuideList = z.infer<typeof GuideList>;

export const GuideParams = z.strictObject({ id: PackId, version: Semver });
export const GuideFileParams = z.strictObject({ id: PackId, version: Semver, locale: Locale });
export const GuideScopeParams = z.strictObject({ scope: Scope });

const TermView = z.object({
  term: z.string(),
  short: z.string(),
  body: z.string().exactOptional(),
  aliases: z.array(z.string()).exactOptional(),
  see: z.array(GuideTermId).exactOptional(),
  sources: z.array(GuideSourceView).exactOptional(),
  review: GuideReviewView.exactOptional(),
});

/** `GET /api/guides/:id/:version/terms/:locale`: the validated file as installed. */
export const GuideTermsView = z.object({
  guide: PackId,
  version: Semver,
  locale: Locale,
  terms: z.record(GuideTermId, TermView),
});
export type GuideTermsView = z.infer<typeof GuideTermsView>;

const EntryView = z.object({
  id: EntryId,
  target: GuideEntryTargetView,
  title: z.string(),
  kind: z.enum(['history', 'provenance', 'culture', 'iconography', 'etymology', 'method']),
  certainty: z.enum(['documented', 'traditional', 'disputed', 'unknown']),
  body: z.string(),
  sources: z.array(GuideSourceView),
  review: GuideReviewView.exactOptional(),
});

/** `GET /api/guides/:id/:version/background/:locale`. */
export const GuideBackgroundView = z.object({
  guide: PackId,
  version: Semver,
  locale: Locale,
  entries: z.array(EntryView),
});
export type GuideBackgroundView = z.infer<typeof GuideBackgroundView>;

const MergedTermView = z.object({
  term: z.string(),
  short: z.string(),
  body: z.string().exactOptional(),
  aliases: z.array(z.string()),
  see: z.array(GuideTermId),
  sources: z.array(GuideSourceView),
  review: GuideReviewView.exactOptional(),
  from: GuideFromView,
});
const MergedEntryView = EntryView.extend({ from: GuideFromView });

/**
 * `GET /api/guides/scopes/:scope`: the words for one scope in the person's language, merged. Each term id and each
 * entry target is answered by the first guide that has it (the active guide of the scope, then the built-in guide),
 * in the best locale of the chain. An id that no guide has is absent: show no (i) and no Background for it.
 */
export const GuideScopeView = z.object({
  scope: Scope,
  /** The locale chain the texts were chosen with (interface language, then English, ...). */
  locale_chain: z.array(Locale),
  /** The guides that may answer, in order. */
  guides: z.array(
    z.object({
      ref: PackRef,
      id: PackId,
      version: Semver,
      name: z.string(),
      builtin: z.boolean(),
      active: z.boolean(),
    }),
  ),
  terms: z.record(GuideTermId, MergedTermView),
  background: z.array(MergedEntryView),
});
export type GuideScopeView = z.infer<typeof GuideScopeView>;

export const GuideScopeQuery = z.strictObject({
  /** The language to read in; default the person's interface language. A comma-free BCP 47 tag. */
  locale: Locale.optional(),
});
