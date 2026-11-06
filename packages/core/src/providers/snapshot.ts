// ContextSnapshot assembly (SPEC §5.13) and the bundle-side view of a stored snapshot.
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { ContextText } from '../bundle/input.js';
import type { ContextSnapshot } from '../domain/records.js';
import { resolveI18nDisplay } from '../i18n/i18n.js';
import type { ContextProvider, ProviderInput, ProviderOptions } from './types.js';

/** A ContextSnapshot without `id`; the server adds `id: newId()` when it stores one. */
export type ContextSnapshotDraft = Omit<ContextSnapshot, 'id'>;

/** Locales rendered into `rendered_text` (the two UI locales). */
export const SNAPSHOT_LOCALES: readonly string[] = ['zh-CN', 'en'];

/** `sha256:<hex>` of the provider's cache key (which includes id and version). */
export function inputHash(
  provider: ContextProvider,
  input: ProviderInput,
  opts: ProviderOptions,
): string {
  return `sha256:${bytesToHex(sha256(utf8ToBytes(provider.cacheKey(input, opts))))}`;
}

/**
 * Computes a snapshot for one reading. `now` is the `created_at` timestamp (core reads no clock);
 * `as_of` is the reading's `occurred_at` as written. A stored snapshot is current when its
 * `provider_version` and `input_hash` equal what this would produce.
 */
export async function computeSnapshot(
  provider: ContextProvider,
  input: ProviderInput,
  opts: ProviderOptions,
  env: { now: string; locales?: readonly string[] | undefined },
): Promise<ContextSnapshotDraft> {
  const payload = await provider.compute(input, opts);
  const locales = env.locales ?? SNAPSHOT_LOCALES;
  return {
    provider_id: provider.id,
    provider_version: provider.version,
    input_hash: inputHash(provider, input, opts),
    as_of: input.occurred_at,
    location: input.location ?? null,
    payload,
    rendered_text: Object.fromEntries(locales.map((l) => [l, provider.render(payload, l)])),
    created_at: env.now,
  };
}

const FOOTER = /\n?Computed by [^\n]*\. This is a calculation, not an interpretation\.\s*$/;

/**
 * A stored snapshot as the bundle renderer takes it (`BundleInput.calendar`): text resolved along
 * the locale chain, footer removed because the bundle writes one combined footer.
 */
export function snapshotContextText(
  snapshot: Pick<ContextSnapshot, 'provider_id' | 'provider_version' | 'rendered_text'>,
  localeChain: readonly string[],
): ContextText | null {
  const text = resolveI18nDisplay(snapshot.rendered_text, localeChain)?.replace(FOOTER, '');
  return text?.trim()
    ? { provider_id: snapshot.provider_id, provider_version: snapshot.provider_version, text }
    : null;
}
