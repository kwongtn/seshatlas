// Serves the built web app (SESHATLAS_WEB_DIR, adapter-static output) with a strict CSP. Inline
// scripts in HTML (SvelteKit's bootstrap) are allowed by hash, computed when the file is read.
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname } from 'node:path';
import { AppError } from '@seshatlas/core';
import type { Context } from 'hono';
import { fileResponse, IMMUTABLE, safeJoin } from '../fs.js';
import { documentCsp } from './security.js';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

const INLINE = /<(script|style)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi;

/** CSP hashes for inline `<script>` (without src) and `<style>` elements. */
export function inlineHashes(html: string): { scripts: string[]; styles: string[] } {
  const scripts: string[] = [];
  const styles: string[] = [];
  for (const m of html.matchAll(INLINE)) {
    const [, tag, attrs = '', body = ''] = m;
    if (tag?.toLowerCase() === 'script' && /\ssrc\s*=/i.test(attrs)) continue;
    const h = `sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}`;
    (tag?.toLowerCase() === 'script' ? scripts : styles).push(h);
  }
  return { scripts: [...new Set(scripts)], styles: [...new Set(styles)] };
}

/**
 * Hashes the web build's own `<meta>` policy allows for inline style attributes
 * (`style-src-attr 'unsafe-hashes' 'sha256-…'`, vite.config.ts), so the header repeats exactly what
 * the build declares. Only well-formed sha256 tokens count: nothing else in the directive is copied.
 */
export function styleAttrHashes(html: string): string[] {
  const meta =
    /<meta\s[^>]*http-equiv=["']?content-security-policy["']?[^>]*\scontent="([^"]*)"/i.exec(html);
  const directive = meta?.[1]?.split(';').find((d) => d.trim().startsWith('style-src-attr '));
  const hashes = directive?.match(/'(sha256-[A-Za-z0-9+/]{43}=)'/g) ?? [];
  return [...new Set(hashes.map((h) => h.slice(1, -1)))];
}

const htmlCache = new Map<string, { mtime: number; body: string; csp: string }>();

async function html(path: string): Promise<Response> {
  const s = await stat(path);
  let entry = htmlCache.get(path);
  if (!entry || entry.mtime !== s.mtimeMs) {
    const body = await readFile(path, 'utf8');
    const { scripts, styles } = inlineHashes(body);
    entry = { mtime: s.mtimeMs, body, csp: documentCsp(scripts, styles, styleAttrHashes(body)) };
    htmlCache.set(path, entry);
  }
  return new Response(entry.body, {
    headers: {
      'content-type': TYPES['.html'] as string,
      'cache-control': 'no-cache',
      'content-security-policy': entry.csp,
    },
  });
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/** SvelteKit fingerprints everything under `_app/immutable/`. */
const isHashed = (rel: string) => rel.startsWith('_app/immutable/');

export async function serveWeb(webDir: string, c: Context): Promise<Response> {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(c.req.url).pathname);
  } catch {
    throw new AppError('NOT_FOUND');
  }
  const rel = pathname.replace(/^\/+/, '');
  let target: string | undefined;
  if (rel) {
    try {
      const p = safeJoin(webDir, rel);
      if (await isFile(p)) target = p;
      else if (await isFile(`${p}.html`)) target = `${p}.html`;
      else if (await isFile(safeJoin(p, 'index.html'))) target = safeJoin(p, 'index.html');
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
    }
  }
  if (!target) {
    // A missing file we would serve (known type) is a 404, not the app shell. Any other last
    // segment is an app route: `rws-1909@1.0.0` has the "extension" `.0` (E2E-002).
    const ext = extname(rel).toLowerCase();
    if (ext !== '.html' && TYPES[ext]) throw new AppError('NOT_FOUND');
    for (const name of ['index.html', '200.html', 'fallback.html']) {
      const p = safeJoin(webDir, name);
      if (await isFile(p)) {
        target = p;
        break;
      }
    }
  }
  if (!target) throw new AppError('NOT_FOUND');
  const ext = extname(target).toLowerCase();
  if (ext === '.html') return html(target);
  return fileResponse(target, {
    'content-type': TYPES[ext] ?? 'application/octet-stream',
    'cache-control': isHashed(rel) ? IMMUTABLE.replace('private', 'public') : 'no-cache',
    // A worker runs under its own script's CSP (the service worker must fetch same-origin); a page
    // ignores the CSP of the scripts it loads, so the document policy is safe on every script.
    ...(ext === '.js' || ext === '.mjs' ? { 'content-security-policy': documentCsp() } : {}),
  });
}
