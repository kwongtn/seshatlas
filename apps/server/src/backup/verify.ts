// `seshatctl backup verify` (ADR-0152): reads an archive the way a restore would, without extracting it, and says whether it is
// whole. Decrypts (age, with the owner's identity file), takes the gzip layer off, walks the tar, and checks every member
// against the manifest the backup wrote as its last member (sizes and sha256, nothing missing, nothing extra). With `restoreTo`
// it also loads the database part into a scratch database and runs the dbtool verify on it: the proof that the backup restores.
// Nothing here prints a value of the diary: members are named by their path in the archive, tables by name and count.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { type FileHandle, mkdir, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pipeline, Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import type { Env } from '../dbtool/endpoints.js';
import { DbToolError, schemaHash } from '../dbtool/index.js';
import { exists } from '../fs.js';
import { AgeError, decryptedStream, isAgeFile } from './age.js';
import { BackupManifest, MANIFEST } from './manifest.js';
import { parseScratch, type Restored, restoreInto } from './scratch.js';
import { readTar, TarError, type TarSink } from './tar.js';

export interface VerifyBackupOptions {
  /** The age identity (private key) file; needed for a `.age` archive. */
  identity?: string | undefined;
  /** A new SQLite file, or the `postgres://` URL of an empty database: the backup is loaded there and verified. */
  restoreTo?: string | undefined;
  /** The settings (SESHATLAS_DATABASE_SSL, _CA_FILE, _PASSWORD) a PostgreSQL scratch is reached with; default: the process's. */
  env?: Env | undefined;
}

export interface BackupVerdict {
  /** `ok`, `warn` (nothing wrong, but nothing to check it against) or `failed`. */
  status: 'ok' | 'warn' | 'failed';
  file: string;
  encrypted: boolean;
  /** The manifest, when the archive has a readable one. */
  manifest: BackupManifest | null;
  members: number;
  bytes: number;
  /** Members per first path segment: `dump`, `attachments`, `thumbs`, `packs`, or the file's own name. */
  areas: Record<string, number>;
  problems: string[];
  warnings: string[];
  restore: ({ target: 'sqlite' | 'pg' } & Restored) | null;
}

/** What the reader holds in memory: the manifest of the backup, whole. Anything bigger is not one. */
const MANIFEST_CAP = 64 * 1024 * 1024;
/** The members a restore needs on disk: the snapshot, or the dump's files. */
const DATABASE_MEMBER = /^(?:db\.sqlite|dump\/(?:manifest\.json|[a-z][a-z0-9_]*\.ndjson))$/;

const show = (path: string) =>
  JSON.stringify(path.length > 120 ? `${path.slice(0, 117)}...` : path);
const safeName = (path: string) =>
  path !== '' &&
  !path.includes('\0') &&
  !path.includes('\\') &&
  !path.startsWith('/') &&
  path.split('/').every((part) => part !== '' && part !== '.' && part !== '..');

/** The source with its gzip layer taken off when it starts with the gzip magic (1f 8b), whatever the file is called. */
async function ungzipped(source: AsyncIterable<Uint8Array>): Promise<AsyncIterable<Uint8Array>> {
  const it = source[Symbol.asyncIterator]();
  const first: Uint8Array[] = [];
  let head = Buffer.alloc(0);
  while (head.length < 2) {
    const r = await it.next();
    if (r.done) break;
    first.push(r.value);
    head = Buffer.concat(first);
  }
  async function* again(): AsyncGenerator<Uint8Array> {
    yield* first;
    for (let r = await it.next(); !r.done; r = await it.next()) yield r.value;
  }
  if (head[0] !== 0x1f || head[1] !== 0x8b) return again();
  const gunzip = createGunzip();
  // pipeline, not pipe: an error of the layer underneath (a damaged age file) must reach the reader, not leave it waiting
  pipeline(Readable.from(again()), gunzip, () => {});
  return gunzip;
}

/** A failure of the archive itself (a layer or the tar): a problem to report. Anything else is not the archive's and is thrown. */
function damage(e: unknown): string | undefined {
  if (e instanceof TarError) return e.message;
  const code = (e as NodeJS.ErrnoException | undefined)?.code;
  if (e instanceof Error && typeof code === 'string' && code.startsWith('Z_'))
    return `the archive is damaged (gzip: ${e.message})`;
  return undefined;
}

