import { loadArea } from '#lib/i18n/index.svelte.js';

// The connected-apps strings arrive with their screens (they are not part of the first load).
export const load = () => loadArea('mcp');
