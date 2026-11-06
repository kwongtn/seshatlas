// Test-only preload (NODE_OPTIONS=--import): `import('sweph')` fails, so the server boots on the built-in astronomy
// library exactly as on a platform with no prebuilt Swiss Ephemeris binary (ADR-0051, reason `swisseph_load_failed`).
import { register } from 'node:module';

const hooks = `export async function resolve(specifier, context, next) {
  if (specifier === 'sweph') throw new Error('sweph is not available (e2e harness)');
  return next(specifier, context);
}`;
register(`data:text/javascript,${encodeURIComponent(hooks)}`);
