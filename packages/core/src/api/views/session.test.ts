// The session and login contract that MU.1 extended (docs/handoffs/mu-contracts.md sections 3 and 4): additive only.
import { describe, expect, it } from 'vitest';
import { AppError, ERRORS } from '../../errors.js';
import { foldUsername, isUsername, LoginBody, SessionInfo } from './session.js';

describe('usernames', () => {
  it('folds to trimmed lower case, compatibility-normalised', () => {
    expect(foldUsername('  Ada.Lovelace ')).toBe('ada.lovelace');
    expect(foldUsername('ＡＤＡ')).toBe('ada'); // full-width letters
  });

  it('accepts 3 to 32 of a-z 0-9 . _ - and nothing else', () => {
    for (const ok of ['ada', 'a.b', 'a_b-c.9', 'x'.repeat(32), '123'])
      expect(isUsername(ok), ok).toBe(true);
    for (const bad of ['', 'ab', 'x'.repeat(33), 'Ada', 'a b', 'añb', 'a/b', '名字名字', 'a@b'])
      expect(isUsername(bad), bad).toBe(false);
  });
});

describe('LoginBody', () => {
  it('keeps taking the passphrase alone, and takes an optional username', () => {
    expect(LoginBody.parse({ passphrase: 'x' })).toEqual({ passphrase: 'x' });
    expect(LoginBody.parse({ username: 'ada', passphrase: 'x' })).toEqual({
      username: 'ada',
      passphrase: 'x',
    });
  });

  it('stays strict', () => {
    expect(LoginBody.safeParse({ passphrase: 'x', role: 'admin' }).success).toBe(false);
  });
});

describe('SessionInfo', () => {
  it('still parses the shapes the web fixtures have', () => {
    expect(SessionInfo.safeParse({ state: 'logged_out', csrf_token: 'c' }).success).toBe(true);
    expect(
      SessionInfo.safeParse({
        state: 'logged_in',
        csrf_token: 'c',
        user: { name: 'Ada', ui_locale: 'en' },
      }).success,
    ).toBe(true);
  });

  it('carries username_required, and the username and role of the person', () => {
    expect(
      SessionInfo.parse({ state: 'logged_out', csrf_token: 'c', username_required: true }),
    ).toMatchObject({ username_required: true });
    const s = SessionInfo.parse({
      state: 'logged_in',
      csrf_token: 'c',
      user: { name: 'Ada', ui_locale: 'en', username: 'ada', role: 'admin' },
    });
    expect(s).toMatchObject({ user: { username: 'ada', role: 'admin' } });
    expect(
      SessionInfo.safeParse({
        state: 'logged_in',
        csrf_token: 'c',
        user: { name: 'Ada', ui_locale: 'en', role: 'owner' },
      }).success,
    ).toBe(false);
  });
});

describe('the account id (MU.3)', () => {
  it('is optional on the session user, so older fixtures still parse, and a string when present', () => {
    const user = { name: 'Ada', ui_locale: 'en' };
    const logged = { state: 'logged_in', csrf_token: 'c' };
    expect(SessionInfo.safeParse({ ...logged, user }).success).toBe(true);
    expect(SessionInfo.parse({ ...logged, user: { ...user, id: 'u1' } })).toMatchObject({
      user: { id: 'u1' },
    });
    expect(SessionInfo.safeParse({ ...logged, user: { ...user, id: 7 } }).success).toBe(false);
  });
});

describe('error codes of MU.1', () => {
  it.each([
    ['ADMIN_ONLY', 403],
    ['LAST_ADMIN', 409],
    ['USERNAME_TAKEN', 409],
    ['USERNAME_INVALID', 422],
  ] as const)('%s answers %i with a generic title', (code, status) => {
    expect(ERRORS[code][0]).toBe(status);
    expect(new AppError(code).toProblem()).toMatchObject({ code, status });
  });
});
