import { loadArea } from '#lib/i18n/index.svelte.js';

// The Glossary page and the guide lines of the (i) have their words in the `guides` area (ADR-0081).
export const load = () => loadArea('guides');
