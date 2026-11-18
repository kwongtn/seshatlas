// Multi-user (MU) helpers for the e2e suite: a second account without the invitation flow (MU.2 owns that screen).
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { REPO } from './paths.js';

export interface Account {
  id: string;
  name: string;
  username: string;
  passphrase: string;
}

/** Inserts an account into the server's database (`dataDir` of `startServer`); it can then log in with its username. */
export function addAccount(
  dataDir: string,
  a: Account & { role?: 'admin' | 'member' },
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        join(REPO, 'e2e/harness/mu-add-user.mjs'),
        REPO,
        dataDir,
        a.name,
        a.username,
        a.role ?? 'member',
        a.id,
      ],
      {
        env: {
          PATH: process.env.PATH ?? '',
          HOME: process.env.HOME ?? '',
          MU_PASSPHRASE: a.passphrase,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let out = '';
    child.stdout?.on('data', (c: Buffer) => {
      out += c.toString('utf8');
    });
    child.stderr?.on('data', (c: Buffer) => {
      out += c.toString('utf8');
    });
    child.once('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`mu-add-user exited ${code}:\n${out}`)),
    );
  });
}
