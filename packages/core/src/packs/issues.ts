// Stable issue codes for pack reading and validation (SPEC §6.1, §6.8). Codes never change meaning;
// add new ones instead. packages/core/README.md documents every code (a test keeps it in sync).

export type PackIssueSeverity = 'error' | 'warning';

/** Every code with its severity and a one-line summary. Errors block install; warnings do not. */
export const PACK_ISSUE_CODES = {
  // Files and archives (readers and validator)
  PATH_INVALID: [
    'error',
    'Path is absolute, contains `..`, `\\`, control characters or is too long.',
  ],
  PATH_DUPLICATE: ['error', 'Two files have the same path ignoring case or Unicode normalisation.'],
  FILE_TYPE_NOT_ALLOWED: ['error', 'File type is not on the pack allow-list.'],
  FILE_TOO_LARGE: ['error', 'A single file exceeds the per-file size limit.'],
  FILE_ENCODING: ['error', 'A text file is not valid UTF-8.'],
  FILE_MISSING: ['error', 'A file referenced by a manifest does not exist.'],
  FILE_UNREFERENCED: ['warning', 'A data file is not referenced by any manifest (often a typo).'],
  IMAGE_TYPE_MISMATCH: ['error', 'Image content does not match its extension.'],
  SYMLINK_NOT_ALLOWED: ['error', 'Symbolic links are not allowed in packs.'],
  PACK_TOO_MANY_FILES: ['error', 'The pack has more files than allowed.'],
  PACK_TOO_LARGE: ['error', 'The total uncompressed size exceeds the limit.'],
  ZIP_RATIO_EXCEEDED: ['error', 'A zip entry compresses suspiciously well (zip bomb guard).'],
  ZIP_INVALID: ['error', 'The zip is corrupt, encrypted or uses an unsupported feature.'],
  // Manifests
  MANIFEST_MISSING: [
    'error',
    'No manifest (`deck.yaml`, `spread.yaml`, ... or `pack.yaml`) at the root.',
  ],
  MANIFEST_MULTIPLE: ['error', 'More than one manifest at the root; wrap them with `pack.yaml`.'],
  MANIFEST_KIND_MISMATCH: ['error', 'The `schema:` line names a different kind than the file.'],
  SCHEMA_VERSION_UNSUPPORTED: ['error', 'The `schema:` line names an unknown kind or version.'],
  PACK_CONTENTS_INVALID: ['error', 'The `pack.yaml` wrapper is malformed.'],
  PACK_ID_DUPLICATE: ['error', 'Two packs in one `pack.yaml` share kind, id and version.'],
  YAML_PARSE: ['error', 'YAML syntax error or duplicate key.'],
  YAML_TAG_NOT_ALLOWED: ['error', 'YAML tags (`!foo`, `!!python/...`) are not allowed.'],
  YAML_ALIAS_LIMIT: ['error', 'Too many YAML alias expansions (billion-laughs guard).'],
  JSON_PARSE: ['error', 'JSON syntax error.'],
  SCHEMA: ['error', 'The document does not match its JSON Schema (SPEC Appendix A).'],
  RANGE_INVALID: [
    'error',
    'A semver range (`requires[].range`, `overlay_for_range`) does not parse.',
  ],
  REQUIRES_UNSATISFIED: ['error', 'A `requires` entry matches no installed or bundled pack.'],
  // Decks and meanings
  CARD_KEY_DUPLICATE: ['error', 'Two cards share a `key`.'],
  CANONICAL_INVALID: ['error', 'A `canonical` key is not valid for the deck system (SPEC §5.5).'],
  CANONICAL_DUPLICATE: [
    'warning',
    'Two cards share a `canonical` key; statistics will merge them.',
  ],
  TAROT78_COUNT: ['error', 'A `tarot-78` deck does not have exactly 78 cards besides `extras`.'],
  STRUCTURE_COUNT_MISMATCH: [
    'warning',
    'Card count differs from `structure.count` (or suits x ranks).',
  ],
  STRUCTURE_EXTRA_UNKNOWN: ['warning', '`structure.extras` names a card key that does not exist.'],
  BAND_GAP: ['error', 'Orientation bands leave part of [0, 360) uncovered.'],
  BAND_OVERLAP: ['error', 'Orientation bands overlap.'],
  BAND_EMPTY: ['error', 'A band has `from` equal to `to`.'],
  BAND_MISSING_UPRIGHT: ['error', 'A banded model has no `upright` band.'],
  BAND_KEY_DUPLICATE: ['error', 'Two bands share a `key`.'],
  BAND_FALLBACK_UNKNOWN: ['error', 'A band `fallback` is not a band key of the same model.'],
  ORIENTATION_FIELD_UNUSED: [
    'warning',
    'A field that the model type ignores (e.g. `bands` on binary).',
  ],
  IMAGE_MISSING: ['error', 'A card image (or the back, atlas or atlas entry) does not exist.'],
  ATLAS_INVALID: ['error', 'The atlas map is not `{ "<key>": { x, y, w, h } }`.'],
  DEFAULT_LOCALE_UNLISTED: ['warning', '`default_locale` is not listed in `locales`.'],
  MEANINGS_FILE_MISSING: ['warning', 'A locale in `locales` has no `meanings/<locale>.yaml`.'],
  MEANINGS_LOCALE_UNLISTED: [
    'warning',
    'A meanings file exists for a locale not listed in `locales`.',
  ],
  MEANINGS_MISMATCH: ['error', 'A meanings file names another deck or locale than its path.'],
  MEANINGS_UNKNOWN_CARD: ['error', 'A meanings file has an entry for a card key the deck lacks.'],
  ORIENTATION_KEY_UNKNOWN: ['warning', 'A `by_orientation` key is not produced by the card model.'],
  CARD_KEY_REMOVED: ['warning', 'A minor/patch upgrade drops card keys an installed version has.'],
  // Overlays
  OVERLAY_DORMANT: ['warning', 'The target deck (or a version in range) is not installed.'],
  OVERLAY_UNKNOWN_CARD: ['error', 'The overlay patches a card the target deck lacks.'],
  POSITION_MEANING_UNKNOWN: [
    'warning',
    '`position_meanings` names a spread position that does not exist.',
  ],
  // Spreads
  SPREAD_POSITION_DUPLICATE: ['error', 'Two spread positions share a `key`.'],
  SPREAD_ORDER_DUPLICATE: ['error', 'Two spread positions share an `order`.'],
  SPREAD_GRID_INCOMPLETE: [
    'error',
    'A grid layout lacks `cols`/`rows`, or its naming lacks `{row}`/`{col}`.',
  ],
  SPREAD_POSITION_XY_MISSING: ['error', 'A position in a free layout lacks `x` or `y`.'],
  SPREAD_CARD_RANGE: ['error', '`min_cards` is greater than `max_cards`.'],
  SPREAD_HOUSE_UNKNOWN: ['warning', '`houses.map` names a position that does not exist.'],
  // Prompts and methods
  PROMPT_BLOCK_PREFIX: ['error', 'A prompt block id prefix differs from its `category`.'],
  PROMPT_BLOCK_DUPLICATE: ['error', 'Two prompt blocks share an `id`.'],
  PROMPT_TEMPLATE_DUPLICATE: ['error', 'Two templates share an `id`.'],
  PROMPT_TEMPLATE_UNKNOWN_BLOCK: [
    'warning',
    'A template lists a block id this pack does not define.',
  ],
  METHOD_ADAPTER_UNKNOWN: ['error', 'A method pack names an adapter that is not registered.'],
  METHOD_DATA_UNKNOWN_STAR: [
    'warning',
    'A ziwei chart-data table names a star the built-in lists do not know (a rule for it adds the star).',
  ],
  // Guide packs (SPEC §6.10)
  GUIDE_ID_MISMATCH: [
    'error',
    'A terms or background file names another guide than the manifest `id`.',
  ],
  GUIDE_LOCALE_MISMATCH: [
    'error',
    'A terms or background file says a locale other than its file name.',
  ],
  GUIDE_LOCALE_UNLISTED: [
    'error',
    'A terms or background file exists for a locale `guide.yaml` does not list.',
  ],
  GUIDE_ENTRY_ID_DUPLICATE: ['error', 'Two background entries share an `id`.'],
  GUIDE_NAMESPACE_UNLISTED: [
    'error',
    'A term id has a namespace that the guide does not list in `namespaces` (default: its scope).',
  ],
  GUIDE_SEE_UNRESOLVED: ['error', 'A `see` id is not a term of the same file.'],
  GUIDE_TERM_TARGET_UNRESOLVED: [
    'error',
    'A `term` target is not a term of the terms file of the same locale.',
  ],
  GUIDE_TARGET_UNLISTED: [
    'error',
    'A background entry is about a pack that the guide does not list in `targets`.',
  ],
  GUIDE_MARKDOWN_HTML: ['error', 'A body has raw HTML or an autolink (a `<` that starts a tag).'],
  GUIDE_MARKDOWN_UNSUPPORTED: [
    'error',
    'A body uses a heading, image, table, code, rule or reference link; only paragraphs, emphasis, lists, quotes and links are allowed.',
  ],
  GUIDE_LINK_SCHEME: [
    'error',
    'A link in a body is not `https` (or `http`): no `mailto:`, no other scheme, no relative link.',
  ],
  GUIDE_TARGET_DORMANT: [
    'warning',
    'A pack named in `targets` is not installed; the guide stays dormant for it.',
  ],
  GUIDE_TARGET_RANGE: ['warning', 'No installed version of a target pack is in its `range`.'],
  GUIDE_TARGET_KEY_UNKNOWN: [
    'warning',
    'A `card` or `position` target names a key that the installed pack does not have.',
  ],
  GUIDE_LOCALE_PARITY: [
    'warning',
    'An id is in one locale of the guide and missing from another (a `zh-TW` file may be partial).',
  ],
  GUIDE_LINK_HTTP: ['warning', 'A link in a body is plain `http`; use `https`.'],
  GUIDE_NAMESPACE_SHARED: [
    'warning',
    'A namespace is listed by guides of two scopes; the built-in guide wins.',
  ],
  GUIDE_RESERVED_FOLDER: [
    'warning',
    'A file in `lessons/` or `sandbox/`, which are reserved for a later milestone and ignored.',
  ],
  GUIDE_P2_LINT: [
    'warning',
    'A term, short text, title or body may be interpretation: second person, a prediction or a value word (a heuristic).',
  ],
} as const satisfies Record<string, readonly [PackIssueSeverity, string]>;

