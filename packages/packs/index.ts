import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Absolute directories of the built-in packs, one per pack kind. Node only: it resolves from this
// file's location, so it needs this package's files on disk next to it (do not bundle it away).
export const packsDir: string = dirname(fileURLToPath(import.meta.url));
/** One sub-directory per deck pack, each holding a deck.yaml. */
export const decksDir: string = join(packsDir, 'decks');
/** One sub-directory per spread pack, each holding a spread.yaml. */
export const spreadsDir: string = join(packsDir, 'spreads');
/** One sub-directory per method pack, each holding a method.yaml. */
export const methodsDir: string = join(packsDir, 'methods');
/** One sub-directory per prompt pack, each holding a prompts.yaml. */
export const promptsDir: string = join(packsDir, 'prompts');
/** One sub-directory per built-in guide pack, each holding a guide.yaml, terms/ and optionally background/ (ADR-0082). */
export const guidesDir: string = join(packsDir, 'guides');
