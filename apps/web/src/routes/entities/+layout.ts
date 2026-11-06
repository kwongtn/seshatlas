import { loadArea } from '#lib/i18n/index.svelte.js';

// The strings of the people-and-things screens (and their birth charts) arrive with them, not in the first load.
export const load = () => Promise.all([loadArea('entities'), loadArea('charts')]).then(() => {});
