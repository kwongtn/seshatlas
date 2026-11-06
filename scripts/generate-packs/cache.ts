import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = fileURLToPath(new URL('.', import.meta.url));
// Git-ignored by scripts/generate-packs/.gitignore. Once warm, the generator needs no network.
export const CACHE_DIR = join(HERE, '.cache');

// Wikimedia blocks generic user agents; this one says who we are and why we download.
const USER_AGENT =
  'seshatlas-pack-generator/1.0 (open-source hobby project; build-time download of public-domain scans)';

export const sha256 = (bytes: Uint8Array): string =>
  createHash('sha256').update(bytes).digest('hex');
export const sha1 = (bytes: Uint8Array): string => createHash('sha1').update(bytes).digest('hex');

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export async function download(url: string): Promise<Uint8Array> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 6; attempt++) {
    let waitMs = 2000 * attempt;
    try {
      const res = await fetch(url, { headers: { 'user-agent': USER_AGENT } });
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
      lastError = new Error(`HTTP ${res.status} for ${url}`);
      if (res.status !== 429 && res.status < 500) break;
      const retryAfter = Number(res.headers.get('retry-after'));
      if (Number.isFinite(retryAfter) && retryAfter > 0)
        waitMs = Math.max(waitMs, retryAfter * 1000);
    } catch (error) {
      lastError = error;
    }
    await sleep(waitMs);
  }
  throw new Error(`download failed: ${url}: ${String(lastError)}`);
}

export async function getJson(url: string): Promise<unknown> {
  return JSON.parse(new TextDecoder().decode(await download(url)));
}

/** Read `rel` from the cache, or download it once and keep it. The caller verifies the checksum. */
export async function cached(rel: string, url: string, refresh = false): Promise<Uint8Array> {
  const path = join(CACHE_DIR, rel);
  if (!refresh) {
    try {
      return new Uint8Array(await readFile(path));
    } catch {
      // fall through to download
    }
  }
  const bytes = await download(url);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
  await sleep(2000); // upload.wikimedia.org rate-limits bulk fetches (HTTP 429, retry-after 600)
  return bytes;
}

export async function dropFromCache(rel: string): Promise<void> {
  const { rm } = await import('node:fs/promises');
  await rm(join(CACHE_DIR, rel), { force: true });
}

export { sleep };
