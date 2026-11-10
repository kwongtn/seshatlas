import { loadArea } from '#lib/i18n/index.svelte.js';

// I Ching, method facts and the methods tab have their strings in the `methods` area; the wording panel of every hexagram in `annotations`.
// `.then(() => {})`: a load function must resolve to nothing or a plain object, and Promise.all gives an array (SvelteKit rejects that in dev).
export const load = () =>
  Promise.all([loadArea('methods'), loadArea('annotations')]).then(() => {});
