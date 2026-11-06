// Response headers (docs/IMPLEMENTATION.md §6 "Headers") and the cross-site request check.
import { AppError, CSRF_HEADER } from '@seshatlas/core';
import { csrfValid } from '../auth/session.js';
import { allowedOrigins, type Req } from './request.js';

const PERMISSIONS =
  'camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), serial=(), bluetooth=(), midi=(), interest-cohort=()';

/**
 * CSP for HTML documents; `scriptHashes` allow the SvelteKit bootstrap without 'unsafe-inline'.
 * `attrHashes` allow individual inline `style="..."` attribute values by hash (never `<style>`
 * elements or other attributes): SvelteKit's route announcer sets exactly one (E2E-001).
 */
export function documentCsp(
  scriptHashes: readonly string[] = [],
  styleHashes: readonly string[] = [],
  attrHashes: readonly string[] = [],
) {
  const list = (hs: readonly string[]) => hs.map((h) => ` '${h}'`).join('');
  return [
    "default-src 'self'",
    `script-src 'self'${list(scriptHashes)}`,
    `style-src 'self'${list(styleHashes)}`,
    ...(attrHashes.length ? [`style-src-attr 'unsafe-hashes'${list(attrHashes)}`] : []),
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "media-src 'self' blob:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/** Nothing an API response or file download needs may load anything. */
export const API_CSP = "default-src 'none'; frame-ancestors 'none'; sandbox";

export function applySecurityHeaders(headers: Headers, secure: boolean): void {
  if (!headers.has('content-security-policy')) headers.set('content-security-policy', API_CSP);
  headers.set('x-content-type-options', 'nosniff');
  headers.set('referrer-policy', 'no-referrer');
  headers.set('permissions-policy', PERMISSIONS);
  headers.set('cross-origin-opener-policy', 'same-origin');
  headers.set('cross-origin-resource-policy', 'same-origin');
  headers.set('x-frame-options', 'DENY');
  if (secure) headers.set('strict-transport-security', 'max-age=63072000; includeSubDomains');
}

/**
 * State-changing requests must carry the CSRF token and must not come from another site: a browser
 * always sends Origin or Sec-Fetch-Site on such requests, and either one naming another site fails.
 */
export function checkCsrf(req: Req, allowPreSession: boolean): void {
  const site = req.c.req.header('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none')
    throw new AppError('CSRF_FAILED', { detail: 'Cross-site request' });
  const origin = req.c.req.header('origin');
  if (origin !== undefined && !allowedOrigins(req).includes(origin))
    throw new AppError('CSRF_FAILED', { detail: 'Origin not allowed' });
  const token = req.c.req.header(CSRF_HEADER);
  if (!token || token.length > 256 || !csrfValid(req, token, allowPreSession))
    throw new AppError('CSRF_FAILED', { detail: 'Missing or invalid CSRF token' });
}
