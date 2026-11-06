// The consent gate as the export screen explains it (SPEC §9, §10.5): which entities blocked a bundle,
// and why the effective redaction profile is what it is (max of the destination default, the
// person's choice and every included entity's consent minimum).
import { isAppError, isId, type RedactionProfile } from '@seshatlas/core';

/** Entity ids a CONSENT_REQUIRED refusal names (each finding's `detail`); empty for anything else. */
export function blockedEntityIds(e: unknown): string[] {
  if (!isAppError(e) || e.code !== 'CONSENT_REQUIRED') return [];
  return [...new Set(e.errors.map((d) => d.detail).filter((d): d is string => isId(d)))];
}

export type ProfileReason =
  | { kind: 'choice' }
  | { kind: 'destination' }
  | { kind: 'entity'; name: string; client: boolean };

/** What set the profile: the choice when it equals it, else the entity or default that raised it. */
export function profileReason(
  effective: RedactionProfile,
  chosen: RedactionProfile,
  destinationDefault: RedactionProfile | undefined,
  entities: readonly { name: string; is_client: boolean; floor: RedactionProfile }[],
): ProfileReason {
  if (effective === chosen) return { kind: 'choice' };
  const e = entities.find((x) => x.floor === effective);
  if (e) return { kind: 'entity', name: e.name, client: e.is_client };
  return destinationDefault === effective ? { kind: 'destination' } : { kind: 'choice' };
}
