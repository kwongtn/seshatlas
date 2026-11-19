import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config.js';

let dir = '';
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'seshatlas-config-'));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

const load = (extra: Record<string, string>) => loadConfig({ SESHATLAS_ENV: 'test', ...extra });

describe('SESHATLAS_FIELD_KEY (M9)', () => {
  it('is optional', () => {
    expect(load({}).fieldKey).toBeNull();
    expect(load({ SESHATLAS_FIELD_KEY: '' }).fieldKey).toBeNull();
  });

  it('reads 32 bytes of base64, from the variable or from a file', async () => {
    const key = Buffer.alloc(32, 7);
    expect(load({ SESHATLAS_FIELD_KEY: key.toString('base64') }).fieldKey?.equals(key)).toBe(true);
    const file = join(dir, 'field_key');
    await writeFile(file, `${key.toString('base64')}\n`, { mode: 0o600 });
    expect(load({ SESHATLAS_FIELD_KEY_FILE: file }).fieldKey?.equals(key)).toBe(true);
  });

  it('stops the boot on a malformed key with a plain message that does not echo it', () => {
    const bad = Buffer.alloc(24, 9).toString('base64');
    let error: unknown;
    try {
      load({ SESHATLAS_FIELD_KEY: bad });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ConfigError);
    const message = (error as ConfigError).message;
    expect(message).toContain('SESHATLAS_FIELD_KEY');
    expect(message).toContain('openssl rand -base64 32');
    expect(message).not.toContain(bad);
  });
});

describe('SESHATLAS_MAX_USERS (MU.1)', () => {
  it('defaults to 10 and treats empty as unset', () => {
    expect(load({}).maxUsers).toBe(10);
    expect(load({ SESHATLAS_MAX_USERS: '' }).maxUsers).toBe(10);
  });

  it('takes a whole number from 1 to 100', () => {
    expect(load({ SESHATLAS_MAX_USERS: '10' }).maxUsers).toBe(10);
    expect(load({ SESHATLAS_MAX_USERS: ' 100 ' }).maxUsers).toBe(100);
    expect(load({ SESHATLAS_MAX_USERS: '1' }).maxUsers).toBe(1);
  });

  it.each(['0', '101', '-1', '2.5', 'ten', '1e1', '0x10', '+3'])('stops the boot on %s', (v) => {
    let error: unknown;
    try {
      load({ SESHATLAS_MAX_USERS: v });
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).message).toContain('SESHATLAS_MAX_USERS');
  });
});
