import net from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildUrl,
  DB_PASSWORD,
  DEFAULT_PORT,
  explainDockerFailure,
  INITDB_ARGS,
  LABEL,
  MESSAGES,
  main,
  type PgError,
  parseArgs,
  parseContainer,
  parsePort,
  probePostgres,
  RESET_SQL,
  runArgs,
  SERVER_SETTINGS,
  // @ts-expect-error plain .mjs without types
} from './pg.mjs';

const fail = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error as PgError & { exitCode: number };
  }
  throw new Error('expected a PgError');
};

describe('pg.mjs command line', () => {
  it('prints help for no command, help and --help', () => {
    for (const argv of [[], ['help'], ['--help'], ['-h']])
      expect(parseArgs(argv, {}).command).toBe('help');
  });

  it('knows the six commands and defaults to port 55433', () => {
    for (const command of ['up', 'down', 'status', 'psql', 'url', 'reset'])
      expect(parseArgs([command], {})).toEqual({ command, args: [], port: 55433 });
    expect(DEFAULT_PORT).toBe(55433);
  });

  it('takes SESHATLAS_PG_PORT, and refuses what is not a port with exit code 2', () => {
    expect(parseArgs(['up'], { SESHATLAS_PG_PORT: '55434' }).port).toBe(55434);
    expect(parsePort('')).toBe(55433);
    for (const bad of ['abc', '0', '65536', '-1', '55433.5', ' 55433', '5e4']) {
      const error = fail(() => parsePort(bad));
      expect(error.message).toContain('SESHATLAS_PG_PORT');
      expect(error.message).toContain(`"${bad}"`);
      expect(error.exitCode).toBe(2);
    }
  });

  it('passes every psql argument through, dropping only a leading --', () => {
    expect(parseArgs(['psql', '-c', 'select 1'], {}).args).toEqual(['-c', 'select 1']);
    expect(parseArgs(['psql', '--', '-c', 'select 1'], {}).args).toEqual(['-c', 'select 1']);
    expect(parseArgs(['psql', '-At', '--', 'x'], {}).args).toEqual(['-At', '--', 'x']);
  });

  it('refuses an unknown command and stray arguments, with the usage text', () => {
    const unknown = fail(() => parseArgs(['bogus'], {}));
    expect(unknown.message).toMatch(/Unknown command "bogus"[\s\S]*Usage:/);
    expect(unknown.exitCode).toBe(2);
    expect(fail(() => parseArgs(['up', '--force'], {})).message).toContain('takes no arguments');
  });
});

describe('pg.mjs URL and container', () => {
  it('builds the documented URL', () => {
    expect(buildUrl()).toBe('postgres://seshatlas:seshatlas-test@127.0.0.1:55433/postgres');
    expect(buildUrl(55434)).toBe('postgres://seshatlas:seshatlas-test@127.0.0.1:55434/postgres');
  });

  it('creates a loopback-only, RAM-backed container with the test-only settings and the builtin C.UTF-8 locale', () => {
    const args: string[] = runArgs(55433);
    const value = (flag: string) => args.filter((_a, i) => args[i - 1] === flag);
    expect(value('-p')).toEqual(['127.0.0.1:55433:5432']); // never published on every interface
    expect(value('--tmpfs')).toEqual([
      expect.stringMatching(/^\/var\/lib\/postgresql:rw,size=\d+g/),
    ]);
    expect(value('--name')).toEqual(['seshatlas-pg-test']);
    expect(value('--label')).toEqual([`${LABEL}=1`]);
    const env = value('-e');
    expect(env).toContain('POSTGRES_USER=seshatlas');
    expect(env).toContain('POSTGRES_DB=postgres'); // the image would otherwise create a `seshatlas` database
    expect(env).toContain(`POSTGRES_PASSWORD=${DB_PASSWORD}`);
    expect(buildUrl()).toContain(`:${DB_PASSWORD}@`);
    expect(env).toContain(`POSTGRES_INITDB_ARGS=${INITDB_ARGS}`);
    expect(INITDB_ARGS).toBe('--locale-provider=builtin --builtin-locale=C.UTF-8 --encoding=UTF8');
    // The image is the major only, and the server settings come after it as -c arguments.
    const image = args.find((a) => /^postgres:/.test(a));
    expect(image).toBe('postgres:19');
    expect(args.slice(args.indexOf('postgres:19') + 1)).toEqual([
      '-c',
      'fsync=off',
      '-c',
      'synchronous_commit=off',
      '-c',
      'full_page_writes=off',
      '-c',
      'max_connections=200',
    ]);
    expect(SERVER_SETTINGS).toHaveLength(4);
  });

  it('follows SESHATLAS_PG_PORT in the published port', () => {
    expect(runArgs(55437)).toContain('127.0.0.1:55437:5432');
  });

  it('reads the state, port and label out of docker inspect', () => {
    const inspect = (status: string, ports: unknown, labels: unknown) =>
      JSON.stringify([
        {
          State: { Status: status, ExitCode: 0 },
          HostConfig: { PortBindings: ports },
          Config: { Labels: labels },
        },
      ]);
    const bound = { '5432/tcp': [{ HostIp: '127.0.0.1', HostPort: '55433' }] };
    expect(parseContainer(inspect('running', bound, { [LABEL]: '1' }))).toEqual({
      status: 'running',
      exitCode: 0,
      port: 55433,
      ours: true,
    });
    expect(parseContainer(inspect('exited', bound, {}))).toMatchObject({
      status: 'exited',
      ours: false,
    });
    expect(parseContainer(inspect('created', {}, null))).toMatchObject({ port: null, ours: false });
  });
});

