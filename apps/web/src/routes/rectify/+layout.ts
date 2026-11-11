import { loadArea } from '#lib/i18n/index.svelte.js';

// Reverse engineer (MRE): the shared words (tabs, saved status, meter, caveat, compute switch) arrive with the section. Each screen adds its
// own area in its page load, so nothing of it is in the first load.
export const load = () => loadArea('rectify').then(() => {});
