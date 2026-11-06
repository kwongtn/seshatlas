// The licence text and the build, for the About page and `GET /LICENSE` (AGPL section 13: users of a
// running copy are offered its source). Files are found next to the bundle (dist/, the Docker image) or,
// when running from source, in the repository.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type AboutInfo, AppError } from '@seshatlas/core';
import type { Hono } from 'hono';
import type { AppContext } from './context.js';
import type { Handlers } from './http/handlers.js';
import { requestFacts } from './http/request.js';
import { applySecurityHeaders } from './http/security.js';

const here = dirname(fileURLToPath(import.meta.url));

let licenseText: string | undefined;
/** The GNU AGPL-3.0 text, read once; null when the file is missing (a broken install). */
export function readLicense(): string | null {
  if (licenseText === undefined) {
    const file = [join(here, 'LICENSE'), join(here, '../../../LICENSE')].find((p) => existsSync(p));
    if (!file) return null;
    licenseText = readFileSync(file, 'utf8');
  }
  return licenseText;
}

/** `{ version, commit }` from dist/build-info.json (written by the build); from package.json in source. */
function buildInfo(): { version: string; commit: string | null } {
  try {
    const built = join(here, 'build-info.json');
    if (existsSync(built)) return JSON.parse(readFileSync(built, 'utf8'));
    const pkg = JSON.parse(readFileSync(join(here, '../package.json'), 'utf8'));
    return { version: String(pkg.version), commit: null };
  } catch {
    return { version: 'unknown', commit: null };
  }
}

/**
 * Third-party works the About page must credit (docs/LICENSING.md: the Swiss Ephemeris, because the houses, nodes and
 * asteroids come from it). Used under its AGPL option; so are the data files that ship with the server (ADR-0057).
 */
export const CREDITS: AboutInfo['credits'] = [
  {
    id: 'swiss-ephemeris',
    name: 'Swiss Ephemeris, including its data files',
    holder: 'Astrodienst AG',
    url: 'https://www.astro.com/swisseph/',
    license: 'AGPL-3.0',
  },
];

export function aboutInfo(app: AppContext): AboutInfo {
  return {
    license: 'AGPL-3.0-or-later',
    license_path: '/LICENSE',
    source_url: app.config.sourceUrl,
    ...buildInfo(),
    credits: CREDITS,
  };
}

export const aboutHandlers = {
  'GET /api/about': (_i, req) => aboutInfo(req.app),
} satisfies Partial<Handlers>;

/** `GET /LICENSE`: the licence text as plain text, so the About page can link to it. */
export function mountLicense(web: Hono, app: AppContext): void {
  web.get('/LICENSE', (c) => {
    const text = readLicense();
    if (text === null) throw new AppError('NOT_FOUND');
    const res = new Response(text, {
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'public, max-age=3600',
      },
    });
    applySecurityHeaders(res.headers, requestFacts(app, c).secure);
    return res;
  });
}
