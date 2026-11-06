// Writes schemas/bundle.v1.json from the BundleSidecar Zod schema (ADR-0002). A test fails while the
// committed file is stale. Usage: corepack pnpm --filter @seshatlas/core gen:bundle-schema
import { writeFileSync } from 'node:fs';
import { bundleJsonSchemaText } from '../src/bundle/sidecar.js';

const path = new URL('../../../schemas/bundle.v1.json', import.meta.url);
writeFileSync(path, bundleJsonSchemaText());
console.log(`wrote ${path.pathname}`);
