import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const WEB_BUILD = join(REPO, 'apps/web/build');
export const FIXTURES = join(REPO, 'fixtures');
export const E2E_ASSETS = join(REPO, 'e2e/assets');
