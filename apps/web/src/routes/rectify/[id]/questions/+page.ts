import { loadArea } from '#lib/i18n/index.svelte.js';

// The Questions step links to the Life events step, so it needs that step's one link string.
export const load = () =>
  Promise.all([loadArea('rectifyQuestions'), loadArea('rectifyEvents')]).then(() => {});
