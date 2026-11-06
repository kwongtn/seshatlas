// The user's settings, loaded once after login and shared by every screen (tz, locale chain,
// defaults). Screens that change settings call `save` with the whole document (PUT semantics).
import { type Settings, SettingsInput } from '@seshatlas/core';
import { untrack } from 'svelte';
import { call } from './api/client.svelte.js';
import { i18n } from './i18n/index.svelte.js';

let current = $state.raw<Settings | null>(null);
let pending: Promise<Settings> | null = null;

export const settings = {
  get current(): Settings | null {
    return current;
  },
  /** Loads once; later calls reuse the result. */
  load(force = false): Promise<Settings> {
    // Untracked: a screen that loads settings inside an effect must not re-run on every save.
    const known = untrack(() => current);
    if (known && !force) return Promise.resolve(known);
    pending ??= call('GET /api/settings')
      .then((s) => {
        current = s;
        i18n.locale = s.ui_locale;
        return s;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  },
  async save(input: SettingsInput): Promise<Settings> {
    const s = await call('PUT /api/settings', { body: input });
    current = s;
    i18n.locale = s.ui_locale;
    return s;
  },
  /** Settings as a PUT body: only the editable fields, so a read-only one the server adds later
   * (feed address, providers, ...) is never sent back to a strict body schema. */
  toInput(s: Settings): SettingsInput {
    return Object.fromEntries(
      Object.keys(SettingsInput.shape)
        .map((k) => [k, s[k as keyof Settings]])
        .filter(([, v]) => v !== undefined), // an optional field the server has not stored (method_packs)
    ) as SettingsInput;
  },
  reset() {
    current = null;
  },
};
