// Pack installation (SPEC §6.1, §6.8, §14.2): one path for built-in and user packs (P4). A file map
// (from readPackDir or the safe zip reader) is validated against the installation, each pack is
// written as a self-contained directory under a temp dir, read back and re-validated, then renamed
// into packs/<kind>/<id>@<version>/ and recorded with its manifest, loaded form and checksum.
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
  AppError,
  type LoadedPack,
  newId,
  normalizePackPath,
  type PackIssue,
  type ProblemDetail,
  parsePack,
} from '@seshatlas/core';
import { diagramAck } from '@seshatlas/core/chartviz';
import { packChecksum, readPackDir } from '@seshatlas/core/node';
import { and, eq, or } from 'drizzle-orm';
import sharp from 'sharp';
import { isMap, parseDocument } from 'yaml';
import type { AppContext } from '../context.js';
import { auditEvents, packs, placements, readings } from '../db/schema.js';
import { diagramGate, isDiagramPack } from '../diagrams/review.js';
import { rederivePlacements, reindexMethodReadings } from '../readings/store.js';
import { serverNow } from '../time.js';
import { type PackRow, refOf } from './registry.js';

export type PackSource = 'builtin' | 'import' | 'user';
export type ConflictChoice = 'replace' | 'rename';

export interface InstallOptions {
  source: PackSource;
  onConflict?: ConflictChoice | undefined;
  /** The importer's acknowledgement (`ack=true`): a diagram pack is not installed without it (CP-3). */
  ack?: boolean | undefined;
}

export interface InstallResult {
  installed: PackRow[];
  /** Packs already installed with identical content (skipped). */
  unchanged: string[];
  warnings: PackIssue[];
}

export function issueToDetail(i: PackIssue): ProblemDetail {
  const d: ProblemDetail = { code: i.code, detail: i.message };
  if (i.pointer !== undefined) d.pointer = i.pointer;
  if (i.file !== undefined) d.file = i.file;
  if (i.line !== undefined) d.line = i.line;
  if (i.column !== undefined) d.column = i.column;
  if (i.hint !== undefined) d.hint = i.hint;
  return d;
}

const ATTRIBUTION = /^(LICENSE|NOTICE|COPYING|AUTHORS)([.-].*)?$|\.(md|txt)$/i;
const inBase = (base: string, path: string) => base === '' || path.startsWith(`${base}/`);
const rel = (base: string, path: string) => (base === '' ? path : path.slice(base.length + 1));
const under = (base: string, ref: string | undefined) =>
  ref === undefined ? undefined : normalizePackPath(base ? `${base}/${ref}` : ref);

/** File-map paths a pack's manifest refers to (images, meanings, method data). */
function referenced(p: LoadedPack, files: ReadonlyMap<string, Uint8Array>): string[] {
  const out: (string | undefined)[] = [];
  if (p.kind === 'deck') {
    out.push(...Object.values(p.images), p.back, p.atlas?.image);
    out.push(under(p.base, p.manifest.images?.map));
    const meanings = p.base ? `${p.base}/meanings/` : 'meanings/';
    for (const path of files.keys())
      if (path.startsWith(meanings) && /^[^/]+\.yaml$/.test(path.slice(meanings.length)))
        out.push(path);
  } else if (p.kind === 'method') {
    const m = p.manifest;
    for (const d of m.data ?? []) out.push(under(p.base, d));
    out.push(under(p.base, m.cast_schema), under(p.base, m.bundle_template));
  }
  return out.filter((x): x is string => x !== undefined && files.has(x));
}

/** The pack's own files, keyed by their path inside its install directory. */
function filesFor(
  p: LoadedPack,
  all: readonly LoadedPack[],
  files: ReadonlyMap<string, Uint8Array>,
): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  const manifestName = `${p.kind}.yaml`;
  const isDirPack = (q: LoadedPack) =>
    q.path === (q.base ? `${q.base}/${q.kind}.yaml` : `${q.kind}.yaml`);
  const others = all.filter((q) => q !== p);
  const keep = new Set<string>([...referenced(p, files)]);
  if (isDirPack(p)) {
    for (const path of files.keys()) {
      if (!inBase(p.base, path) || path.split('/').at(-1) === 'pack.yaml') continue;
      if (others.some((q) => q.path === path)) continue;
      if (others.some((q) => isDirPack(q) && q.base.length > p.base.length && inBase(q.base, path)))
        continue;
      keep.add(path);
    }
  } else {
    for (const path of files.keys())
      if (dirname(path) === (p.base || '.') && ATTRIBUTION.test(path.split('/').at(-1) ?? ''))
        keep.add(path);
  }
  keep.delete(p.path);
  const manifest = files.get(p.path);
  if (manifest) out.set(manifestName, manifest);
  for (const path of [...keep].sort()) {
    const bytes = files.get(path);
    const r = rel(p.base, path);
    if (bytes && r !== manifestName) out.set(r, bytes);
  }
  return out;
}