export async function verifyBackup(
  file: string,
  opts: VerifyBackupOptions = {},
): Promise<BackupVerdict> {
  const path = resolve(file);
  if (!(await exists(path))) throw new Error(`${path} does not exist`);
  const encrypted = await isAgeFile(path);
  if (encrypted && !opts.identity)
    throw new AgeError('this backup is encrypted (age): pass --identity <your private key file>');
  const scratch =
    opts.restoreTo === undefined ? undefined : await parseScratch(opts.restoreTo, opts.env);
  // owner-only (mkdtemp makes it 0700); holds the database members while they are checked and loaded, then goes
  const work = scratch ? await mkdtemp(join(tmpdir(), 'seshatlas-verify-')) : undefined;

  const verdict: BackupVerdict = {
    status: 'ok',
    file: path,
    encrypted,
    manifest: null,
    members: 0,
    bytes: 0,
    areas: {},
    problems: [],
    warnings: [],
    restore: null,
  };
  const seen = new Map<string, { bytes: number; sha256: string }>();
  let manifestBytes: Buffer | undefined;
  /** The member being written to `work` right now: closed in `finally` when the read stops in the middle of it. */
  let extracting: FileHandle | undefined;
  const visit = async ({ path: name, size }: { path: string; size: number }) => {
    verdict.members++;
    verdict.bytes += size;
    const area = name.includes('/') ? name.slice(0, name.indexOf('/')) : name;
    verdict.areas[area] = (verdict.areas[area] ?? 0) + 1;
    if (!safeName(name))
      verdict.problems.push(
        `${show(name)}: not a safe member name (absolute, or it climbs out with ..)`,
      );
    const repeated = seen.has(name);
    if (repeated) verdict.problems.push(`${show(name)}: appears twice`);
    const hash = createHash('sha256');
    const hold: Buffer[] | undefined = name === MANIFEST && !repeated ? [] : undefined;
    let held = 0;
    let n = 0;
    let out: FileHandle | undefined;
    if (work && !repeated && DATABASE_MEMBER.test(name)) {
      if (name.startsWith('dump/'))
        await mkdir(join(work, 'dump'), { recursive: true, mode: 0o700 });
      out = extracting = await open(join(work, name), 'wx', 0o600);
    }
    const sink: TarSink = {
      write: async (chunk) => {
        hash.update(chunk);
        n += chunk.length;
        if (hold) {
          held += chunk.length;
          if (held <= MANIFEST_CAP) hold.push(Buffer.from(chunk));
        }
        await out?.write(chunk);
      },
      end: async () => {
        await out?.close();
        extracting = undefined;
        if (!repeated) seen.set(name, { bytes: n, sha256: hash.digest('hex') });
        if (hold && held <= MANIFEST_CAP) manifestBytes = Buffer.concat(hold);
      },
    };
    return sink;
  };

  try {
    let source: AsyncIterable<Uint8Array> = encrypted
      ? await decryptedStream(path, opts.identity as string)
      : createReadStream(path);
    source = await ungzipped(source);
    let readToEnd = true;
    try {
      await readTar(source, visit);
    } catch (e) {
      const problem = damage(e);
      if (problem === undefined) throw e;
      verdict.problems.push(problem);
      readToEnd = false;
    }

    // a cut archive has no manifest to check against (it is the last member): the cut is the one problem
    if (readToEnd || seen.has(MANIFEST)) compare(verdict, seen, manifestBytes);

    if (scratch && work && !verdict.problems.length) {
      const backend = verdict.manifest?.backend ?? (seen.has('db.sqlite') ? 'sqlite' : 'pg');
      try {
        const restored = await restoreInto(scratch, work, backend);
        verdict.restore = { target: scratch.kind, ...restored };
        if (!restored.ok)
          verdict.problems.push('the restored copy does not match the backup (see the table)');
      } catch (e) {
        // the tool's refusals name tables, files and counts, never a value: they are part of the verdict
        if (!(e instanceof DbToolError)) throw e;
        verdict.problems.push(`the restore was refused (${e.code}): ${e.message}`);
      }
    }
  } finally {
    await extracting?.close().catch(() => {});
    if (work) await rm(work, { recursive: true, force: true });
  }
  verdict.status = verdict.problems.length ? 'failed' : verdict.warnings.length ? 'warn' : 'ok';
  return verdict;
}

