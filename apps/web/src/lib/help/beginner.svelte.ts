// Beginner mode (ADR-0078): one switch in the settings document (`beginner_mode`), so it follows the person across devices.
// Off by default. While it is off nothing here fetches anything: the (i) texts are a lazy catalog area that the first
// <Hint> asks for, and a <Hint> draws nothing (and asks for nothing) when the mode is off.
import { loadArea, t } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';

let ready = $state(false);

export const beginner = {
  /** On, as saved. Not known (settings still loading) reads as off. */
  get on(): boolean {
    return settings.current?.beginner_mode === true;
  },
  /** The texts of the (i) buttons have arrived. */
  get ready(): boolean {
    return ready;
  },
  /** Fetches the `help` catalog area (once). Called by a Hint that is about to show, so never while the mode is off. */
  ensure(): Promise<void> {
    return loadArea('help').then(() => {
      ready = true;
    });
  },
  /**
   * Saves the switch and announces it (the toast host is an aria-live region, WCAG 4.1.3). A failed save says so and
   * returns false, leaving the mode as it was.
   */
  async set(on: boolean): Promise<boolean> {
    try {
      const current = await settings.load();
      await settings.save({ ...settings.toInput(current), beginner_mode: on });
    } catch {
      toasts.show(t('error.generic'), { tone: 'error' });
      return false;
    }
    toasts.show(t(on ? 'beginner.on' : 'beginner.off'));
    return true;
  },
};
