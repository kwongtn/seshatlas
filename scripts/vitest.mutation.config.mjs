// Vitest config of the user-scope mutation proof (scripts/mutation-user-scope.mjs, MU.0b): the server's cross-user tests with ONE source
// statement rewritten in memory while vite loads it. Nothing on disk changes, and without XU_MUTATE_FILE it is the plain suite.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('../apps/server', import.meta.url));
const { XU_MUTATE_FILE: file, XU_MUTATE_FIND: find, XU_MUTATE_REPLACE: replace = '' } = process.env;

export default defineConfig({
  root,
  plugins:
    file && find
      ? [
          {
            name: 'user-scope-mutation',
            enforce: 'pre',
            transform(code, id) {
              if (!id.split('?')[0].endsWith(`/${file}`)) return null;
              const hits = code.split(find).length - 1;
              if (hits !== 1)
                throw new Error(
                  `mutation anchor matches ${hits} times in ${file} (needs exactly 1)`,
                );
              return { code: code.replace(find, () => replace), map: null };
            },
          },
        ]
      : [],
  test: {
    name: 'server-mutation',
    include: ['src/test/cross-user/*.test.ts'],
    testTimeout: 20_000,
    // A cached transform of a mutated module would be served to the next run (and the plain suite): never cache here.
    fsModuleCache: false,
  },
});
