// The person's rule packs (SPEC §6.6, 10.5), read through the method routes. Matching happens in the browser; nothing
// about a match leaves it or is stored. Never throws: the reading page must not fail because of rules.
import { type Rule, rulesOfMerged } from '@seshatlas/core';
import { loadMethodData, loadMethods } from '../methods/api.js';

export interface RulePack {
  ref: string;
  name: string;
  rules: Rule[];
}

export async function loadRulePacks(signal?: AbortSignal): Promise<RulePack[]> {
  const packs = (await loadMethods(signal)).filter((m) => m.adapter === 'rules');
  const loaded = await Promise.allSettled(
    packs.map(async ({ ref, name }) => ({
      ref,
      name,
      rules: rulesOfMerged((await loadMethodData(ref)).data),
    })),
  );
  return loaded.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
}
