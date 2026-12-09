// createContext (N6 of the review of the boot): a database it opened is closed when a later step fails, so a seshatctl run
// does not wait for the pool's idle timeout and a server does not keep its one-server lock; one it was handed stays its owner's.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from './config.js';
import { createContext } from './context.js';
import type { Db } from './db/exec.js';

// An opened database that is no database: the step after the opener (loading the packs) cannot use it, and fails
const opened = vi.hoisted(() => ({ close: vi.fn(async () => {}) }));
// db-access-ok: the one test that replaces the opener, to make the step after it fail
vi.mock('./db/open.js', async (original) => ({
  ...(await original<typeof import('./db/open.js')>()),
  openDb: vi.fn(async () => opened),
}));

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'seshatlas-context-'));
  opened.close.mockClear();
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const configFor = () =>
  loadConfig({ SESHATLAS_ENV: 'test', SESHATLAS_DATA_DIR: dir, SESHATLAS_LOG_LEVEL: 'silent' });

describe('createContext when a step after the opener fails', () => {
  it('closes the database it opened, and throws the failure of that step', async () => {
    const failure = await createContext(configFor()).catch((e) => e);
    expect(failure).toBeInstanceOf(Error);
    expect(opened.close).toHaveBeenCalledTimes(1);
  });

  it('does not let a failing close hide the failure that caused it', async () => {
    opened.close.mockRejectedValueOnce(new Error('the close failed too'));
    const failure = await createContext(configFor()).catch((e) => e);
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).not.toBe('the close failed too');
    expect(opened.close).toHaveBeenCalledTimes(1);
  });

  it('leaves a database it was handed to its owner', async () => {
    const mine = { close: vi.fn(async () => {}) } as unknown as Db;
    await expect(createContext(configFor(), { db: mine })).rejects.toThrow();
    expect(mine.close).not.toHaveBeenCalled();
    expect(opened.close).not.toHaveBeenCalled();
  });
});
