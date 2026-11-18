import { loadArea } from '#lib/i18n/index.svelte.js';

// The strings of the people-and-things screens (and their birth charts) arrive with them, not in the first load.
// M9: the client fields and the consent flow of a client are the area `professional`.
export const load = () =>
  Promise.all([loadArea('entities'), loadArea('charts'), loadArea('professional')]).then(() => {});
