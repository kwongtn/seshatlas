// Where an app came from and when (ADR-0035): the facts the server recorded about a registration, shown on the consent
// screen, in the permission dialog and on the app card. Nothing here comes from the app's own claims.
import type { AppProvenance } from '@seshatlas/core';
import type { ClientRow } from './clients.js';

export const hostOf = (uri: string) => {
  try {
    return new URL(uri).host;
  } catch {
    return uri;
  }
};

export function provenanceOf(c: ClientRow): AppProvenance {
  return {
    registered_at: c.created_at,
    approved_at: c.approved_at,
    last_used_at: c.last_used_at,
    registered_from: c.registered_from,
    redirect_hosts: [...new Set(c.redirect_uris.map(hostOf))],
  };
}
