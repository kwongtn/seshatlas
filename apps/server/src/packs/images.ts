// Card and back images. Files-mode images are served from the install dir (imported packs were
// re-encoded at install); thumbnails and atlas slices are rendered once with sharp and cached.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AppError, type LoadedDeck } from '@seshatlas/core';
import sharp from 'sharp';
import { sha256Hex } from '../auth/crypto.js';
import type { AppContext } from '../context.js';
import { exists, fileResponse, IMAGE_TYPES, IMMUTABLE, safeJoin, writeAtomic } from '../fs.js';
import { type Installed, refOf } from './registry.js';

const THUMB_WIDTH = 240;

function cacheHeaders(pinned: boolean, type: string): Record<string, string> {
  return {
    'content-type': type,
    'cache-control': pinned ? IMMUTABLE : 'private, max-age=300',
    'content-disposition': 'inline',
  };
}

async function rendered(
  app: AppContext,
  key: string,
  render: () => Promise<Buffer>,
  headers: Record<string, string>,
): Promise<Response> {
  const path = join(app.paths.cache, 'pack-images', `${sha256Hex(key)}.webp`);
  if (!(await exists(path))) {
    let bytes: Buffer;
    try {
      bytes = await render();
    } catch (e) {
      // A pack image that does not decode, or an atlas rectangle outside its image: the pack's fault.
      app.log.warn({ err: e, image: key }, 'pack image could not be rendered');
      throw new AppError('NOT_FOUND', { detail: 'The image could not be rendered' });
    }
    await writeAtomic(path, bytes);
  }
  return fileResponse(path, headers);
}

/** `cardKey` undefined = the back image. `pinned`: the URL names a version (immutable caching). */
export async function deckImage(
  app: AppContext,
  deck: Installed<LoadedDeck>,
  cardKey: string | undefined,
  size: 'full' | 'thumb',
  pinned: boolean,
): Promise<Response> {
  const d = deck.loaded;
  const root = join(app.paths.data, deck.dir);
  const webp = cacheHeaders(pinned, 'image/webp');
  const rect = cardKey === undefined ? undefined : d.atlas?.map[cardKey];
  const rel = cardKey === undefined ? d.back : d.images[cardKey];
  const id = `${refOf(deck)}|${deck.checksum}|${cardKey ?? '@back'}|${size}`;
  const limits = { limitInputPixels: 100_000_000, failOn: 'error' as const };
  if (rect && d.atlas) {
    const atlas = safeJoin(root, d.atlas.image);
    return rendered(
      app,
      id,
      async () => {
        let img = sharp(await readFile(atlas), limits).extract({
          left: rect.x,
          top: rect.y,
          width: rect.w,
          height: rect.h,
        });
        if (size === 'thumb') img = sharp(await img.toBuffer()).resize({ width: THUMB_WIDTH });
        return img.webp({ quality: 85 }).toBuffer();
      },
      webp,
    );
  }
  if (!rel) throw new AppError('NOT_FOUND', { detail: 'This card has no image' });
  const abs = safeJoin(root, rel);
  if (size === 'full') {
    const type = IMAGE_TYPES[rel.split('.').at(-1)?.toLowerCase() ?? ''];
    if (!type) throw new AppError('NOT_FOUND');
    return fileResponse(abs, cacheHeaders(pinned, type));
  }
  return rendered(
    app,
    id,
    async () =>
      sharp(await readFile(abs), limits)
        .resize({ width: THUMB_WIDTH, withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer(),
    webp,
  );
}
