// Glyph sets as an upload (CP-3, T1): the zip of a set is read, checked and reviewed here, in pure code (no `node:`), so the
// validate-only route and the install route run the same thing. The zip and every file in it are hostile. The structural
// checks (CRC-32, declared sizes, overlaps, encryption, Zip64, symlinks, duplicates, the ratio caps) are the pack reader's
// (`readZipEntries`), with this module's names and limits; then the manifest is parsed with the safe YAML and every file goes
// through `glyphFileFindings`, the check the server runs again whenever it lists a set. A finding is a code and a FIXED
// sentence: no message holds what a file says, and a file name appears only when it is a plain name (`GLYPH_FILE_RE`).
import { z } from 'zod';
import { issue, type PackIssue, PackReadError } from '../packs/issues.js';
import { invalidPath, readZipEntries, type ZipPolicy } from '../packs/zip.js';
import {
  BUILTIN_GLYPH_SET_ID,
  GLYPH_FILE_RE,
  GLYPH_LIMITS,
  GLYPH_SET_ID_RE,
  type GlyphSetManifest,
  glyphFileFindings,
  glyphSetProblems,
  glyphTypeOfName,
  parseGlyphSetManifest,
} from './glyph-set.js';

/** The sentence the importer acknowledges (the owner's wording, docs/LICENSING.md). It is stored in the audit event as `acknowledged: true`. */
export const GLYPH_ACK_SENTENCE =
  'the importer is responsible for having the right to use and store it';

const KiB = 1024;
/** What an uploaded zip may be, beyond `GLYPH_LIMITS` (per file, files per set, manifest size). */
export const GLYPH_ZIP_LIMITS = Object.freeze({
  /** The zip as uploaded. */
  zip_bytes: 6 * KiB * KiB,
  /** All files together, uncompressed (20 pictures of 256 KiB and a manifest come to a little over 5 MiB). */
  total_bytes: 6 * KiB * KiB,
  /** A file of at least `ratio_min_bytes` may not expand more than this many times, and neither may the files together. */
  ratio: 100,
  ratio_min_bytes: 64 * KiB,
  total_ratio_min_bytes: 256 * KiB,
});

export const GLYPH_FINDING_CODES = [
  'ZIP_INVALID',
  'ZIP_TOO_LARGE',
  'ZIP_RATIO',
  'TOO_MANY_FILES',
  'NAME_INVALID',
  'NAME_DUPLICATE',
  'SYMLINK',
  'FILE_EXTENSION',
  'FILE_EMPTY',
  'FILE_TOO_LARGE',
  'FILE_NOT_IMAGE',
  'FILE_TYPE_MISMATCH',
  'SVG_UNSAFE',
  'MANIFEST_MISSING',
  'MANIFEST_INVALID',
  'ID_RESERVED',
  'FILE_MISSING',
  'FILE_NOT_LISTED',
] as const;
export type GlyphFindingCode = (typeof GLYPH_FINDING_CODES)[number];

const CLEAN_ZIP =
  'Make the zip again from the files themselves (select the files, not their folder).';
const TEXT: Record<GlyphFindingCode, string> = {
  ZIP_INVALID:
    'This is not a plain zip: it is damaged, encrypted, split or uses an unsupported feature.',
  ZIP_TOO_LARGE: 'The zip, or the files in it together, are larger than a glyph set may be.',
  ZIP_RATIO: 'The zip expands far more than a picture set should (a zip bomb guard).',
  TOO_MANY_FILES: 'The zip holds more files than a glyph set may.',
  NAME_INVALID: `An entry has a name that is not allowed. Names are lower case letters, digits, dot, dash and underscore, with no folder, no leading dot and no "..". ${CLEAN_ZIP}`,
  NAME_DUPLICATE: 'Two entries have the same name.',
  SYMLINK: 'An entry is a symbolic link or another special file.',
  FILE_EXTENSION: 'A file is not set.yaml, an .svg, a .png or a .webp.',
  FILE_EMPTY: 'A file is empty.',
  FILE_TOO_LARGE: 'A file is larger than a glyph set file may be.',
  FILE_NOT_IMAGE: 'A file is not a PNG, a WebP or an SVG image.',
  FILE_TYPE_MISMATCH: 'A file is not the kind of image its name says.',
  SVG_UNSAFE: 'An SVG holds something that is not allowed.',
  MANIFEST_MISSING: 'The zip has no set.yaml.',
  MANIFEST_INVALID: 'set.yaml is not valid.',
  ID_RESERVED: 'The id of the built-in set cannot be used.',
  FILE_MISSING: 'set.yaml lists a file that is not in the zip.',
  FILE_NOT_LISTED: 'The zip holds a file that set.yaml does not list.',
};

