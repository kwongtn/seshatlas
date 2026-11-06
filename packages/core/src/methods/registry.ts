// The registered adapters and the three calls other code makes (SPEC §6.6). Unknown methods are
// reported, never guessed at.
import { ISSUE, result } from './common.js';
import { freeform } from './freeform.js';
import { iching } from './iching.js';
import { type AdapterId, adapterIds } from './ids.js';
import { lenormand } from './lenormand.js';
import { oracle } from './oracle.js';
import { playingCards } from './playing-cards.js';
import { runes } from './runes.js';
import { tarot } from './tarot.js';
import type {
  AdapterContext,
  MethodAdapter,
  MethodBundleOptions,
  ReadingLike,
  ValidationResult,
} from './types.js';

export { type AdapterId, adapterIds };

export const adapters = {
  tarot,
  lenormand,
  oracle,
  runes,
  'playing-cards': playingCards,
  iching,
  freeform,
} as const satisfies Record<AdapterId, MethodAdapter>;

/** The adapter for a method id, or undefined (chart methods and unknown ids have none here). */
export function getAdapter(method: string): MethodAdapter | undefined {
  return Object.hasOwn(adapters, method) ? adapters[method as AdapterId] : undefined;
}

/** Validate a reading (or draft) against deck, spread and method data. */
export function validateReading(reading: ReadingLike, ctx: AdapterContext): ValidationResult {
  const adapter = getAdapter(reading.method);
  return adapter
    ? adapter.validate(reading, ctx)
    : result([
        ISSUE(
          'error',
          'METHOD_UNKNOWN',
          '/method',
          'No method adapter is registered for this method.',
        ),
      ]);
}

/** Derived facts for a reading; null when the method has none or the cast is unusable. */
export function deriveFacts(reading: ReadingLike, ctx: AdapterContext): unknown {
  return getAdapter(reading.method)?.deriveFacts(reading, ctx) ?? null;
}

/** Markdown body for the bundle's `## Method facts` section; '' when there is nothing to say. */
export function renderBundleSection(
  reading: Pick<ReadingLike, 'method'>,
  facts: unknown,
  opts: MethodBundleOptions = {},
): string {
  const adapter = getAdapter(reading.method);
  return adapter && facts != null ? adapter.renderBundleSection(reading, facts, opts) : '';
}
