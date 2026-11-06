// Vitest setup for component tests (jsdom).
import '@testing-library/jest-dom/vitest';

// jsdom has no matchMedia; components read prefers-reduced-motion and the colour scheme.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

// axe-core probes canvas support; jsdom has none and says so loudly. A null context is the honest answer.
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = (() =>
    null) as typeof HTMLCanvasElement.prototype.getContext;
}

// Areas that routes load with their screens (`loadArea`); components are tested without the route.
const { loadArea } = await import('../lib/i18n/index.svelte.js');
await Promise.all([
  loadArea('entities'),
  loadArea('stats'),
  loadArea('mcp'),
  loadArea('methods'),
  loadArea('annotations'),
  loadArea('charts'),
]);
