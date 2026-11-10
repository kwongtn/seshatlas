import { loadArea } from '#lib/i18n/index.svelte.js';

// The Western lab's words (`learn`) and the chart's own (`charts`) arrive with the lab, never in the first load.
export const load = () => Promise.all([loadArea('learn'), loadArea('charts')]).then(() => {});