export const GlyphFinding = z.strictObject({
  code: z.enum(GLYPH_FINDING_CODES),
  /** The file it is about, when its name is a plain file name; a hostile name is never echoed. */
  file: z.string().regex(GLYPH_FILE_RE).nullable(),
  /** A fixed sentence. It never holds a file's content or an entry's name. */
  detail: z.string().max(400),
});
export type GlyphFinding = z.infer<typeof GlyphFinding>;

/** What an importer sees before anything is written. The manifest fields are what the set says about itself, bounded by its schema. */
export const GlyphReview = z.strictObject({
  /** True when there is no finding: the set can be installed once it is acknowledged. */
  ok: z.boolean(),
  id: z.string().regex(GLYPH_SET_ID_RE).nullable(),
  name: z.string().nullable(),
  licence: z.string().nullable(),
  attribution: z.string().nullable(),
  source: z.string().nullable(),
  /** Files in the zip and their uncompressed bytes (0 when the zip could not be read). */
  files: z.number().int().min(0),
  bytes: z.number().int().min(0),
  findings: z.array(GlyphFinding).max(100),
  /** Always true: an install needs `ack` (the sentence of `GLYPH_ACK_SENTENCE`). */
  needs_ack: z.literal(true),
});
export type GlyphReview = z.infer<typeof GlyphReview>;

export const GlyphValidateBody = z.strictObject({ file: z.file().min(1) });
export const GlyphInstallBody = z.strictObject({
  file: z.file().min(1),
  /** The importer acknowledges `GLYPH_ACK_SENTENCE`. */
  ack: z.literal('true'),
  /** Replace an installed set of the same id. */
  replace: z.enum(['true', 'false']).optional(),
});
export const GlyphInstalled = z.strictObject({
  id: z.string().regex(GLYPH_SET_ID_RE),
  replaced: z.boolean(),
});
export const GlyphSetIdParams = z.strictObject({ id: z.string().regex(GLYPH_SET_ID_RE) });
export const GlyphSetDeleted = z.strictObject({
  id: z.string().regex(GLYPH_SET_ID_RE),
  deleted: z.literal(true),
});

const MANIFEST = 'set.yaml';
// `a..svg` passes the shape; the manifest schema refuses it too (`..` in a file name), so a name here may not hold it either.
const nameOk = (n: string) => GLYPH_FILE_RE.test(n) && !n.includes('..');
const refuse = (code: 'FILE_TOO_LARGE', file: string): never => {
  throw new PackReadError([issue(code, 'too large', { file })]);
};

const policy = (): ZipPolicy => ({
  limits: {
    maxFiles: GLYPH_LIMITS.files_per_set,
    maxFileBytes: GLYPH_LIMITS.file_bytes,
    maxTextFileBytes: GLYPH_LIMITS.manifest_bytes,
    maxTotalBytes: GLYPH_ZIP_LIMITS.total_bytes,
    maxCompressionRatio: GLYPH_ZIP_LIMITS.ratio,
    ratioMinBytes: GLYPH_ZIP_LIMITS.ratio_min_bytes,
  },
  // Called before the reader skips a folder entry, so `folder/` and `folder/x.svg` are refused too: a flat zip only.
  path: (name, shown) => (nameOk(name) ? name : invalidPath(shown)),
  allow: (path) =>
    path === MANIFEST || glyphTypeOfName(path) !== null
      ? undefined
      : issue('FILE_TYPE_NOT_ALLOWED', 'type', { file: path }),
  checkSize(path, size) {
    if (size > (path === MANIFEST ? GLYPH_LIMITS.manifest_bytes : GLYPH_LIMITS.file_bytes))
      refuse('FILE_TOO_LARGE', path);
  },
  totalRatio: { minBytes: GLYPH_ZIP_LIMITS.total_ratio_min_bytes, max: GLYPH_ZIP_LIMITS.ratio },
});

