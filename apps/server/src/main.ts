// Process entry: config (fails closed in production), data dir, migrations, built-in packs, listen.
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { createUser } from './auth/routes.js';
import { currentUser } from './auth/session.js';
import { prepareSetup } from './auth/setup.js';
import { ConfigError, loadConfig } from './config.js';
import { createContext } from './context.js';
import { initEphemeris } from './ephemeris/index.js';
import { Scheduler } from './jobs/scheduler.js';
import { installBuiltins } from './packs/builtin.js';

process.umask(0o077); // everything the server creates is private to its user

async function main(): Promise<void> {
  let config: ReturnType<typeof loadConfig>;
  try {
    config = loadConfig();
  } catch (e) {
    if (e instanceof ConfigError) {
      console.error(e.message);
      process.exit(78); // EX_CONFIG
    }
    throw e;
  }
  const app = createContext(config);
  await installBuiltins(app);
  await initEphemeris({ dataDir: config.dataDir, log: app.log }); // Swiss Ephemeris, or astronomy-engine with a typed reason
  if (config.devPassphrase && !currentUser(app)?.passphrase_hash) {
    await createUser(app, { name: 'Dev', passphrase: config.devPassphrase, tz: config.defaultTz });
    app.log.warn('development user created from SESHATLAS_DEV_PASSPHRASE');
  }
  prepareSetup(app);
  const scheduler = new Scheduler(app);
  scheduler.start();
  const server = serve(
    { fetch: createApp(app).fetch, hostname: config.host, port: config.port },
    (info) =>
      app.log.info(
        { host: config.host, port: info.port, env: config.env, data: config.dataDir },
        'listening',
      ),
  );
  const stop = (signal: string) => {
    app.log.info({ signal }, 'shutting down');
    scheduler.stop();
    server.close(() => {
      app.db.$client.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  // A rejected stream promise from an aborted upload must not take the server down; real bugs still
  // surface as uncaught exceptions, which exit (Docker restarts the container).
  process.on('unhandledRejection', (err) => app.log.error({ err }, 'unhandled rejection'));
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
