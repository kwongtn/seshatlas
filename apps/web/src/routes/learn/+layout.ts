import { loadArea } from '#lib/i18n/index.svelte.js';

// The learners' section's words (`learn`) arrive where the section mounts, never in the first load (ADR-0092). A lab adds the chart's own
// (`charts`) with its route.
export const load = () => loadArea('learn').then(() => {});
