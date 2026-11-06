import { settings } from '../settings.svelte.js';

// Text an outside program chose (an app's name, a redirect address) is shown as plain text, capped, and
// stripped of control, bidi and zero-width characters. It is never markup and never a link target.

/** NFC, no control or format characters (RTL overrides, zero-width), at most `max` characters. */
export function plainName(raw: string, max = 80): string {
  const clean = raw
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .normalize('NFC')
    .trim();
  const chars = [...clean];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : clean;
}

/** Same, with a words fallback for a name that is empty after cleaning. */
export function nameOr(raw: string | null | undefined, fallback: string): string {
  return (raw && plainName(raw)) || fallback;
}

/**
 * The browser may only follow the server's answer when it leads back to the address the app
 * registered: same origin and path (the answer adds `code`/`error`, `state`, `iss` to the query).
 */
export function leadsTo(redirectTo: string, registered: string): boolean {
  try {
    const a = new URL(redirectTo);
    const b = new URL(registered);
    return a.origin === b.origin && a.pathname === b.pathname && a.protocol === b.protocol;
  } catch {
    return false;
  }
}

/** Where the browser goes after a decision; one place, so tests can replace it. */
export const leave = {
  to(url: string): void {
    window.location.assign(url);
  },
};

/** The owner's time zone for times that belong to no reading (an app's last use, an audit event). */
export function viewTz(): string {
  return settings.current?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}
