// Effective redaction profile and the consent gate (SPEC §9, §10.5, §13).
import type { RedactionProfile } from '../domain/export.js';
import type { ProfileResolution, RedactableEntity } from './types.js';

const RANK: Readonly<Record<RedactionProfile, number>> = { none: 0, pseudonymize: 1, strip: 2 };

/** The strictest of the given profiles (`none < pseudonymize < strip`); missing values are ignored. */
export function strictestProfile(
  ...profiles: readonly (RedactionProfile | null | undefined)[]
): RedactionProfile {
  let out: RedactionProfile = 'none';
  for (const p of profiles) if (p && RANK[p] > RANK[out]) out = p;
  return out;
}

/** True when an entity's data may leave the system at all. */
export function mayExport(e: Pick<RedactableEntity, 'is_client' | 'consent'>): boolean {
  // Clients need recorded consent (§9); anyone else is blocked only by an explicit `false`.
  return e.is_client ? e.consent?.llm_export === true : e.consent?.llm_export !== false;
}

/** The minimum profile an entity's consent requires. Clients default to `pseudonymize` (§13). */
export function entityFloor(e: Pick<RedactableEntity, 'is_client' | 'consent'>): RedactionProfile {
  return e.consent?.redaction_min ?? (e.is_client ? 'pseudonymize' : 'none');
}

/**
 * Effective profile = max(destination default, per-client setting, every included entity's
 * `consent.redaction_min`). An entity that may not be exported refuses the whole bundle, because its
 * name and story run through the question and notes too.
 */
export function resolveProfile(
  destinationDefault: RedactionProfile,
  clientSetting: RedactionProfile | null | undefined,
  entities: readonly Pick<RedactableEntity, 'id' | 'is_client' | 'consent'>[],
): ProfileResolution {
  const blocked = [...new Set(entities.filter((e) => !mayExport(e)).map((e) => e.id))].sort();
  if (blocked.length)
    return {
      ok: false,
      code: 'CONSENT_REQUIRED',
      entity_ids: blocked,
      message: `Consent to LLM export is missing for ${blocked.length === 1 ? 'an entity' : `${blocked.length} entities`} in this bundle`,
    };
  return {
    ok: true,
    profile: strictestProfile(destinationDefault, clientSetting, ...entities.map(entityFloor)),
  };
}
