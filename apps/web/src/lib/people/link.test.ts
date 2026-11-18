import { afterEach, describe, expect, it } from 'vitest';
import { passphraseProblems, takeLink } from './link.js';

afterEach(() => history.replaceState(null, '', '/'));

describe('takeLink', () => {
  it('reads an invitation and removes the fragment from the address bar', () => {
    history.replaceState({ 'sveltekit:history': 3 }, '', '/settings?x=1#invite=abc_DEF-123');
    expect(takeLink()).toEqual({ kind: 'invite', token: 'abc_DEF-123' });
    expect(location.hash).toBe('');
    expect(location.pathname + location.search).toBe('/settings?x=1');
    expect(history.state).toEqual({ 'sveltekit:history': 3 }); // the router's own state is kept
  });

  it('reads a reset link', () => {
    history.replaceState(null, '', '/#reset=tok');
    expect(takeLink()).toEqual({ kind: 'reset', token: 'tok' });
    expect(location.hash).toBe('');
  });

  it('leaves every other fragment alone', () => {
    for (const hash of ['', '#backups', '#invite=', '#invite', '#invited=x'])
      history.replaceState(null, '', `/${hash}`);
    history.replaceState(null, '', '/#backups');
    expect(takeLink()).toBeNull();
    expect(location.hash).toBe('#backups');
  });
});

describe('passphraseProblems', () => {
  it('counts characters, not bytes, and wants the passphrase typed twice', () => {
    expect(passphraseProblems('短', '短')).toMatchObject({
      tooShort: true,
      mismatch: false,
      length: 1,
    });
    expect(passphraseProblems('twelve chars', 'twelve chars')).toMatchObject({
      tooShort: false,
      mismatch: false,
    });
    expect(passphraseProblems('twelve chars', 'twelve char')).toMatchObject({ mismatch: true });
  });
});
