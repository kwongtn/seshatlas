import { loadArea } from '#lib/i18n/index.svelte.js';

// The chart options of Settings have their strings in the `charts` area; the index label of Heavy searches is in `rectify` (MRE U8b);
// the Professional section (M9 W2) has its own `professionalSettings` area.
export const load = () =>
  Promise.all([loadArea('charts'), loadArea('rectify'), loadArea('professionalSettings')]).then(
    () => {},
  );
