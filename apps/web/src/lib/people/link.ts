// The link a person opens (MU.2): `<origin>/#invite=<token>` or `<origin>/#reset=<token>`. The token sits in the fragment so no
// log, proxy or Referer ever holds it; the page reads it once and removes it from the address bar before any request is made.
import { tokenInFragment } from '@seshatlas/core';

export type LinkKind = 'invite' | 'reset';
export interface PendingLink {
  kind: LinkKind;
  token: string;
}

/** The link in the address bar, if there is one; the fragment is gone from the bar when this returns. */
export function takeLink(): PendingLink | null {
  if (typeof location === 'undefined') return null;
  for (const kind of ['invite', 'reset'] as const) {
    const token = tokenInFragment(location.hash, kind);
    if (!token) continue;
    // `history.state` is kept: SvelteKit stores its router index there.
    history.replaceState(history.state, '', location.pathname + location.search);
    return { kind, token };
  }
  return null;
}

/** What the accept forms check before sending: the same rules as first-run setup (12 characters, typed twice). */
export function passphraseProblems(passphrase: string, confirm: string) {
  const length = [...passphrase].length;
  return { tooShort: length < 12, mismatch: confirm !== passphrase, length };
}
