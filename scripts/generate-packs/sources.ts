import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cached, getJson, HERE, sha1, sha256, sleep } from './cache';
import { buildCards } from './tables';

// ---------------------------------------------------------------------------------------------
// Pinned upstream sources. Hashes live in sources.lock.json; a changed upstream fails the build.
//   Refresh deliberately with:  pnpm --filter @seshatlas/scripts generate:packs -- --update-lock
// ---------------------------------------------------------------------------------------------

export const TAROTOO = {
  repo: 'Tarotoo-com/tarotoo-tarot-dataset',
  tag: 'v2.0.1',
  commit: '83202267973950eb5bf034f144b9405db9cb1e7e',
  files: ['LICENSE', 'data/cards.json'],
} as const;

export const COMMONS = {
  set: 'Category:Rider-Waite tarot deck (Roses & Lilies)',
  api: 'https://commons.wikimedia.org/w/api.php',
  licenseTemplate: 'PD-old-70-expired',
} as const;

const LOCK_PATH = join(HERE, 'sources.lock.json');

interface LockedFile {
  sha256: string;
  bytes: number;
}
interface LockedImage {
  title: string;
  url: string;
  sha1: string;
  bytes: number;
  width: number;
  height: number;
  uploaded: string;
  license_template: string;
}
export interface Lock {
  tarotoo: { repo: string; tag: string; commit: string; files: Record<string, LockedFile> };
  commons: { set: string; files: Record<string, LockedImage> };
}

export interface TarotooCard {
  id: number;
  name: string;
  arcana: 'major' | 'minor';
  suit: string | null;
  number_numerology: number;
  planet: string | null;
  zodiac: string | null;
  keywords_upright: string[];
  keywords_reversed: string[];
  meaning_upright: string;
  meaning_reversed: string;
}

export interface Sources {
  tarotooCards: TarotooCard[];
  tarotooLicense: string;
  images: Map<string, Uint8Array>;
  lock: Lock;
}

export interface Options {
  updateLock: boolean;
  refresh: boolean;
}

const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

async function readLock(): Promise<Lock | undefined> {
  try {
    return JSON.parse(await readFile(LOCK_PATH, 'utf8')) as Lock;
  } catch {
    return undefined;
  }
}

function checkTarotooLicense(text: string): void {
  // The pin makes the text immutable; these checks fail loudly if the cache or the lock was tampered
  // with, or if a future pin bump brings in a different licence.
  const required = [
    'MIT License',
    'Copyright (c) 2026 Tarotoo (tarotoo.com)',
    'Permission is hereby granted, free of charge, to any person obtaining a copy',
    'The above copyright notice and this permission notice shall be included in all',
  ];
  for (const needle of required) {
    if (!text.includes(needle)) {
      throw new Error(
        `Tarotoo LICENSE no longer matches the MIT text (missing: "${needle}"). Stop and review.`,
      );
    }
  }
}

async function loadTarotoo(lock: Lock | undefined, opts: Options) {
  const files: Record<string, LockedFile> = {};
  const data = new Map<string, Uint8Array>();
  for (const path of TAROTOO.files) {
    const url = `https://raw.githubusercontent.com/${TAROTOO.repo}/${TAROTOO.commit}/${path}`;
    const bytes = await cached(`tarotoo/${TAROTOO.commit}/${path}`, url, opts.refresh);
    const entry = { sha256: sha256(bytes), bytes: bytes.length };
    files[path] = entry;
    data.set(path, bytes);
    if (!opts.updateLock) {
      const pinned = lock?.tarotoo.files[path];
      if (pinned?.sha256 !== entry.sha256) {
        throw new Error(
          `Tarotoo ${path} changed: pinned ${pinned?.sha256 ?? '(none)'}, got ${entry.sha256}. Stop and review.`,
        );
      }
    }
  }
  const license = decode(data.get('LICENSE') as Uint8Array);
  checkTarotooLicense(license);
  const cards = JSON.parse(decode(data.get('data/cards.json') as Uint8Array)) as TarotooCard[];
  return { license, cards, files };
}

