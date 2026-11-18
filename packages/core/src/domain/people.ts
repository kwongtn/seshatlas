// People (MU.2, ADR-0116): the constants of invitations, reset links and account status that the server and the screens share.
import { z } from 'zod';

export const AccountStatus = z.enum(['active', 'disabled']);
export type AccountStatus = z.infer<typeof AccountStatus>;

/** An invitation lives 72 hours and is used once; a reset link lives 24 hours and is used once. */
export const INVITE_TTL_MS = 72 * 3_600_000;
export const RESET_TTL_MS = 24 * 3_600_000;
/** At most this many invitations are open at the same time. */
export const MAX_OPEN_INVITES = 10;

/**
 * The two links an administrator hands over: `<origin>/#invite=<token>` and `<origin>/#reset=<token>`. The token sits in the
 * fragment because a fragment never reaches a request log, a proxy or a Referer header.
 */
export const LINK_KEYS = { invite: 'invite', reset: 'reset' } as const;
export const linkFor = (origin: string, kind: keyof typeof LINK_KEYS, token: string): string =>
  `${origin}/#${LINK_KEYS[kind]}=${token}`;

/** The token in a fragment (`#invite=abc`), or undefined when the fragment is not that kind of link. */
export function tokenInFragment(hash: string, kind: keyof typeof LINK_KEYS): string | undefined {
  const prefix = `#${LINK_KEYS[kind]}=`;
  return hash.startsWith(prefix) && hash.length > prefix.length
    ? hash.slice(prefix.length)
    : undefined;
}
