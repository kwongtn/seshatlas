// The Storage block of Settings (M11.4): where the diary is kept, read-only. SQLite shows the file size; PostgreSQL shows the host,
// port, database, TLS mode, pool, version, migrations, the one-server lock and whether it answered, and says that a backup is a dump.
import { AppError, type StorageInfo } from '@seshatlas/core';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { i18n } from '../i18n/index.svelte.js';
import StorageSection from './StorageSection.svelte';

afterEach(() => {
  i18n.locale = 'en';
});

type Postgres = Extract<StorageInfo, { backend: 'postgres' }>;
const sqlite = (file_bytes: number | null = 1_572_864): StorageInfo => ({
  backend: 'sqlite',
  file_bytes,
});
const postgres = (over: Partial<Postgres> = {}): StorageInfo => ({
  backend: 'postgres',
  host: 'db.internal',
  port: 5432,
  database: 'diary',
  tls: 'verify-full',
  pool_max: 4,
  reachable: true,
  server_version: '19.0',
  migrations: 59,
  server_lock_held: true,
  ...over,
});

/** The value beside a label, in the definition list. */
const valueBeside = (label: string) => {
  const row = screen.getByText(label, { selector: 'dt' }).closest('.row') as HTMLElement;
  return within(row).getByRole('definition');
};

function show(info: StorageInfo | AppError) {
  const api = installFakeApi({
    'GET /api/settings/storage': () => {
      if (info instanceof AppError) throw info;
      return info;
    },
  });
  render(StorageSection);
  return api;
}

describe('StorageSection on SQLite', () => {
  it('says the diary is one file, and how big it is, and nothing about a server', async () => {
    const api = show(sqlite());
    expect(await screen.findByRole('heading', { name: 'Storage' })).toBeInTheDocument();
    // the heading shows while the answer is still on its way: wait for the answer itself
    expect(
      await screen.findByText(/Your diary is one file in the data folder/),
    ).toBeInTheDocument();
    expect(api.callsTo('GET /api/settings/storage')).toHaveLength(1);
    expect(valueBeside('Database')).toHaveTextContent('SQLite');
    expect(valueBeside('Database file')).toHaveTextContent('1.5MB');
    for (const absent of ['Server', 'Port', 'Connection', 'Schema', 'One-server lock'])
      expect(screen.queryByText(absent, { selector: 'dt' })).not.toBeInTheDocument();
    expect(screen.queryByText(/portable dump/)).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('says so when the file size cannot be read', async () => {
    show(sqlite(null));
    expect(await screen.findByText('Not readable')).toBeInTheDocument();
  });
});

describe('StorageSection on PostgreSQL', () => {
  it('shows where the database is, what it says about itself, and that a backup is a dump', async () => {
    show(postgres());
    expect(await screen.findByText(/Your diary is in a PostgreSQL database/)).toBeInTheDocument();
    expect(valueBeside('Database')).toHaveTextContent('PostgreSQL 19.0');
    expect(valueBeside('Server')).toHaveTextContent('db.internal');
    expect(valueBeside('Port')).toHaveTextContent('5432');
    expect(valueBeside('Database name')).toHaveTextContent('diary');
    expect(valueBeside('Connection')).toHaveTextContent(
      'Encrypted, and the server’s certificate and name are checked',
    );
    expect(valueBeside('Connection pool')).toHaveTextContent('Up to 4 connections');
    expect(valueBeside('Schema')).toHaveTextContent('59 migrations applied');
    expect(valueBeside('One-server lock')).toHaveTextContent(
      'Held: a second server cannot start on this database',
    );
    expect(valueBeside('Status')).toHaveTextContent('Reachable');
    // the backup warning: there is no database file in the data folder to copy
    expect(screen.getByText(/copying the folder does not back them up/)).toBeInTheDocument();
    expect(screen.getByText(/portable dump of the diary/)).toBeInTheDocument();
    expect(screen.getByText(/seshatctl backup/)).toBeInTheDocument();
    expect(screen.queryByText('Database file')).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it.each([
    ['off', 'Not encrypted'],
    ['require', 'Encrypted, but the server’s certificate is not checked'],
    ['verify-full', 'Encrypted, and the server’s certificate and name are checked'],
    ['verify-ca', 'verify-ca'], // a mode this build does not know is shown as the server sent it
  ])('says what the TLS mode %s means in one line', async (tls, line) => {
    show(postgres({ tls }));
    await screen.findByText('Connection', { selector: 'dt' });
    expect(valueBeside('Connection')).toHaveTextContent(line);
  });

  it('says plainly when the one-server lock is not held, and when the migrations cannot be read', async () => {
    show(postgres({ server_lock_held: false, migrations: null }));
    await screen.findByText('One-server lock', { selector: 'dt' });
    expect(valueBeside('One-server lock')).toHaveTextContent(
      'Not held: nothing stops a second server from starting on this database',
    );
    expect(valueBeside('Schema')).toHaveTextContent('Not readable with this login');
  });

  it('says one migration in the singular', async () => {
    show(postgres({ migrations: 1 }));
    await screen.findByText('Schema', { selector: 'dt' });
    expect(valueBeside('Schema')).toHaveTextContent('1 migration applied');
  });

  it('says the database is not reachable, and leaves out what only a reachable one can say', async () => {
    show(
      postgres({
        reachable: false,
        server_version: null,
        migrations: null,
        server_lock_held: null,
      }),
    );
    await screen.findByText('Status', { selector: 'dt' });
    expect(valueBeside('Status')).toHaveTextContent('Not reachable right now');
    expect(valueBeside('Database')).toHaveTextContent('PostgreSQL');
    expect(valueBeside('Database')).not.toHaveTextContent('19');
    expect(screen.queryByText('Schema', { selector: 'dt' })).not.toBeInTheDocument();
    expect(screen.queryByText('One-server lock', { selector: 'dt' })).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('reads in Simplified Chinese too, with no axe violations', async () => {
    i18n.locale = 'zh-CN';
    show(postgres({ tls: 'require' }));
    expect(await screen.findByRole('heading', { name: '存储' })).toBeInTheDocument();
    await screen.findByText('数据库', { selector: 'dt' });
    expect(valueBeside('数据库')).toHaveTextContent('PostgreSQL 19.0');
    expect(valueBeside('连接')).toHaveTextContent('已加密，但不检查服务器的证书');
    expect(valueBeside('连接池')).toHaveTextContent('最多 4 个连接');
    expect(valueBeside('数据库结构')).toHaveTextContent('已应用 59 次迁移');
    expect(screen.getByText(/seshatctl backup/)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('StorageSection when the server refuses or fails', () => {
  it('a member who got here anyway is told calmly, with no retry', async () => {
    show(new AppError('ADMIN_ONLY'));
    expect(await screen.findByText('Only an administrator can do this')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument();
  });

  it('a failure can be tried again', async () => {
    const user = userEvent.setup();
    let attempt = 0;
    installFakeApi({
      'GET /api/settings/storage': () => {
        attempt += 1;
        if (attempt === 1) throw new AppError('INTERNAL');
        return sqlite();
      },
    });
    render(StorageSection);
    await user.click(await screen.findByRole('button', { name: /try again|retry/i }));
    expect(await screen.findByText('1.5MB')).toBeInTheDocument();
  });
});