interface CommonsPage {
  title: string;
  missing?: boolean;
  imageinfo?: {
    url: string;
    size: number;
    width: number;
    height: number;
    sha1: string;
    timestamp: string;
  }[];
  revisions?: { slots: { main: { content: string } } }[];
}

async function queryCommons(titles: string[]): Promise<Map<string, CommonsPage>> {
  const out = new Map<string, CommonsPage>();
  for (let i = 0; i < titles.length; i += 20) {
    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      titles: titles.slice(i, i + 20).join('|'),
      prop: 'imageinfo|revisions',
      iiprop: 'url|size|sha1|timestamp',
      rvprop: 'content',
      rvslots: 'main',
    });
    const body = (await getJson(`${COMMONS.api}?${params}`)) as { query: { pages: CommonsPage[] } };
    for (const page of body.query.pages) out.set(page.title, page);
    await sleep(200);
  }
  return out;
}

async function buildCommonsLock(): Promise<Lock['commons']> {
  const cards = buildCards();
  const titles = cards.map((c) => `File:${c.commonsFile}`);
  const pages = await queryCommons(titles);
  const files: Record<string, LockedImage> = {};
  for (const card of cards) {
    const title = `File:${card.commonsFile}`;
    const page = pages.get(title);
    const info = page?.imageinfo?.[0];
    const wikitext = page?.revisions?.[0]?.slots.main.content ?? '';
    if (!page || page.missing || !info) throw new Error(`Commons file missing: ${title}`);
    const template = new RegExp(`\\{\\{${COMMONS.licenseTemplate}[|}]`).test(wikitext);
    if (!template) {
      throw new Error(
        `${title} no longer carries {{${COMMONS.licenseTemplate}}}. Stop and review the licence.`,
      );
    }
    if (!/1909/.test(wikitext) || !/Roses (&|and) Lilies/.test(wikitext)) {
      throw new Error(
        `${title} is not described as a 1909 "Roses & Lilies" scan. Stop and review provenance.`,
      );
    }
    files[card.key] = {
      title,
      url: info.url.split('?')[0] as string,
      sha1: info.sha1,
      bytes: info.size,
      width: info.width,
      height: info.height,
      uploaded: info.timestamp,
      license_template: COMMONS.licenseTemplate,
    };
  }
  return { set: COMMONS.set, files };
}

async function loadCommons(lock: Lock['commons'], opts: Options) {
  const images = new Map<string, Uint8Array>();
  for (const [key, locked] of Object.entries(lock.files)) {
    const rel = `commons/${locked.title.replace(/^File:/, '')}`;
    let bytes = await cached(rel, locked.url, opts.refresh);
    if (sha1(bytes) !== locked.sha1) {
      // A stale cache entry may simply be old: retry once from the network before failing.
      bytes = await cached(rel, locked.url, true);
      if (sha1(bytes) !== locked.sha1) {
        throw new Error(
          `${locked.title} changed upstream: pinned sha1 ${locked.sha1}, got ${sha1(bytes)}. Stop and review.`,
        );
      }
    }
    images.set(key, bytes);
  }
  return images;
}

export async function loadSources(opts: Options): Promise<Sources> {
  const existing = await readLock();
  if (!opts.updateLock && !existing) {
    throw new Error(
      'sources.lock.json is missing. Run once with --update-lock and review the result.',
    );
  }
  const tarotoo = await loadTarotoo(existing, opts);
  const commonsLock = opts.updateLock ? await buildCommonsLock() : (existing as Lock).commons;
  const lock: Lock = {
    tarotoo: { repo: TAROTOO.repo, tag: TAROTOO.tag, commit: TAROTOO.commit, files: tarotoo.files },
    commons: commonsLock,
  };
  const images = await loadCommons(lock.commons, opts);
  if (opts.updateLock) await writeFile(LOCK_PATH, `${JSON.stringify(lock, null, 2)}\n`);
  return { tarotooCards: tarotoo.cards, tarotooLicense: tarotoo.license, images, lock };
}
