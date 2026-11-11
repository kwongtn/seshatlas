// MRE engine/ (E2a): canonical JSON and `input_hash` (contracts 4.9). Pure and synchronous: @noble/hashes, no Node or browser crypto API.
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { DeriveInput } from '../types.js';
import { effectiveCapabilities, liveAnswers } from './capabilities.js';

/**
 * JSON with object keys sorted by UTF-16 code unit, arrays in order, no whitespace and `undefined` properties left out
 * (an `undefined` array item is `null`, as in JSON).
 */
export function canonicalJson(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map((v) => canonicalJson(v)).join(',')}]`;
  if (x !== null && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    const body = Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`);
    return `{${body.join(',')}}`;
  }
  return JSON.stringify(x) ?? 'null';
}

export const sha256Hex = (text: string): string => bytesToHex(sha256(utf8ToBytes(text)));

/**
 * What a derive depends on, as a sha256 hex (contracts 4.9). Left out on purpose: the runner kind, `tz_source`, `runner_order`,
 * answer times and history, inert answers and `limits`. Named `deriveInputHash` because `inputHash` is the provider snapshot
 * hash that `@seshatlas/core` already exports.
 */
export function deriveInputHash(input: DeriveInput): string {
  const s = input.settings;
  const soft = input.stage === 'soft';
  return sha256Hex(
    canonicalJson({
      v: 1,
      stage: input.stage,
      engine_version: input.engine_version,
      settings: {
        range: s.range,
        places: s.places,
        gender: s.gender,
        civil: s.civil,
        schools: s.schools,
        ignored_answers: [...s.ignored_answers].sort(),
        ...(soft ? { soft: s.soft, max_charts: s.max_charts } : {}),
      },
      answers: liveAnswers(input).map(([key, e]) => [
        key,
        e.value,
        e.precision ?? null,
        e.confidence ?? null,
      ]),
      pack: { ref: input.pack.ref, hash: input.pack.hash },
      tz: sha256Hex(canonicalJson(input.tz.places)),
      capabilities: effectiveCapabilities(input),
      windows: soft ? (input.windows ?? []).map((w) => w.id).sort() : undefined,
      technique_ids: soft ? [...(input.technique_ids ?? [])].sort() : undefined,
    }),
  );
}
