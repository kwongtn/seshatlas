import { loadArea } from '#lib/i18n/index.svelte.js';

// The chart options of Settings have their strings in the `charts` area; the index label of Heavy searches is in `rectify` (MRE U8b).
export const load = () => Promise.all([loadArea('charts'), loadArea('rectify')]).then(() => {});