export type PackIssueCode = keyof typeof PACK_ISSUE_CODES;

export interface PackIssue {
  code: PackIssueCode;
  severity: PackIssueSeverity;
  /** What is wrong, in words for a person editing YAML by hand. */
  message: string;
  /** How to fix it, when there is a concrete suggestion. */
  hint?: string;
  /** Path inside the pack, e.g. `meanings/en.yaml`. */
  file?: string;
  /** RFC 6901 JSON pointer into the document, e.g. `/cards/3/key`. */
  pointer?: string;
  /** 1-based position in `file`, when known. */
  line?: number;
  column?: number;
}

export interface PackValidationResult {
  errors: PackIssue[];
  warnings: PackIssue[];
}

export type PackIssueWhere = {
  [K in 'hint' | 'file' | 'pointer' | 'line' | 'column']?: PackIssue[K] | undefined;
};

export function issue(code: PackIssueCode, message: string, where: PackIssueWhere = {}): PackIssue {
  const defined = Object.entries(where).filter(([, v]) => v !== undefined);
  return { code, severity: PACK_ISSUE_CODES[code][0], message, ...Object.fromEntries(defined) };
}

export function splitIssues(issues: readonly PackIssue[]): PackValidationResult {
  return {
    errors: issues.filter((i) => i.severity === 'error'),
    warnings: issues.filter((i) => i.severity === 'warning'),
  };
}

/** Thrown by the pack readers when an archive or directory must be refused as a whole. */
export class PackReadError extends Error {
  readonly issues: PackIssue[];
  constructor(issues: PackIssue[]) {
    super(issues.map((i) => `${i.code}: ${i.file ? `${i.file}: ` : ''}${i.message}`).join('\n'));
    this.name = 'PackReadError';
    this.issues = issues;
  }
}
