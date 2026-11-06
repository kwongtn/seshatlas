// Each settings section saves on its own. `PUT /api/settings` replaces the whole document, so a
// section's patch is laid over the settings as last saved; findings come back keyed by pointer
// (`bundle_defaults/max_tokens`) and are shown at the field.
import type { Settings, SettingsInput } from '@seshatlas/core';
import { tick } from 'svelte';
import { fieldErrors } from '../errors.js';
import { t } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';

/** The settings screen renders its sections only after settings loaded. */
export function loadedSettings(): Settings {
  const s = settings.current;
  if (!s) throw new Error('Settings are not loaded');
  return s;
}

export function saveSettings(patch: Partial<SettingsInput>): Promise<Settings> {
  return settings.save({ ...settings.toInput(loadedSettings()), ...patch });
}

export interface SaveOptions {
  /** Focus the first invalid control inside this element when the save fails. */
  root?: HTMLElement | undefined;
  /** Success toast; false for none. */
  toast?: string | false;
}

export function sectionSave() {
  let busy = $state(false);
  let error = $state.raw<unknown>(null);
  let fields = $state.raw(new Map<string, string>());

  return {
    get busy() {
      return busy;
    },
    get error() {
      return error;
    },
    /** The server's finding for a field or anything under it (`locale_chain` covers `locale_chain/2`). */
    field(key: string): string | undefined {
      for (const [k, v] of fields) if (k === key || k.startsWith(`${key}/`)) return v;
      return undefined;
    },
    clear() {
      error = null;
      fields = new Map();
    },
    async save(patch: Partial<SettingsInput>, options: SaveOptions = {}): Promise<boolean> {
      busy = true;
      error = null;
      fields = new Map();
      try {
        await saveSettings(patch);
        if (options.toast !== false)
          toasts.show(options.toast ?? t('settings.saved'), { tone: 'success' });
        return true;
      } catch (e) {
        error = e;
        fields = fieldErrors(e);
        await tick();
        options.root?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
        return false;
      } finally {
        busy = false;
      }
    },
  };
}

/** After a row is removed, keep focus nearby: the same control in the next row, else the last one, else `fallback`. */
export async function focusNear(
  container: HTMLElement | undefined,
  selector: string,
  index: number,
  fallback?: HTMLElement | null,
): Promise<void> {
  await tick();
  const all = container?.querySelectorAll<HTMLElement>(selector) ?? [];
  (all[Math.min(index, all.length - 1)] ?? fallback)?.focus();
}