const READER_CODE: Partial<Record<PackIssue['code'], GlyphFindingCode>> = {
  PATH_INVALID: 'NAME_INVALID',
  PATH_DUPLICATE: 'NAME_DUPLICATE',
  SYMLINK_NOT_ALLOWED: 'SYMLINK',
  FILE_TYPE_NOT_ALLOWED: 'FILE_EXTENSION',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  PACK_TOO_LARGE: 'ZIP_TOO_LARGE',
  PACK_TOO_MANY_FILES: 'TOO_MANY_FILES',
  ZIP_RATIO_EXCEEDED: 'ZIP_RATIO',
};

/** A finding with its name kept only when it is a plain file name, and its sentence fixed unless a more exact one is given. */
function finding(code: GlyphFindingCode, file?: string | null, detail?: string): GlyphFinding {
  return {
    code,
    file: file !== undefined && file !== null && nameOk(file) ? file : null,
    detail: detail ?? TEXT[code],
  };
}

/** The files of a set as the install writes them. */
export interface GlyphUpload {
  manifest: GlyphSetManifest;
  /** The `set.yaml` bytes as uploaded. */
  manifestBytes: Uint8Array;
  /** Every file but the manifest, by name; each is listed in the manifest. */
  files: Map<string, Uint8Array>;
}

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/**
 * Reads and reviews the zip of a glyph set. A hostile zip is a finding, never an exception (an exception would be a bug). `set` is non-null only
 * when there is none (`review.ok`), and then holds exactly what an install writes. Writes nothing and reads no disk.
 */
export function readGlyphZip(bytes: Uint8Array): { review: GlyphReview; set: GlyphUpload | null } {
  const review = (
    findings: GlyphFinding[],
    more: Partial<GlyphReview> = {},
  ): { review: GlyphReview; set: null } => ({
    review: {
      ok: false,
      id: null,
      name: null,
      licence: null,
      attribution: null,
      source: null,
      files: 0,
      bytes: 0,
      findings: findings.slice(0, 100),
      needs_ack: true,
      ...more,
    },
    set: null,
  });

  let entries: Map<string, Uint8Array>;
  try {
    entries = readZipEntries(bytes, policy());
  } catch (e) {
    if (!(e instanceof PackReadError)) throw e;
    return review(e.issues.map((i) => finding(READER_CODE[i.code] ?? 'ZIP_INVALID', i.file)));
  }

  const findings: GlyphFinding[] = [];
  const raw = entries.get(MANIFEST);
  let manifest: GlyphSetManifest | null = null;
  if (!raw) findings.push(finding('MANIFEST_MISSING'));
  else {
    let text: string | null = null;
    try {
      text = utf8.decode(raw);
    } catch {
      findings.push(finding('MANIFEST_INVALID', MANIFEST, 'set.yaml is not UTF-8 text.'));
    }
    const parsed = text === null ? null : parseGlyphSetManifest(text);
    if (parsed?.ok) manifest = parsed.manifest;
    else
      for (const p of parsed?.problems ?? [])
        findings.push(finding('MANIFEST_INVALID', MANIFEST, p));
  }
  if (manifest) {
    for (const p of glyphSetProblems(manifest))
      findings.push(finding('MANIFEST_INVALID', MANIFEST, p));
    if (manifest.id === BUILTIN_GLYPH_SET_ID) findings.push(finding('ID_RESERVED', MANIFEST));
    const listed = new Set(Object.values(manifest.glyphs));
    for (const n of listed) if (!entries.has(n)) findings.push(finding('FILE_MISSING', n));
    for (const n of entries.keys())
      if (n !== MANIFEST && !listed.has(n)) findings.push(finding('FILE_NOT_LISTED', n));
  }
  for (const [name, file] of entries)
    if (name !== MANIFEST)
      for (const f of glyphFileFindings(name, file)) findings.push(finding(f.code, name, f.detail));

  const size = [...entries.values()].reduce((n, b) => n + b.length, 0);
  const files = new Map(entries);
  files.delete(MANIFEST);
  const out = review(findings, {
    id: manifest?.id ?? null,
    name: manifest?.name ?? null,
    licence: manifest?.licence ?? null,
    attribution: manifest?.attribution ?? null,
    source: manifest?.source ?? null,
    files: entries.size,
    bytes: size,
  });
  if (findings.length === 0 && manifest && raw) {
    out.review.ok = true;
    return { review: out.review, set: { manifest, manifestBytes: raw, files } };
  }
  return out;
}
