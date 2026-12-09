// Everything a handler needs, built once at boot (createContext) and passed down explicitly.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type BucketPolicy, DEFAULT_LEARN_BUCKET, TokenBucket } from './auth/bucket.js';
import { randomToken } from './auth/crypto.js';
import { type ArgonCost, DEFAULT_ARGON_COST } from './auth/passphrase.js';
import { DEFAULT_THROTTLE, LoginThrottle, type ThrottlePolicy } from './auth/throttle.js';
import type { Config } from './config.js';
import type { Db } from './db/exec.js';
import { openDb, privateDir } from './db/open.js';
import type { StorageOptions } from './db/storage-guards.js';
import { createLogger, type Logger } from './log.js';
import { PackRegistry } from './packs/registry.js';

export interface Paths {
  data: string;
  db: string;
  packs: string;
  attachments: string;
  thumbs: string;
  cache: string;
  tmp: string;
  mirror: string;
  backups: string;
  /** A person's own glyph sets (`<data dir>/glyph-sets/<id>/`); not created at boot, not backed up. */
  glyphSets: string;
}

export interface AppContext {
  config: Config;
  db: Db;
  log: Logger;
  /** Epoch milliseconds; tests move it. */
  clock: () => number;
  /** HMAC key for CSRF and feed tokens. */
  secret: Buffer;
  paths: Paths;
  packs: PackRegistry;
  argon: ArgonCost;
  throttle: LoginThrottle;
  /** The learners' routes (ADR-0094): one bucket per session, in estimated milliseconds of compute. */
  learnLimit: TokenBucket;
  /** One-time first-run setup code while nobody has set up (auth/setup.ts); null otherwise. */
  setupCode: string | null;
}

export function dataPaths(dataDir: string): Paths {
  return {
    data: dataDir,
    db: join(dataDir, 'db.sqlite'),
    packs: join(dataDir, 'packs'),
    attachments: join(dataDir, 'attachments'),
    thumbs: join(dataDir, 'thumbs'),
    cache: join(dataDir, 'cache'),
    tmp: join(dataDir, 'tmp'),
    mirror: join(dataDir, 'mirror'),
    backups: join(dataDir, 'backups'),
    glyphSets: join(dataDir, 'glyph-sets'),
  };
}

/** Production requires the secret from the environment; elsewhere one is generated once and kept. */
function loadSecret(config: Config, paths: Paths): Buffer {
  if (config.sessionSecret) return config.sessionSecret;
  const file = join(paths.data, 'session-secret');
  if (!existsSync(file)) writeFileSync(file, randomToken(), { mode: 0o600, flag: 'wx' });
  return Buffer.from(readFileSync(file, 'utf8').trim());
}

export interface ContextOverrides {
  log?: Logger;
  clock?: () => number;
  argon?: ArgonCost;
  throttle?: ThrottlePolicy;
  learnLimit?: BucketPolicy;
  /** Use `:memory:` instead of the data dir database (tests). */
  dbFile?: string;
  /** An already opened database (tests on PostgreSQL pass theirs); it replaces `dbFile` and the data dir database. */
  db?: Db;
  /** What the process entry tells the opener: the server passes `{ server: true, onLockLost }`, seshatctl nothing. */
  storage?: StorageOptions;
}

export async function createContext(config: Config, o: ContextOverrides = {}): Promise<AppContext> {
  const paths = dataPaths(config.dataDir);
  privateDir(paths.data);
  for (const dir of [paths.packs, paths.attachments, paths.thumbs, paths.cache, paths.tmp])
    privateDir(dir);
  const log = o.log ?? createLogger(config.logLevel); // before the database: the opener logs what it waits for
  const db =
    o.db ??
    (o.dbFile !== undefined ? await openDb(o.dbFile) : await openDb(config, paths, log, o.storage));
  try {
    const packs = new PackRegistry(db);
    await packs.load();
    return {
      config,
      db,
      log,
      clock: o.clock ?? Date.now,
      secret: loadSecret(config, paths),
      paths,
      packs,
      argon: o.argon ?? DEFAULT_ARGON_COST,
      throttle: new LoginThrottle(o.throttle ?? DEFAULT_THROTTLE),
      learnLimit: new TokenBucket(o.learnLimit ?? DEFAULT_LEARN_BUCKET),
      setupCode: null,
    };
  } catch (e) {
    // a database opened here is closed here: its pool, and for the server its one-server lock, would outlive the failure
    if (o.db === undefined) await db.close().catch(() => {});
    throw e;
  }
}
