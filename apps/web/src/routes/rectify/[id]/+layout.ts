import { loadArea } from '#lib/i18n/index.svelte.js';

// A case page always has the run panel (warning, estimate, progress, unavailable list) at hand.
export const load = () => loadArea('rectifyRun').then(() => {});
