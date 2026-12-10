// Glyph sets for the Mesoamerican tab: a folder with a manifest `set.yaml` and the pictures it names (the Tzolk'in day
// signs). The built-in set ships in `apps/web/static/glyphs/`; a person's own sets live in the data directory. Pure code
// (no `node:`), so the server, the CLI and the web read a manifest and check a file the same way. A manifest is
// untrusted text: it is parsed with the safe YAML of the packs, and no message here echoes what the file said.
import { z } from 'zod';
import { parseYaml } from '../packs/yaml.js';
import { wellFormedDeep } from '../search/well-formed.js';

/** The set the person gets when `charts.mesoamerican.glyph_set` is null or absent. */
export const BUILTIN_GLYPH_SET_ID = 'mesoamerican-daysign';
/** The value of `charts.mesoamerican.glyph_set` that shows no pictures at all. */
export const GLYPH_SET_NONE = 'none';

export const GLYPH_SET_ID_RE = /^[a-z][a-z0-9-]{0,39}$/;
/** A file name in a set folder: no slash, no leading dot, so no path can be built from it. */
export const GLYPH_FILE_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
/** The setting: `none` or the id of a set. */
export const GLYPH_SET_SETTING_RE = /^(none|[a-z][a-z0-9-]{0,39})$/;

export const GLYPH_LIMITS = Object.freeze({
  file_bytes: 256 * 1024,
  /** Entries in a set folder (the manifest, the pictures, a credits file). */
  files_per_set: 40,
  /** Sets the server lists. */
  sets_listed: 40,
  manifest_bytes: 16 * 1024,
});

/**
 * The glyph keys of the built-in pack's `day-signs.yaml` (`tables.default.maya[].glyph`), in the Tzolk'in order. These are the
 * strings the payload carries in `labels.maya[sign].glyph`, so they are the manifest keys and the `:key` of the file route.
 * A test compares this list with the pack, so the two cannot drift apart.
 */
export const GLYPH_KEYS = [
  'tzolkin-imix',
  'tzolkin-ik',
  'tzolkin-akbal',
  'tzolkin-kan',
  'tzolkin-chikchan',
  'tzolkin-kimi',
  'tzolkin-manik',
  'tzolkin-lamat',
  'tzolkin-muluk',
  'tzolkin-ok',
  'tzolkin-chuwen',
  'tzolkin-eb',
  'tzolkin-ben',
  'tzolkin-ix',
  'tzolkin-men',
  'tzolkin-kib',
  'tzolkin-kaban',
  'tzolkin-etznab',
  'tzolkin-kawak',
  'tzolkin-ajaw',
] as const;
export type GlyphKey = (typeof GLYPH_KEYS)[number];

export type GlyphImageType = 'svg' | 'png' | 'webp';
/** The extension a file of each type must have, and the `Content-Type` it is served with. */
export const GLYPH_CONTENT_TYPES: Readonly<Record<GlyphImageType, string>> = Object.freeze({
  svg: 'image/svg+xml',
  png: 'image/png',
  webp: 'image/webp',
});

const text = (max: number) => z.string().trim().min(1).max(max);
/** A glyph key in a manifest or a URL: the shape of a pack id. Which keys are required is `glyphSetProblems`. */
export const GlyphKeyShape = z.string().regex(GLYPH_SET_ID_RE);

