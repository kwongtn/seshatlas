// Backups (SPEC §14.2): a `VACUUM INTO` snapshot of the database plus attachments/, thumbs/ and
// packs/ as one tarball (gzip by default), mode 0600. The session secret, mirror, cache and tmp stay
// out: the secret lives in the environment in production, the rest is derived. With an `age`
// recipient configured (SESHATLAS_BACKUP_AGE_RECIPIENT) every archive is encrypted (`.age`, ADR-0025).
import { createWriteStream, type Dirent } from 'node:fs';
import { chmod, mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { newId } from '@seshatlas/core';
import type { AppContext } from '../context.js';
import { exists } from '../fs.js';
import { encryptTo } from './age.js';
import { type TarFile, tarStream } from './tar.js';

export interface BackupOptions {
  /** gzip the tarball (default true). */
  gzip?: boolean;
  /** `age` recipients to encrypt to; default: the configured `SESHATLAS_BACKUP_AGE_RECIPIENT`. */
  recipients?: readonly string[];
}

export interface BackupResult {
  /** Absolute path of the archive. */
  path: string;
  bytes: number;
  files: number;
  encrypted: boolean;
}

/** `seshatlas-backup-<UTC stamp>.tar[.gz][.age]`: the only names retention ever touches. */
const NAME = /^seshatlas-backup-(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z\.tar(\.gz)?(\.age)?$/;

export interface BackupFile {
  name: string;
  bytes: number;
  /** Epoch ms from the stamp in the name. */
  at: number;
  encrypted: boolean;
}

/** Archives in `dir`, newest first; anything else in the folder is ignored. */
export async function listBackups(dir: string): Promise<BackupFile[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return [];
    throw e;
  }
  const out: BackupFile[] = [];
  for (const d of entries) {
    const m = d.isFile() ? NAME.exec(d.name) : null;
    if (!m) continue;
    const [, y, mo, da, h, mi, se] = m.map(Number);
    out.push({
      name: d.name,
      bytes: (await stat(join(dir, d.name))).size,
      at: Date.UTC(y ?? 0, (mo ?? 1) - 1, da, h, mi, se),
      encrypted: m[8] !== undefined,
    });
  }
  return out.sort((a, b) => b.at - a.at || (a.name < b.name ? 1 : -1));
}

/** Deletes all but the newest `keep` archives of `dir`; returns how many went. */
export async function pruneBackups(dir: string, keep: number): Promise<number> {
  const old = (await listBackups(dir)).slice(Math.max(1, keep));
  for (const f of old) await rm(join(dir, f.name), { force: true });
  return old.length;
}

/** Regular files under `root`, as archive paths under `prefix`, sorted; install temp dirs skipped. */
async function filesUnder(root: string, prefix: string): Promise<TarFile[]> {
  if (!(await exists(root))) return [];
  const out: TarFile[] = [];
  for (const d of await readdir(root, { recursive: true, withFileTypes: true })) {
    if (!d.isFile()) continue;
    const rel = join(d.parentPath, d.name)
      .slice(root.length + 1)
      .split('\\')
      .join('/');
    if (rel.startsWith('.tmp/') || rel.startsWith('.trash/') || rel.endsWith('.tmp')) continue;
    out.push({ path: `${prefix}/${rel}`, source: join(d.parentPath, d.name) });
  }
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

export async function backup(
  app: AppContext,
  destDir: string = app.paths.backups,
  opts: BackupOptions = {},
): Promise<BackupResult> {
  const gzip = opts.gzip ?? true;
  const recipients = opts.recipients ?? app.config.backupAgeRecipients;
  const encrypted = recipients.length > 0;
  const dir = resolve(destDir);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const stamp = new Date(app.clock()).toISOString().replace(/[-:]|\.\d+/g, '');
  const path = join(
    dir,
    `seshatlas-backup-${stamp}.tar${gzip ? '.gz' : ''}${encrypted ? '.age' : ''}`,
  );
  if (await exists(path)) throw new Error(`${path} already exists`);

  const snapshot = join(app.paths.tmp, `backup-${newId()}.sqlite`);
  const partial = `${path}.${newId()}.tmp`;
  try {
    await mkdir(app.paths.tmp, { recursive: true, mode: 0o700 });
    app.db.$client.prepare('VACUUM INTO ?').run(snapshot);
    await chmod(snapshot, 0o600);
    const files: TarFile[] = [
      { path: 'db.sqlite', source: snapshot },
      ...(await filesUnder(app.paths.attachments, 'attachments')),
      ...(await filesUnder(app.paths.thumbs, 'thumbs')),
      ...(await filesUnder(app.paths.packs, 'packs')),
    ];
    const out = createWriteStream(partial, { mode: 0o600, flags: 'wx' });
    // The plaintext snapshot sits in <data>/tmp (0600) until the finally block below removes it.
    const zip = gzip ? [createGzip()] : [];
    const seal = encrypted ? [encryptTo(recipients)] : [];
    await pipeline(tarStream(files), ...zip, ...seal, out);
    await rename(partial, path);
    const result = { path, bytes: (await stat(path)).size, files: files.length, encrypted };
    app.log.info(result, 'backup written');
    return result;
  } finally {
    await rm(snapshot, { force: true });
    await rm(partial, { force: true });
  }
}
