// A person's own glyph sets: folders under `<data dir>/glyph-sets/<id>/` (the built-in set is a static file of the web build).
// The folder is the person's, but its content is untrusted: a set is listed and served only when EVERY check passes, and a set
// that fails any check is simply absent (no log line, no reason: P7, nothing about a person's files leaves this module).
// shortcut: synchronous reads, at most 21 files of 256 KiB per set and the verdict cached by file stats; upgrade to async
// reads if sets ever grow beyond that.
import {
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readdirSync,
  readFileSync,
} from 'node:fs';
import {
  BUILTIN_GLYPH_SET_ID,
  GLYPH_CONTENT_TYPES,
  GLYPH_LIMITS,
  GLYPH_SET_ID_RE,
  GLYPH_SET_NONE,
  type GlyphSetManifest,
  type GlyphSetView,
  glyphFileProblems,
  glyphSetProblems,
  parseGlyphSetManifest,
  sniffGlyphImage,
} from '@seshatlas/core';
import { safeJoin } from '../fs.js';

const MANIFEST = 'set.yaml';
/** The `lstat` verdict of a set's picture files, keyed by folder; reused only while the manifest and every file's stats are the same. */
const verdicts = new Map<string, { sig: string; ok: boolean }>();

/** The bytes of a regular file of at most `max` bytes; never through a symlink (`O_NOFOLLOW`); null for anything else. */
function readSmall(path: string, max: number): Buffer | null {
  let fd: number | undefined;
  try {
    if (!lstatSync(path).isFile()) return null; // a FIFO would block `open`
    fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    const st = fstatSync(fd);
    return st.isFile() && st.size <= max ? readFileSync(fd) : null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

type Loaded = { manifest: GlyphSetManifest; dir: string };

/** The manifest of a set that passes every check, with its folder; null otherwise (an unreadable folder is a failed check). */
function load(root: string, id: string): Loaded | null {
  try {
    return check(root, id);
  } catch {
    return null;
  }
}

function check(root: string, id: string): Loaded | null {
  // the built-in id is reserved (that set is the web build's) and `none` is the setting's "no pictures"
  if (!GLYPH_SET_ID_RE.test(id) || id === BUILTIN_GLYPH_SET_ID || id === GLYPH_SET_NONE)
    return null;
  const dir = safeJoin(root, id);
  try {
    // `lstat` does not follow: a symlinked folder is not a directory here
    if (!lstatSync(dir).isDirectory()) return null;
    if (readdirSync(dir).length > GLYPH_LIMITS.files_per_set) return null;
  } catch {
    verdicts.delete(dir);
    return null;
  }
  const text = readSmall(safeJoin(dir, MANIFEST), GLYPH_LIMITS.manifest_bytes)?.toString('utf8');
  if (text === undefined) return null;
  const parsed = parseGlyphSetManifest(text);
  if (!parsed.ok || parsed.manifest.id !== id || glyphSetProblems(parsed.manifest).length)
    return null;
  const manifest = parsed.manifest;
  const names = [...new Set(Object.values(manifest.glyphs))];
  const stats = names.map((n) => lstatSync(safeJoin(dir, n), { throwIfNoEntry: false }));
  if (stats.some((s) => !s?.isFile() || s.size > GLYPH_LIMITS.file_bytes)) return null;
  const sig = `${text}\n${stats.map((s, i) => `${names[i]}:${s?.size}:${s?.mtimeMs}:${s?.ctimeMs}:${s?.ino}`).join('|')}`;
  if (verdicts.get(dir)?.sig !== sig) {
    const ok = names.every((n) => {
      const bytes = readSmall(safeJoin(dir, n), GLYPH_LIMITS.file_bytes);
      return bytes !== null && glyphFileProblems(n, bytes).length === 0;
    });
    verdicts.set(dir, { sig, ok });
  }
  return verdicts.get(dir)?.ok ? { manifest, dir } : null;
}

const view = (m: GlyphSetManifest): GlyphSetView => ({
  id: m.id,
  name: m.name,
  licence: m.licence,
  attribution: m.attribution ?? null,
  source: m.source ?? null,
  monochrome: m.monochrome,
  files: Object.keys(m.glyphs).length,
});

/** The valid sets of the folder, by id, at most `sets_listed`. A missing folder is an empty list. */
export function listGlyphSets(root: string): GlyphSetView[] {
  let names: string[];
  try {
    names = readdirSync(root).sort();
  } catch {
    return [];
  }
  const out: GlyphSetView[] = [];
  for (const id of names) {
    const set = out.length < GLYPH_LIMITS.sets_listed ? load(root, id) : null;
    if (set) out.push(view(set.manifest));
  }
  return out;
}

/** True when `id` names a set that is listed (it passes every check now). */
export const glyphSetValid = (root: string, id: string): boolean => load(root, id) !== null;

/** One picture of a valid set: its bytes, checked again as they are read, and the type its first bytes say (never its name). */
export function glyphPicture(
  root: string,
  id: string,
  key: string,
): { bytes: Buffer; contentType: string } | null {
  const set = load(root, id);
  const name =
    set && Object.hasOwn(set.manifest.glyphs, key) ? set.manifest.glyphs[key] : undefined;
  if (!set || !name) return null;
  const bytes = readSmall(safeJoin(set.dir, name), GLYPH_LIMITS.file_bytes);
  const type = bytes && glyphFileProblems(name, bytes).length === 0 ? sniffGlyphImage(bytes) : null;
  return bytes && type ? { bytes, contentType: GLYPH_CONTENT_TYPES[type] } : null;
}
