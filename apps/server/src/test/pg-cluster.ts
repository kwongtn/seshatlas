// A PostgreSQL server that the boot tests (ADR-0148) make scratch databases on: the shared test container, or the container
// of a test's own, named by SESHATLAS_TEST_OUTAGE_CONTAINER, where a test may stop PostgreSQL or end a backend. Nothing
// destructive runs anywhere else (docs/handoffs/m11-boot.md).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg'; // db-access-ok: test infrastructure that makes and drops its own scratch databases
import { SERVER_LOCK_KEY } from '../db/pg-locks.js';
import { prefixFromEnv } from './pg-scratch.js';

const run = promisify(execFile);

/** Scratch databases on one server, each reached on a session of its own: nothing here keeps a connection between calls. */
export class Cluster {
  private readonly names: string[] = [];
  constructor(readonly url: string) {}

  urlOf(name: string, password?: string): string {
    const u = new URL(this.url);
    u.pathname = `/${name}`;
    if (password !== undefined) u.password = password;
    return u.toString();
  }

  async ask(name: string, text: string, values?: unknown[]): Promise<Record<string, unknown>[]> {
    const client = new pg.Client({ connectionString: this.urlOf(name) }); // db-access-ok: one statement on a session of its own
    client.on('error', () => {});
    await client.connect();
    try {
      return (await client.query(text, values)).rows as Record<string, unknown>[];
    } finally {
      await client.end().catch(() => {});
    }
  }

  /** A database of its own, empty (template0) or a copy of `template`; `dropAll` removes it. */
  async create(template = 'template0'): Promise<string> {
    const name = `${prefixFromEnv()}${process.pid}_${Date.now().toString(36)}_${this.names.length}`; // the sweep of pg-scratch.ts collects what a killed run leaves
    await this.ask('postgres', `CREATE DATABASE "${name}" TEMPLATE ${template}`);
    this.names.push(name);
    return name;
  }

  /** The backends that hold the one-server lock in `name`. */
  async holders(name: string): Promise<number[]> {
    const rows = await this.ask(
      name,
      `SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND objsubid = 1 AND granted
         AND database = (SELECT oid FROM pg_database WHERE datname = $1) AND classid = $2 AND objid = $3`,
      [name, Number(SERVER_LOCK_KEY >> 32n), Number(SERVER_LOCK_KEY & 0xffffffffn)],
    );
    return rows.map((r) => Number(r.pid));
  }

  async dropAll(): Promise<void> {
    for (const name of this.names.splice(0))
      await this.ask('postgres', `DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`).catch(() => {});
  }
}

/** The server inside the container `container`: its login and port come from the container itself (`docker inspect`, `docker port`). */
export async function outageCluster(container: string): Promise<Cluster> {
  const docker = (...args: string[]) => run('docker', args);
  const { stdout: running } = await docker('inspect', '-f', '{{.State.Running}}', container);
  if (running.trim() !== 'true') throw new Error(`the container ${container} is not running`);
  const { stdout: env } = await docker('inspect', '-f', '{{json .Config.Env}}', container);
  const login = new Map(
    (JSON.parse(env) as string[]).map((line) => [
      line.split('=')[0],
      line.slice(line.indexOf('=') + 1),
    ]),
  );
  const { stdout: ports } = await docker('port', container, '5432/tcp');
  const port = /:(\d+)$/m.exec(ports)?.[1];
  return new Cluster(
    `postgres://${login.get('POSTGRES_USER')}:${login.get('POSTGRES_PASSWORD')}@127.0.0.1:${port}/postgres`,
  );
}