/** Pack images re-encoded in their own format with metadata dropped (imported packs only). */
async function reencodeImages(map: Map<string, Uint8Array>): Promise<void> {
  for (const [path, bytes] of map) {
    const ext = path.split('.').at(-1)?.toLowerCase();
    const format =
      ext === 'png'
        ? 'png'
        : ext === 'webp'
          ? 'webp'
          : ext === 'jpg' || ext === 'jpeg'
            ? 'jpeg'
            : undefined;
    if (!format) continue;
    try {
      const out = await sharp(bytes, { limitInputPixels: 50_000_000, failOn: 'error' })
        .toFormat(format, format === 'png' ? {} : { quality: 92 })
        .toBuffer();
      map.set(path, new Uint8Array(out));
    } catch {
      throw new AppError('PACK_INVALID', {
        errors: [
          { code: 'IMAGE_UNREADABLE', detail: 'The image could not be decoded', file: path },
        ],
      });
    }
  }
}

const textOf = (b: Uint8Array) => new TextDecoder().decode(b);

/** `foo` -> `foo-2` (or -3 ...), the first id not installed and not in `taken`. */
function freeId(app: AppContext, id: string, taken: Set<string>): string {
  const ns = id.includes('/') ? `${id.slice(0, id.lastIndexOf('/') + 1)}` : '';
  const slug = id.slice(ns.length);
  for (let n = 2; ; n++) {
    const suffix = `-${n}`;
    const candidate = `${ns}${slug.slice(0, 63 - suffix.length)}${suffix}`;
    if (!taken.has(candidate) && !app.packs.all().some((r) => r.pack_id === candidate))
      return candidate;
  }
}

/** Rewrites the ids of the renamed packs (and every reference to them) inside the file map. */
function renameInFiles(
  files: Map<string, Uint8Array>,
  packsInMap: readonly LoadedPack[],
  renames: ReadonlyMap<string, string>,
): Map<string, Uint8Array> {
  const out = new Map(files);
  const edit = (path: string, fn: (doc: ReturnType<typeof parseDocument>) => void) => {
    const bytes = out.get(path);
    if (!bytes) return;
    const doc = parseDocument(textOf(bytes));
    if (!isMap(doc.contents)) return;
    fn(doc);
    out.set(path, new TextEncoder().encode(doc.toString()));
  };
  for (const p of packsInMap) {
    const to = renames.get(p.manifest.id);
    if (to) edit(p.path, (doc) => doc.set('id', to));
    if (p.kind === 'overlay') {
      const target = renames.get(p.manifest.overlay_for);
      if (target) edit(p.path, (doc) => doc.set('overlay_for', target));
    }
    if (p.kind === 'deck' && to) {
      const prefix = p.base ? `${p.base}/meanings/` : 'meanings/';
      for (const path of files.keys())
        if (path.startsWith(prefix)) edit(path, (doc) => doc.set('deck', to));
    }
    // A guide's terms and background files name the guide they belong to (`guide:`).
    if (p.kind === 'guide' && to) {
      for (const dir of ['terms', 'background']) {
        const prefix = p.base ? `${p.base}/${dir}/` : `${dir}/`;
        for (const path of files.keys())
          if (path.startsWith(prefix)) edit(path, (doc) => doc.set('guide', to));
      }
    }
  }
  return out;
}

interface Planned {
  pack: LoadedPack;
  files: Map<string, Uint8Array>;
  checksum: string;
  replaces: PackRow | undefined;
  /** A diagram pack's credits: its audit event holds the acknowledgement (`diagramAck`) in place of the plain details. */
  credits?: Parameters<typeof diagramAck>[1] | undefined;
}

function publisherOf(manifest: object): string | null {
  return (manifest as { publisher?: string }).publisher ?? null;
}

/**
 * True when any reading of ANY account (trashed ones too: they can come back) pins `ref` (id@version) as its deck,
 * spread or method pack, or one of its placements pins it as a deck override. Replacing such a pack would change
 * what those readings say. Answers a yes or no only: how many, and whose, is never told to the admin (P7).
 */
async function pinnedByReadings(app: AppContext, ref: string): Promise<boolean> {
  // scope: the replace guard asks about every account's readings on purpose; it returns a boolean, never a row
  const reading = await app.db.row(
    app.db
      .select({ id: readings.id })
      .from(readings)
      .where(
        or(eq(readings.deck_ref, ref), eq(readings.spread_ref, ref), eq(readings.method_pack, ref)),
      )
      .limit(1),
  );
  return (
    !!reading ||
    // scope: a deck override of any reading, for the same replace guard
    !!(await app.db.row(
      app.db
        .select({ id: placements.id })
        .from(placements)
        .where(eq(placements.deck_override, ref))
        .limit(1),
    ))
  );
}

