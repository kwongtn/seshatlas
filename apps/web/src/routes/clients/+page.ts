import { loadArea } from '#lib/i18n/index.svelte.js';

// M9 Professional: the clients list. Its words are the people screens' (consent badge) and its own area.
export const load = () =>
  Promise.all([loadArea('entities'), loadArea('professional')]).then(() => {});
