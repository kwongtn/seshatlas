// Process entry: config (fails closed in production), data dir, database and its migrations, built-in packs, listen.
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { bootAccounts, hasPassphrase } from './auth/accounts.js';
import { createUser } from './auth/routes.js';
import { prepareSetup } from './auth/setup.js';
import { ConfigError, loadConfig, storageSummary } from './config.js';
import { type AppContext, createContext } from './context.js';
import { StorageGuardError, StorageUnavailableError } from './db/storage-guards.js';
import { initEphemeris } from './ephemeris/index.js';
import { Scheduler } from './jobs/scheduler.js';
import { createLogger } from './log.js';
import { installBuiltins } from './packs/builtin.js';

process.umask(0o077); // everything the server creates is private to its user

const EX_CONFIG = 78;

/**
 * Says why the boot failed and exits. A refusal to start (a configuration, a guard of db/storage-guards.ts) is 78 and
 * prints its message; storage that cannot be used is 1 and prints its message; both messages are written to be shown:
 * no value, no connection string. Anything else is a bug and prints whole.
 */
function fatal(e: unknown): never {
  if (e instanceof ConfigError || e instanceof StorageGuardError) {
    console.error(e.message);
    process.exit(EX_CONFIG);
  }
  console.error(e instanceof StorageUnavailableError ? e.message : e);
  process.exit(1);
}

async function main(): Promise<void> {
  const config = loadConfig();
  const log = createLogger(config.logLevel);
  // Set as the boot goes; the shutdown below works with whatever exists when it is called
  let app: AppContext | undefined;
  let scheduler: Scheduler | undefined;
  let server: ReturnType<typeof serve> | undefined;
  let stopping = false;
  /**
   * In order: no new jobs, no new requests and the ones in flight finished, then the database (on PostgreSQL its
   * pool, then the one-server lock), then exit. Once: a signal during a shutdown that a lost lock began changes nothing.
   */
  const shutdown = (reason: string, code: number) => {
    if (stopping) return;
    stopping = true;
    log.info({ reason }, 'shutting down');
    setTimeout(() => process.exit(1), 10_000).unref();
    scheduler?.stop();
    const closeDatabase = () =>
      (app ? app.db.close() : Promise.resolve()).then(
        () => process.exit(code),
        (err: unknown) => {
          log.error({ err }, 'closing the database failed');
          process.exit(1);
        },
      );
    if (server) server.close(() => void closeDatabase());
    else void closeDatabase();
  };
  app = await createContext(config, {
    log,
    // The server holds the one-server lock on PostgreSQL; when it is lost for good another server has it, so stop
    storage: {
      server: true,
      onLockLost: (why) => {
        log.error({ why }, 'the one-server lock was lost');
        shutdown('lock lost', 1);
      },
    },
  });
  await installBuiltins(app);
  await initEphemeris({ dataDir: config.dataDir, log: app.log }); // Swiss Ephemeris, or astronomy-engine with a typed reason
  await bootAccounts(app);
  if (config.devPassphrase && !(await hasPassphrase(app.db))) {
    await createUser(app, {
      name: 'Dev',
      username: 'dev',
      passphrase: config.devPassphrase,
      tz: config.defaultTz,
    });
    app.log.warn('development admin "dev" created from SESHATLAS_DEV_PASSPHRASE');
  }
  await prepareSetup(app);
  scheduler = new Scheduler(app);
  await scheduler.start();
  server = serve(
    { fetch: createApp(app).fetch, hostname: config.host, port: config.port },
    (info) =>
      log.info(
        {
          host: config.host,
          port: info.port,
          env: config.env,
          data: config.dataDir,
          storage: storageSummary(config),
        },
        'listening',
      ),
  );
  // A rejected stream promise from an aborted upload must not take the server down; real bugs still
  // surface as uncaught exceptions, which exit (Docker restarts the container).
  process.on('unhandledRejection', (err) => log.error({ err }, 'unhandled rejection'));
  // The first signal stops in order. A second one means nobody will wait for the requests still in flight: exit now (1).
  const onSignal = (signal: string) => {
    if (!stopping) return shutdown(signal, 0);
    log.warn({ reason: signal }, 'a second signal: exiting at once');
    process.exit(1);
  };
  process.on('SIGINT', () => onSignal('SIGINT'));
  process.on('SIGTERM', () => onSignal('SIGTERM'));
}

main().catch(fatal);