export const GlyphSetManifest = z.strictObject({
  id: z
    .string()
    .regex(GLYPH_SET_ID_RE)
    .refine((id) => id !== GLYPH_SET_NONE),
  name: text(120),
  adapter: z.literal('mesoamerican'),
  kind: z.literal('tzolkin-day-signs'),
  /** An SPDX id or a plain statement; shown with the set. */
  licence: text(200),
  attribution: text(500).optional(),
  /** A web address (plain text; `https://`, no spaces), so a page may link it without checking again. */
  source: z
    .string()
    .max(300)
    .regex(/^https:\/\/[^\s<>"']+$/)
    .optional(),
  /** One ink colour: a dark theme may invert the picture. False: coloured art, shown as it is. */
  monochrome: z.boolean(),
  glyphs: z.record(
    GlyphKeyShape,
    z
      .string()
      .regex(GLYPH_FILE_RE)
      .refine((f) => !f.includes('..')),
  ),
});
export type GlyphSetManifest = z.infer<typeof GlyphSetManifest>;

export type ParsedGlyphSetManifest =
  | { ok: true; manifest: GlyphSetManifest }
  | { ok: false; problems: string[] };

// Zod drops a `__proto__` key without a word, so the tree is searched for the reserved names before it is parsed.
const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);
function hasReservedKey(root: unknown): boolean {
  const stack = [root];
  for (let seen = 0; stack.length; ) {
    const v = stack.pop();
    if (++seen > 5000) return true;
    if (typeof v !== 'object' || v === null) continue;
    for (const [k, x] of Object.entries(v)) {
      if (RESERVED.has(k)) return true;
      stack.push(x);
    }
  }
  return false;
}

/** A manifest's text to a checked manifest. The problems are fixed sentences: they name a field, never a value. */
export function parseGlyphSetManifest(yamlText: string): ParsedGlyphSetManifest {
  if (yamlText.length > GLYPH_LIMITS.manifest_bytes)
    return { ok: false, problems: ['set.yaml is larger than 16 KiB.'] };
  const y = parseYaml(yamlText, 'set.yaml');
  if (!y.ok)
    return {
      ok: false,
      problems: ['set.yaml is not valid YAML (one document, no tags, few aliases).'],
    };
  // the input rule (ADR-0156): an escape in the YAML spells a NUL or an unpaired surrogate only once parsed; first, so that a key
  // which becomes `__proto__` once cleaned is still caught below
  const value = wellFormedDeep(y.value);
  if (hasReservedKey(value)) return { ok: false, problems: ['set.yaml: uses a reserved key.'] };
  const r = GlyphSetManifest.safeParse(value);
  if (r.success) return { ok: true, manifest: r.data };
  const problems = r.error.issues.map((i) => {
    const where = typeof i.path[0] === 'string' ? i.path[0] : 'set.yaml';
    return i.code === 'unrecognized_keys'
      ? `${where}: has a field that is not allowed.`
      : `${where}: is missing or not valid.`;
  });
  return { ok: false, problems: [...new Set(problems)] };
}

const EXT = /\.(svg|png|webp)$/;

/**
 * What is wrong with a manifest beyond its shape: the keys must be exactly `glyphKeys` and every file an `.svg`, `.png` or
 * `.webp`. The folder name equalling `manifest.id`, and the files being there, are for the caller (it knows the folder).
 */
export function glyphSetProblems(
  manifest: GlyphSetManifest,
  glyphKeys: readonly string[] = GLYPH_KEYS,
): string[] {
  const out: string[] = [];
  const given = Object.keys(manifest.glyphs);
  const want = new Set(glyphKeys);
  for (const k of glyphKeys)
    if (!Object.hasOwn(manifest.glyphs, k)) out.push(`glyphs: the key ${k} is missing.`);
  if (given.some((k) => !want.has(k))) out.push('glyphs: has a key that the pack does not know.');
  if (given.length > GLYPH_LIMITS.files_per_set) out.push('glyphs: lists too many files.');
  if (Object.values(manifest.glyphs).some((f) => !EXT.test(f)))
    out.push('glyphs: a file is not an .svg, .png or .webp.');
  return out;
}

/** The type a file name's extension asks for. */
export const glyphTypeOfName = (name: string): GlyphImageType | null =>
  (EXT.exec(name)?.[1] as GlyphImageType | undefined) ?? null;

const utf8 = (bytes: Uint8Array): string | null => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
};

const eq = (b: Uint8Array, at: number, s: string) =>
  [...s].every((c, i) => b[at + i] === c.charCodeAt(0));

/** True when the text, after an XML declaration and comments, opens with the `svg` element (or a DOCTYPE, refused later). */
function opensAsSvg(t: string): boolean {
  let i = t.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (;;) {
    while (i < t.length && /\s/.test(t[i] ?? '')) i++;
    const end = t.startsWith('<?', i) ? '?>' : t.startsWith('<!--', i) ? '-->' : '';
    if (!end) break;
    const e = t.indexOf(end, i + 2);
    if (e < 0) return false;
    i = e + end.length;
  }
  if (t.startsWith('<!DOCTYPE', i))
    return /^<!DOCTYPE\s+svg\b/i.test(t.slice(i, i + 32)) && /<(?:[\w.-]+:)?svg[\s>/]/.test(t);
  return /^<(?:[\w.-]+:)?svg[\s>/]/.test(t.slice(i, i + 64));
}

/**
 * What the bytes are, decided by their first bytes and not by the file name: a PNG (signature and an IHDR chunk), a WebP
 * (RIFF, WEBP, a VP8 chunk) or an SVG (UTF-8 text with no NUL byte that opens with the `svg` element). Anything else is null.
 */
export function sniffGlyphImage(bytes: Uint8Array): GlyphImageType | null {
  if (
    bytes.length >= 33 &&
    eq(bytes, 1, 'PNG\r\n\x1a\n') &&
    bytes[0] === 0x89 &&
    eq(bytes, 12, 'IHDR')
  )
    return 'png';
  if (bytes.length >= 20 && eq(bytes, 0, 'RIFF') && eq(bytes, 8, 'WEBPVP8')) return 'webp';
  if (bytes.includes(0)) return null;
  const t = utf8(bytes);
  return t !== null && opensAsSvg(t) ? 'svg' : null;
}

