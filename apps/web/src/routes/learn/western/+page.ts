import { loadArea } from '#lib/i18n/index.svelte.js';
import { settings } from '#lib/settings.svelte.js';

// The Western lab's words (`learn`) and the chart's own (`charts`) arrive with the lab, never in the first load. The person's settings
// (house system, orb preset, minor aspects) are already loaded after login; a signed-out visit has none and the lab uses the defaults.
export const load = () =>
  Promise.all([loadArea('learn'), loadArea('charts'), settings.load().catch(() => undefined)]).then(
    () => {},
  );
