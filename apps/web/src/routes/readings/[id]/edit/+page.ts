import { loadArea } from '#lib/i18n/index.svelte.js';

// I Ching, method facts and the methods tab have their strings in the `methods` area; the session choice and fields (M9) in
// `professionalSession`.
export const load = () =>
  Promise.all([loadArea('methods'), loadArea('professionalSession')]).then(() => {});
