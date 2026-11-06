import { describe, expect, it } from 'vitest';
import { ConfigError, resolveConfig } from './config.js';

const TOKEN = 'slk_abcdefghijklmnopqrstuvwxyz0123';
const run = (env: Record<string, string>, files: Record<string, string> = {}) =>
  resolveConfig({ env, home: '/home/u', readFile: (p) => files[p] });

describe('resolveConfig', () => {
  it('defaults to localhost and takes the token from the environment', () => {
    expect(run({ SESHATLAS_TOKEN: ` ${TOKEN}\n` })).toEqual({
      url: 'http://localhost:8787',
      token: TOKEN,
      warnings: [],
    });
  });

  it('reads the first line of SESHATLAS_TOKEN_FILE, then of the default file', () => {
    expect(run({ SESHATLAS_TOKEN_FILE: '/t' }, { '/t': `${TOKEN}\nignored\n` }).token).toBe(TOKEN);
    expect(run({}, { '/home/u/.config/seshatlas/token': `${TOKEN}\r\n` }).token).toBe(TOKEN);
  });

  it('prefers SESHATLAS_TOKEN over the files', () => {
    expect(
      run({ SESHATLAS_TOKEN: TOKEN, SESHATLAS_TOKEN_FILE: '/t' }, { '/t': 'other' }).token,
    ).toBe(TOKEN);
  });

  it.each([
    [{}, 'No token'],
    [{ SESHATLAS_TOKEN_FILE: '/missing' }, 'does not exist'],
    [{ SESHATLAS_TOKEN: TOKEN, SESHATLAS_URL: 'ftp://x' }, 'http:// or https://'],
    [{ SESHATLAS_TOKEN: TOKEN, SESHATLAS_URL: 'nope' }, 'not a valid URL'],
    [{ SESHATLAS_TOKEN: TOKEN, SESHATLAS_URL: 'https://u:p@x.test' }, 'user name or password'],
    [{ SESHATLAS_TOKEN: 'a b' }, 'whitespace'],
    [{ SESHATLAS_TOKEN: TOKEN, SESHATLAS_URL: 'http://seshatlas.example.com' }, 'plain http'],
  ])('refuses %j', (env, message) => {
    expect(() => run(env)).toThrow(ConfigError);
    expect(() => run(env)).toThrow(message);
  });

  it('allows plain http to loopback, and elsewhere only when told to', () => {
    for (const host of ['localhost:1', '127.0.0.1:1', '[::1]:1']) {
      expect(run({ SESHATLAS_TOKEN: TOKEN, SESHATLAS_URL: `http://${host}/` }).url).toBe(
        `http://${host}`,
      );
    }
    const env = { SESHATLAS_TOKEN: TOKEN, SESHATLAS_URL: 'http://nas.lan' };
    expect(run({ ...env, SESHATLAS_ALLOW_INSECURE: '1' }).url).toBe('http://nas.lan');
    expect(
      run({ SESHATLAS_TOKEN: TOKEN, SESHATLAS_URL: 'https://seshatlas.example.com' }).warnings,
    ).toEqual([]);
  });

  it('warns, without the token, when the token has an unexpected shape', () => {
    const { warnings } = run({ SESHATLAS_TOKEN: 'short-token' });
    expect(warnings).toHaveLength(1);
    expect(warnings.join()).not.toContain('short-token');
  });

  it('never puts the token in an error message', () => {
    const secret = 'sl k_secret value';
    try {
      run({ SESHATLAS_TOKEN: secret });
    } catch (err) {
      expect((err as Error).message).not.toContain('secret');
    }
  });
});
