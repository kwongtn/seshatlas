// Builds the controls-kit harness page on its own (the e2e spec `m85-learn-controls.spec.ts` runs it): axe and the real
// keyboard need a real browser, and the kit has no route yet. This config is not part of the app's build, and no route imports
// the harness, so it cannot reach production; the spec proves that by scanning the production build for the marker below.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  root: import.meta.dirname,
  base: './',
  resolve: { alias: { '$app/paths': `${import.meta.dirname}/app-paths.ts` } },
  plugins: [
    svelte({
      compilerOptions: {
        runes: ({ filename }) =>
          filename.split(/[/\\]/).includes('node_modules') ? undefined : true,
      },
    }),
  ],
  build: { target: 'es2022', sourcemap: false, emptyOutDir: true },
});
