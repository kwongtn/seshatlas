import { loadArea } from '#lib/i18n/index.svelte.js';

// I Ching, method facts and the methods tab have their strings in the `methods` area.
// The link to the review list and its count: the `annotations` area.
export const load = async () => {
  await Promise.all([loadArea('methods'), loadArea('annotations')]);
};
