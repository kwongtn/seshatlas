import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { svelteTesting } from '@testing-library/svelte/vite';
import { defineConfig } from 'vitest/config';

// The API server (apps/server) listens on 8731 in development; the web dev server proxies to it so
// cookies and CSRF checks see one origin, exactly as in production where the server serves this build.
const API = process.env.SESHATLAS_API_URL ?? 'http://localhost:8731';

export default defineConfig({
  plugins: [
    sveltekit({
      adapter: adapter({ pages: 'build', assets: 'build', fallback: 'index.html', strict: true }),
      // Absolute asset URLs: the same shell HTML is served (and cached offline) for every route.
      paths: { relative: false },
      compilerOptions: {
        runes: ({ filename }) =>
          filename.split(/[/\\]/).includes('node_modules') ? undefined : true,
      },
      // Mirrored by the server as a response header (frame-ancestors only works there).
      csp: {
        mode: 'hash',
        directives: {
          'default-src': ['self'],
          'script-src': ['self'],
          'style-src': ['self'],
          // SvelteKit's route announcer sets exactly this inline style; nothing else is allowed (E2E-001).
          'style-src-attr': [
            'unsafe-hashes',
            'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=',
          ],
          'img-src': ['self', 'blob:', 'data:'],
          'font-src': ['self'],
          'connect-src': ['self'],
          'worker-src': ['self'],
          'manifest-src': ['self'],
          'object-src': ['none'],
          'base-uri': ['self'],
          'form-action': ['self'],
        },
      },
    }),
    svelteTesting(),
  ],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: API, changeOrigin: false },
      '/healthz': { target: API },
      // M4 protocol endpoints. `/oauth/consent` is the app's own screen, so it is not proxied.
      '^/oauth/(authorize|token|register|revoke)': { target: API },
      '/mcp': { target: API },
      '/.well-known': { target: API },
    },
  },
  preview: { port: 4173, proxy: { '/api': { target: API } } },
  build: { target: 'es2022', sourcemap: false },
  // The MRE derive worker is a module worker with code splitting: `iztro` must stay a lazy chunk (the default `iife` inlines it, 1 MB).
  worker: { format: 'es' },
  test: {
    name: 'web',
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    setupFiles: ['./src/test/setup.ts'],
    restoreMocks: true,
  },
});
