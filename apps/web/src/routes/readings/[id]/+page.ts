import { loadArea } from '#lib/i18n/index.svelte.js';

// I Ching, method facts and the methods tab have their strings in the `methods` area; the planet table of
// "Calendar and sky" in `charts`.
export const load = () => Promise.all([loadArea('methods'), loadArea('charts')]).then(() => {});
