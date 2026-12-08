// `seshatctl mcp token`: a local stdio token without the web UI. Same record as
// `POST /api/connected-apps/local-tokens` (an approved `local` client plus a hashed `slp_` token).
import { DEFAULT_CLIENT_SCOPES, type GrantableScope } from '@seshatlas/core';
import { resolveAccount } from '../auth/accounts.js';
import type { AppContext } from '../context.js';
import { cleanName } from '../oauth/clients.js';
import { newClientId } from '../oauth/crypto.js';
import { parseScopeParam } from '../oauth/scopes.js';
import { createLocalToken } from '../oauth/store.js';

export /*@m11*/async function createLocalMcpToken(
  app: AppContext,
  o: { name?: string; days?: number; scopes?: string | undefined; user?: string | undefined } = {},
): Promise<{ id: string; token: string }> {
  // The account named with --user, else the only one that can log in (required once there are several).
  const user = await resolveAccount(app, o.user);
  const days = o.days ?? 90;
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new Error('--days must be 1 to 365');
  // Space- or comma-separated, as --scopes is typed. A typo is refused, never silently dropped.
  let scopes: GrantableScope[] = [...DEFAULT_CLIENT_SCOPES];
  if (o.scopes !== undefined) {
    const parsed = parseScopeParam(o.scopes.replaceAll(',', ' '));
    if (parsed.unknown.length)
      throw new Error(`--scopes: unknown scope ${parsed.unknown.join(', ')}`);
    if (!parsed.scopes.length) throw new Error('--scopes needs at least one scope');
    scopes = parsed.scopes;
  }
  const id = newClientId();
  const token = await createLocalToken(app, user.id, id, {
    name: cleanName(o.name ?? 'Local stdio', 'Local stdio'),
    scopes,
    redaction_profile: 'pseudonymize',
    can_see_clients: false,
    expires_in_days: days,
  });
  return { id, token };
}