// Character references are decoded first, so `java&#115;cript:` is seen as what a browser would read.
const decodeRefs = (s: string) =>
  s.replace(/&#(?:x([0-9a-f]+)|(\d+));/gi, (_m, h: string | undefined, d: string | undefined) => {
    const n = h ? Number.parseInt(h, 16) : Number(d);
    return n <= 0x10ffff ? String.fromCodePoint(n) : '';
  });
const NS = String.raw`(?:[\w.-]+:)?`;
// What a browser drops from inside a URL (white space and control characters): `java\tscript:` is still `javascript:`.
const BLANK = String.raw`[\s\u0000-\u001f]`;
const JS = [...'javascript'].join(`${BLANK}*`);
const SVG_RULES: readonly (readonly [RegExp, string])[] = [
  [new RegExp(`<\\s*${NS}script\\b`, 'i'), 'a script element'],
  [new RegExp(`<\\s*${NS}(?:foreignObject|iframe|embed|object)\\b`, 'i'), 'an embedded document'],
  [new RegExp(`<\\s*${NS}(?:animate\\w*|set)\\b`, 'i'), 'an animation element'],
  [/<!\s*(?:DOCTYPE|ENTITY)/i, 'a DOCTYPE or an entity'],
  [/&(?!(?:amp|lt|gt|quot|apos);)[\w.:-]+;/, 'an entity reference'],
  [/<\?(?!xml\s)/i, 'a processing instruction'],
  [new RegExp(`${JS}${BLANK}*:`, 'i'), 'a javascript: address'],
  [/[\s"'/]on[a-z]+\s*=/i, 'an event handler attribute'],
  [/@import/i, 'a stylesheet import'],
];

/**
 * What is unsafe in an SVG file's text (empty: nothing found): a script, an embedded document, an animation (it can set a
 * link), a DOCTYPE or entity, a processing instruction, `javascript:`, an `on*=` attribute, a stylesheet import, an `href` or a
 * `url(...)` that points anywhere but `#fragment`. Elements are matched with or without a namespace prefix.
 */
export function checkSvg(svg: string): string[] {
  const t = decodeRefs(svg);
  const out = SVG_RULES.filter(([re]) => re.test(t)).map(([, what]) => `contains ${what}.`);
  const away = (v: string) => !new RegExp(`^${BLANK}*#`).test(v);
  for (const m of t.matchAll(new RegExp(`[\\s"'/]${NS}href\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'gi')))
    if (away(m[1] ?? m[2] ?? '')) {
      out.push('contains a link to somewhere other than #fragment.');
      break;
    }
  for (const m of t.matchAll(/url\(\s*(['"]?)\s*([^)'"]*)/gi))
    if (away(m[2] ?? '')) {
      out.push('contains a url() to somewhere other than #fragment.');
      break;
    }
  return out;
}

export type GlyphFileFindingCode =
  | 'FILE_EMPTY'
  | 'FILE_TOO_LARGE'
  | 'FILE_NOT_IMAGE'
  | 'FILE_TYPE_MISMATCH'
  | 'SVG_UNSAFE';

/**
 * What is wrong with one file of a set, with a code per kind: its size, whether its bytes are what its name says, and (an SVG)
 * `checkSvg`. The sentences are fixed: they never carry what the file holds. This is a reject-list for a picture shown through
 * `<img>` under a locked CSP, not a sanitiser: nothing is rewritten and no SVG is parsed into shapes.
 */
export function glyphFileFindings(
  fileName: string,
  bytes: Uint8Array,
): { code: GlyphFileFindingCode; detail: string }[] {
  if (bytes.length === 0) return [{ code: 'FILE_EMPTY', detail: 'the file is empty.' }];
  if (bytes.length > GLYPH_LIMITS.file_bytes)
    return [{ code: 'FILE_TOO_LARGE', detail: 'the file is larger than 256 KiB.' }];
  const want = glyphTypeOfName(fileName);
  const got = sniffGlyphImage(bytes);
  if (got === null)
    return [{ code: 'FILE_NOT_IMAGE', detail: 'the file is not a PNG, a WebP or an SVG image.' }];
  if (got !== want)
    return [
      { code: 'FILE_TYPE_MISMATCH', detail: 'the file is not the kind of image its name says.' },
    ];
  return got === 'svg'
    ? checkSvg(utf8(bytes) ?? '').map((detail) => ({ code: 'SVG_UNSAFE' as const, detail }))
    : [];
}

/** What is wrong with one file of a set (the sentences of `glyphFileFindings`); empty when it is fine. */
export const glyphFileProblems = (fileName: string, bytes: Uint8Array): string[] =>
  glyphFileFindings(fileName, bytes).map((f) => f.detail);
