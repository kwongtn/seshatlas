import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { checkSpread } from '../../packages/packs/geometry';
import { attributionMd } from './attribution';
import { HERE } from './cache';
import { DECK_ID, deckYaml, meaningsEn, meaningsZh, tarotooFor } from './deck';
import {
  checkFrames,
  detectFrames,
  type Frame,
  normaliseFace,
  OUT_HEIGHT,
  OUT_WIDTH,
  renderBack,
} from './images';
import { promptsYaml } from './prompts';
import { loadSources } from './sources';
import { SPREADS, spreadYaml } from './spreads';
import { buildCards, DECANS, type SUITS } from './tables';

// Usage:
//   corepack pnpm --filter @seshatlas/scripts generate:packs [-- --update-lock] [-- --refresh]
// Deterministic: no clock, no randomness; the same inputs give byte-identical output on one machine.

const OUT = join(HERE, '..', '..', 'packages', 'packs');

async function write(path: string, data: string | Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}

async function removeUnexpected(dir: string, expected: ReadonlySet<string>): Promise<void> {
  for (const name of await readdir(dir).catch(() => [] as string[])) {
    if (!expected.has(name)) await rm(join(dir, name), { recursive: true, force: true });
  }
}

/** Our decan table and Tarotoo's planet/zodiac fields were made independently: they must agree. */
function crossCheckDecans(tarotoo: Parameters<typeof tarotooFor>[1]): void {
  for (const card of buildCards()) {
    if (card.arcana !== 'minor') continue;
    const decan = DECANS[card.suit as (typeof SUITS)[number]][card.rank as string];
    if (!decan) continue;
    const t = tarotooFor(card, tarotoo);
    const theirs = `${t.planet} in ${t.zodiac}`.toLowerCase();
    if (theirs !== decan.toLowerCase()) {
      throw new Error(
        `decan mismatch for ${card.key}: table says "${decan}", Tarotoo says "${theirs}"`,
      );
    }
  }
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const sources = await loadSources({
    updateLock: args.has('--update-lock'),
    refresh: args.has('--refresh'),
  });
  const cards = buildCards();
  crossCheckDecans(sources.tarotooCards);

  // --- deck -----------------------------------------------------------------------------------
  const deckDir = join(OUT, 'decks', DECK_ID);
  await write(join(deckDir, 'deck.yaml'), deckYaml());
  await write(
    join(deckDir, 'meanings', 'en.yaml'),
    meaningsEn(sources.tarotooCards, sources.lock.tarotoo.commit),
  );
  await write(join(deckDir, 'meanings', 'zh-CN.yaml'), meaningsZh());
  await write(join(deckDir, 'ATTRIBUTION.md'), attributionMd(sources.lock, sources.tarotooLicense));

  // --- images ---------------------------------------------------------------------------------
  const frames = await detectFrames(sources.images);
  checkFrames(frames);
  const imagesDir = join(deckDir, 'images');
  let bytes = 0;
  const expected = new Set<string>(['back.webp']);
  for (const card of cards) {
    const face = await normaliseFace(
      sources.images.get(card.key) as Uint8Array,
      frames.get(card.key) as Frame,
    );
    await write(join(imagesDir, `${card.key}.webp`), face.bytes);
    expected.add(`${card.key}.webp`);
    bytes += face.bytes.length;
  }
  const back = await renderBack(OUT_WIDTH, OUT_HEIGHT);
  await write(join(imagesDir, 'back.webp'), back);
  bytes += back.length;
  await removeUnexpected(imagesDir, expected);

  // --- spreads --------------------------------------------------------------------------------
  const spreadsDir = join(OUT, 'spreads');
  for (const spread of SPREADS) {
    const report = checkSpread(spread);
    if (report.overlaps.length || report.tooClose.length || report.outOfBounds.length) {
      throw new Error(`spread ${spread.id} has bad geometry: ${JSON.stringify(report)}`);
    }
    await write(join(spreadsDir, spread.id, 'spread.yaml'), spreadYaml(spread));
  }
  await removeUnexpected(spreadsDir, new Set(SPREADS.map((s) => s.id)));

  // --- prompts --------------------------------------------------------------------------------
  await write(join(OUT, 'prompts', 'default-prompts', 'prompts.yaml'), promptsYaml());

  console.log(
    `packs written: ${cards.length} cards, ${(bytes / 1024 / 1024).toFixed(2)} MiB of images, ${SPREADS.length} spreads, 1 prompt pack`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