/** The members that were read, against the manifest that came with them. */
function compare(
  v: BackupVerdict,
  seen: ReadonlyMap<string, { bytes: number; sha256: string }>,
  text: Buffer | undefined,
): void {
  if (text === undefined) {
    if (seen.has(MANIFEST))
      v.problems.push(`${MANIFEST} is larger than ${MANIFEST_CAP} bytes: not a manifest`);
    else if (seen.has('dump/manifest.json'))
      v.problems.push(
        `${MANIFEST} is missing: a PostgreSQL backup always carries it, so this one is cut short or changed`,
      );
    else
      v.warnings.push(
        `no ${MANIFEST}: this archive was made before backups carried one, so nothing records what its members should hold; they were read without error. Use --restore-to to prove the database`,
      );
    return;
  }
  let parsed: ReturnType<typeof BackupManifest.safeParse>;
  try {
    parsed = BackupManifest.safeParse(JSON.parse(text.toString('utf8')));
  } catch {
    v.problems.push(`${MANIFEST} is not valid JSON`);
    return;
  }
  if (!parsed.success) {
    v.problems.push(
      `${MANIFEST} is not a version 1 backup manifest (at ${parsed.error.issues[0]?.path.join('.') || 'the top'})`,
    );
    return;
  }
  const manifest = parsed.data;
  v.manifest = manifest;
  const listed = new Map(manifest.files.map((f) => [f.path, f]));
  if (listed.size !== manifest.files.length) v.problems.push('the manifest lists a member twice');
  for (const f of manifest.files) {
    const got = seen.get(f.path);
    if (!got) v.problems.push(`${show(f.path)}: in the manifest, not in the archive`);
    else if (got.bytes !== f.bytes)
      v.problems.push(`${show(f.path)}: ${got.bytes} bytes, the manifest says ${f.bytes}`);
    else if (got.sha256 !== f.sha256)
      v.problems.push(`${show(f.path)}: does not match its sha256 in the manifest (damaged)`);
  }
  for (const name of seen.keys())
    if (name !== MANIFEST && !listed.has(name))
      v.problems.push(`${show(name)}: in the archive, not in the manifest`);
  const sqlite = seen.has('db.sqlite');
  const dump = seen.has('dump/manifest.json');
  if (manifest.backend === 'sqlite' ? !sqlite || dump : !dump || sqlite)
    v.problems.push(
      `the manifest says the database is ${manifest.backend === 'pg' ? 'a PostgreSQL dump' : 'a SQLite snapshot'}, and the archive holds ${sqlite ? 'db.sqlite' : dump ? 'a dump' : 'neither'}`,
    );
  for (const t of manifest.tables)
    if (!seen.has(`dump/${t.name}.ndjson`))
      v.problems.push(`dump/${t.name}.ndjson: the dump of table ${t.name} is missing`);
  if (manifest.schema_hash !== schemaHash())
    v.warnings.push(
      `made at another schema than this build's (version ${manifest.tool_version}): ${manifest.backend === 'pg' ? 'a PostgreSQL dump can only be imported by the build that made it; restore with that version, then upgrade' : 'it is migrated forward when opened'}`,
    );
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The verdict as the lines `seshatctl backup verify` prints. */
export function renderVerdict(v: BackupVerdict): string {
  const lines = [`${v.file}${v.encrypted ? ' (encrypted with age)' : ''}`];
  const m = v.manifest;
  if (m) {
    const rows = m.tables.reduce((n, t) => n + t.rows, 0);
    lines.push(
      `made by Seshatlas ${m.tool_version} at ${m.created_at}; database: ${m.backend === 'pg' ? `PostgreSQL dump, ${plural(m.tables.length, 'table')}, ${plural(rows, 'row')}` : 'SQLite snapshot'}`,
    );
  }
  const areas = Object.entries(v.areas)
    .map(([name, n]) => `${name} ${n}`)
    .join(', ');
  lines.push(`${plural(v.members, 'member')}, ${v.bytes} bytes: ${areas || 'none'}`);
  const shown = (kind: string, list: string[]) => [
    ...list.slice(0, 20).map((p) => `${kind}: ${p}`),
    ...(list.length > 20 ? [`${kind}: and ${list.length - 20} more`] : []),
  ];
  lines.push(...shown('warning', v.warnings), ...shown('problem', v.problems));
  if (v.status !== 'failed' && m) lines.push('every member matches the manifest');
  if (v.restore) {
    lines.push(
      v.restore.target === 'sqlite'
        ? `restored into a scratch SQLite file${v.restore.kept ? ` (kept: ${v.restore.kept}; the data only, its search index is empty, so it is a proof and not a restore: see m11-backup.md)` : ''}:`
        : 'restored into the scratch PostgreSQL database (still there: drop it when you are done; the data only, its search index is empty, so it is a proof and not a restore):',
      v.restore.report,
    );
  }
  lines.push(
    v.status === 'ok'
      ? 'verdict: ok'
      : v.status === 'warn'
        ? 'verdict: ok, with warnings'
        : 'verdict: FAILED',
  );
  return lines.join('\n');
}