let installing: Promise<unknown> = Promise.resolve();

/** One install at a time: conflict checks and the directory swap must not interleave. */
export function installPackFiles(
  app: AppContext,
  input: ReadonlyMap<string, Uint8Array>,
  opts: InstallOptions,
): Promise<InstallResult> {
  const run = installing.then(() => install(app, input, opts));
  installing = run.catch(() => undefined);
  return run;
}

async function install(
  app: AppContext,
  input: ReadonlyMap<string, Uint8Array>,
  opts: InstallOptions,
): Promise<InstallResult> {
  let files = new Map(input);
  let parsed = parsePack(files, { installed: app.packs.manifests() });
  if (!parsed.ok) throw new AppError('PACK_INVALID', { errors: parsed.errors.map(issueToDetail) });

  // CP-3: a diagram pack needs the acknowledgement, is reviewed again here and is never renamed (its kind ids carry its id).
  const diagramCredits = diagramGate(
    app,
    opts.source === 'builtin' ? [] : parsed.packs.filter(isDiagramPack),
    { ack: opts.ack, rename: opts.onConflict === 'rename' },
  );

  if (opts.onConflict === 'rename') {
    const renames = new Map<string, string>();
    const taken = new Set<string>();
    for (const p of parsed.packs) {
      const installed = app.packs.all().filter((r) => r.pack_id === p.manifest.id);
      if (installed.length === 0) continue;
      const to = freeId(app, p.manifest.id, taken);
      taken.add(to);
      renames.set(p.manifest.id, to);
    }
    if (renames.size) {
      files = renameInFiles(files, parsed.packs, renames);
      parsed = parsePack(files, { installed: app.packs.manifests() });
      if (!parsed.ok)
        throw new AppError('PACK_INVALID', { errors: parsed.errors.map(issueToDetail) });
    }
  }

  const plans: Planned[] = [];
  const unchanged: string[] = [];
  const conflicts: ProblemDetail[] = [];
  for (const p of parsed.packs) {
    const map = filesFor(p, parsed.packs, files);
    if (opts.source !== 'builtin') await reencodeImages(map);
    const checksum = packChecksum(map);
    const ref = `${p.manifest.id}@${p.manifest.version}`;
    const sameId = app.packs.all().filter((r) => r.pack_id === p.manifest.id);
    const same = sameId.find((r) => r.version === p.manifest.version);
    if (same && same.checksum === checksum) {
      unchanged.push(ref);
      continue;
    }
    const otherKind = sameId.find((r) => r.kind !== p.kind);
    const otherPublisher = sameId.find((r) => publisherOf(r.manifest) !== publisherOf(p.manifest));
    // `publisher` is self-declared, so it cannot vouch for taking over a built-in id (SPEC §6.8).
    const builtin = opts.source !== 'builtin' && sameId.some((r) => r.source === 'builtin');
    if (opts.source === 'builtin' && same && same.source !== 'builtin') {
      unchanged.push(ref); // the person replaced this built-in on purpose; keep theirs
      continue;
    }
    const conflict = otherKind
      ? `${p.manifest.id} is installed as a ${otherKind.kind} pack`
      : otherPublisher
        ? `${p.manifest.id} is installed from another publisher (${publisherOf(otherPublisher.manifest) ?? 'none'})`
        : builtin
          ? `${p.manifest.id} is a built-in pack`
          : same && opts.source !== 'builtin'
            ? `${ref} is installed with different content`
            : undefined;
    if (conflict && (opts.onConflict !== 'replace' || otherKind)) {
      conflicts.push({ code: 'PACK_CONFLICT', detail: conflict, file: p.path });
      continue;
    }
    // MU.3: a replace may not change what a saved reading of any account pins. Identical content never gets here
    // (`unchanged` above); a boot-time refresh of a built-in is not a person's replace.
    if (
      opts.onConflict === 'replace' &&
      opts.source !== 'builtin' &&
      same &&
      (await pinnedByReadings(app, ref))
    ) {
      conflicts.push({
        code: 'PACK_CONFLICT',
        detail: `Saved readings use ${ref}, so it cannot be replaced with different content. Import it as a new version or choose rename.`,
        file: p.path,
      });
      continue;
    }
    plans.push({
      pack: p,
      files: map,
      checksum,
      replaces: same,
      credits: diagramCredits.get(p.manifest.id),
    });
  }
  if (conflicts.length) throw new AppError('PACK_CONFLICT', { errors: conflicts });
  if (plans.length === 0 && opts.source !== 'builtin')
    throw new AppError('PACK_ALREADY_INSTALLED', { detail: unchanged.join(', ') });

  const installed = await commit(app, plans, opts.source);
  return { installed, unchanged, warnings: parsed.warnings };
}