describe('pg.mjs reset script', () => {
  it('never drops the system databases, demotes templates first, quotes names and forces sessions off', () => {
    const [demote, drop] = RESET_SQL.trim().split('\n');
    expect(demote).toMatch(/alter database %I is_template false/);
    expect(demote).toContain("not in ('template0', 'template1')");
    expect(drop).toMatch(/drop database %I with \(force\)/);
    expect(drop).toContain("not in ('postgres', 'template0', 'template1')");
    expect(RESET_SQL.match(/\\gexec/g)).toHaveLength(2);
  });
});

describe('pg.mjs friendly errors', () => {
  it('names the port, the variable and the reserved range when the port is taken', () => {
    const output =
      'docker: Error response from daemon: Bind for 127.0.0.1:55433 failed: port is already allocated (in use by node)';
    const message = explainDockerFailure(output, 55433) as string;
    expect(message).toContain('Port 55433 on 127.0.0.1 is already taken');
    expect(message).toContain('SESHATLAS_PG_PORT=55434');
    expect(message).toContain('55440-55442');
    expect(message).toContain('Bind for 127.0.0.1:55433 failed'); // docker's own words survive,
    expect(message).not.toContain('docker: Error response'); // without its lead-in
    expect(
      explainDockerFailure('listen tcp4 127.0.0.1:55433: bind: address already in use'),
    ).toMatch(/already taken/);
  });

  it('explains a failed image pull, and has nothing to say about what it does not know', () => {
    expect(explainDockerFailure('pull access denied for postgres, repository does not exist')).toBe(
      MESSAGES.pullFailed,
    );
    expect(explainDockerFailure('something unexpected')).toBeNull();
  });

  it('tells a missing docker and an unreachable daemon apart, both pointing at kiri', () => {
    expect(MESSAGES.noDocker).toMatch(/`docker` command was not found[\s\S]*kiri/);
    const down = MESSAGES.daemonDown(
      'failed to connect to the docker API at unix:///x.sock; check if the daemon is running',
    );
    expect(down).toContain('Start kiri');
    expect(down).toContain('docker context use kiri');
    expect(down).toContain('failed to connect to the docker API');
  });

  it('tells how to get out of a port mismatch', () => {
    const message = MESSAGES.portMismatch(55433, 55437);
    expect(message).toContain('publishes port 55433');
    expect(message).toContain('asks for 55437');
    expect(message).toContain('pg:down');
  });

  it('gives the timeout in seconds with the log tail', () => {
    expect(MESSAGES.timeout(60, 'LOG LINE')).toMatch(/within 60 s[\s\S]*LOG LINE[\s\S]*pg:down/);
  });
});

describe('pg.mjs main without docker', () => {
  afterEach(() => vi.restoreAllMocks());

  it('prints the URL for `url` without touching docker, even for a port from the environment', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(await main(['url'], { SESHATLAS_PG_PORT: '55436' })).toBe(0);
    expect(log).toHaveBeenCalledWith(
      'postgres://seshatlas:seshatlas-test@127.0.0.1:55436/postgres',
    );
  });

  it('returns 2 for a wrong command line and says why on stderr', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await main(['bogus'], {})).toBe(2);
    expect(error.mock.calls[0]?.[0]).toMatch(/^pg: Unknown command "bogus"/);
  });
});

describe('probePostgres', () => {
  const servers: net.Server[] = [];
  const serve = (onConnection: (socket: net.Socket) => void) =>
    new Promise<number>((resolve) => {
      const server = net.createServer(onConnection).listen(0, '127.0.0.1', () => {
        servers.push(server);
        resolve((server.address() as net.AddressInfo).port);
      });
    });
  afterEach(() => {
    for (const server of servers.splice(0)) server.close();
  });

  it('is true when the one-byte reply to the SSLRequest is N or S, and sends the 8 bytes', async () => {
    for (const reply of ['N', 'S']) {
      let received: number[] = [];
      const port = await serve((socket) =>
        socket.once('data', (data) => {
          received = [...data];
          socket.end(reply);
        }),
      );
      expect(await probePostgres(port)).toBe(true);
      expect(received).toEqual([0, 0, 0, 8, 0x04, 0xd2, 0x16, 0x2f]);
    }
  });

  it('is false for a forwarder that accepts and hangs up, for garbage, and for silence', async () => {
    const hangsUp = await serve((socket) => socket.destroy());
    const garbage = await serve((socket) => socket.once('data', () => socket.end('HTTP/1.1 400')));
    const silent = await serve(() => {});
    expect(await probePostgres(hangsUp)).toBe(false);
    expect(await probePostgres(garbage)).toBe(false);
    expect(await probePostgres(silent, '127.0.0.1', 150)).toBe(false);
  });

  it('is false when nothing listens', async () => {
    const port = await serve(() => {});
    for (const server of servers.splice(0)) await new Promise((r) => server.close(r));
    expect(await probePostgres(port)).toBe(false);
  });
});
