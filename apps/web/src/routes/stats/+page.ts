import { loadArea } from '#lib/i18n/index.svelte.js';

// The statistics strings arrive with the screen (they are not part of the first load).
export const load = () => loadArea('stats');
