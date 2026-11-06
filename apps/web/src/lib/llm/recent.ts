// Provider and model ids the person used before on this device (SPEC §8.6 "remembered").
import { readJson, writeJson } from '../storage.js';

const KEY = 'llm:recent';
const MAX = 12;

export interface RecentModels {
  providers: string[];
  /** `provider/model` pairs, most recent first. */
  models: { provider: string; model: string }[];
}

export function recentModels(): RecentModels {
  const r = readJson<Partial<RecentModels>>(KEY);
  return {
    providers: Array.isArray(r?.providers) ? r.providers.filter((p) => typeof p === 'string') : [],
    models: Array.isArray(r?.models)
      ? r.models.filter((m) => typeof m?.provider === 'string' && typeof m?.model === 'string')
      : [],
  };
}

export function rememberModel(provider: string, model: string): void {
  const r = recentModels();
  writeJson(KEY, {
    providers: [provider, ...r.providers.filter((p) => p !== provider)].slice(0, MAX),
    models: [
      { provider, model },
      ...r.models.filter((m) => m.provider !== provider || m.model !== model),
    ].slice(0, MAX),
  } satisfies RecentModels);
}