async function writeTree(root: string, map: ReadonlyMap<string, Uint8Array>): Promise<void> {
  for (const [path, bytes] of map) {
    const abs = join(root, ...path.split('/'));
    await mkdir(dirname(abs), { recursive: true, mode: 0o700 });
    await writeFile(abs, bytes, { mode: 0o600, flag: 'wx' });
  }
}

async function commit(app: AppContext, plans: Planned[], source: PackSource): Promise<PackRow[]> {
  const tmpRoot = join(app.paths.packs, '.tmp');
  const trashRoot = join(app.paths.packs, '.trash');
  const staged: { plan: Planned; tmp: string; final: string; dir: string; loaded: LoadedPack }[] =
    [];
  const moved: { final: string; trash?: string }[] = [];
  const tmps: string[] = [];
  let committed = false;
  try {
    for (const plan of plans) {
      const { manifest, kind } = plan.pack;
      const tmp = join(tmpRoot, newId());
      tmps.push(tmp);
      await writeTree(tmp, plan.files);
      // Read the installed form back: it must stand alone as the same, valid pack.
      const back = await readPackDir(tmp);
      const others = app.packs
        .manifests()
        .filter((m) => !(m.id === manifest.id && m.version === manifest.version));
      const again = parsePack(back, { installed: others });
      const loaded = again.ok && again.packs.length === 1 ? again.packs[0] : undefined;
      if (!loaded || loaded.manifest.id !== manifest.id || loaded.kind !== kind)
        throw new AppError('PACK_INVALID', {
          detail: `${manifest.id} does not stand alone as a pack`,
          errors: again.ok ? [] : again.errors.map(issueToDetail),
        });
      const dir = `${['packs', kind, ...manifest.id.split('/')].join('/')}@${manifest.version}`;
      staged.push({
        plan: { ...plan, checksum: packChecksum(back) },
        tmp,
        final: join(app.paths.data, dir),
        dir,
        loaded,
      });
    }
    for (const s of staged) {
      await mkdir(dirname(s.final), { recursive: true, mode: 0o700 });
      const trash = join(trashRoot, newId());
      const entry: { final: string; trash?: string } = { final: s.final };
      try {
        await mkdir(trashRoot, { recursive: true, mode: 0o700 });
        await rename(s.final, trash);
        entry.trash = trash;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
      }
      moved.push(entry);
      await rename(s.tmp, s.final);
    }
    const at = await serverNow(app);
    // sequential: the statements of a transaction run one after the other
    const rows = await app.db.tx(async (tx) => {
      const out = [];
      for (const s of staged) {
        const { manifest, kind } = s.loaded;
        const row = {
          pack_id: manifest.id,
          version: manifest.version,
          kind,
          source,
          installed_at: at,
          enabled: true,
          checksum: s.plan.checksum,
          manifest,
          loaded: s.loaded,
          dir: s.dir,
        };
        await tx.exec(
          tx
            .delete(packs)
            .where(and(eq(packs.pack_id, manifest.id), eq(packs.version, manifest.version))),
        );
        await tx.exec(tx.insert(packs).values(row));
        if (source !== 'builtin')
          await tx.exec(
            tx.insert(auditEvents).values({
              id: newId(),
              user_id: null,
              actor: 'user',
              action: s.plan.replaces ? 'pack.replace' : 'pack.import',
              target_type: 'pack',
              target_id: refOf(row),
              details: s.plan.credits
                ? diagramAck(
                    { id: manifest.id, version: manifest.version, hash: row.checksum },
                    s.plan.credits,
                  )
                : { kind, checksum: row.checksum, source },
              created_at: at,
            }),
          );
        out.push(row);
      }
      return out;
    });
    committed = true;
    await app.packs.reload();
    // P3: orientation keys are a cache of the pinned deck; a replaced deck re-derives them.
    for (const st of staged)
      if (st.plan.replaces && st.loaded.kind === 'deck')
        await rederivePlacements(app, refOf(st.plan.replaces));
    // ADR-0045: search text of cast readings carries the pack's names; rebuild it when a method pack changed.
    for (const adapter of new Set(
      staged.flatMap((st) => (st.loaded.kind === 'method' ? [st.loaded.manifest.adapter] : [])),
    ))
      await reindexMethodReadings(app, adapter);
    for (const m of moved) if (m.trash) await rm(m.trash, { recursive: true, force: true });
    return rows;
  } catch (error) {
    // From the COMMIT on the rows name the new files: a later failure (reload, re-derive, reindex) must not remove them.
    if (committed) throw error;
    for (const m of moved.reverse()) {
      await rm(m.final, { recursive: true, force: true }).catch(() => undefined);
      if (m.trash) await rename(m.trash, m.final).catch(() => undefined);
    }
    for (const t of tmps) await rm(t, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }
}
