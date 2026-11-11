// The MRE route wiring (brief S1): every route has a handler, needs a cookie session (a bearer token is refused), is not an MCP tool,
// and a handler file that is still S1's stub answers 404 until its owner replaces it whole.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AppError, routeEntries } from '@seshatlas/core';
import { TOOLS } from '@seshatlas/mcp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { handlers } from '../app.js';
import { localToken } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { adoptHandlers } from './adopt.js';
import { capabilitiesHandlers } from './capabilities.js';
import { caseTrashHandlers } from './case-trash.js';
import { casesHandlers } from './cases.js';
import { deriveHandlers } from './derive.js';
import { rectifyPackHandlers } from './pack.js';
import { revisionsHandlers } from './revisions.js';
import { summaryHandlers } from './summary.js';

const ID = '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e';
const keys: string[] = routeEntries
  .filter((e) => e.path.startsWith('/api/rectify/'))
  .map((e) => e.key);
const fill = (key: string) =>
  key
    .replace(':id', ID)
    .replace(':job', ID)
    .replace(':revision', '1')
    .replace(':key', 'q1')
    .split(' ') as [string, string];

let s: TestServer;
let owner: TestClient;
beforeAll(async () => {
  s = await testServer();
  owner = s.client;
  await owner.setup();
});
afterAll(async () => {
  await s.close();
});

describe('MRE routes', () => {
  it('has a handler for each of the 22 routes', () => {
    expect(keys).toHaveLength(22);
    for (const key of keys)
      expect(typeof handlers[key as keyof typeof handlers], key).toBe('function');
  });

  it('refuses a logged-out request and a bearer token with 401, on every route', async () => {
    const { token } = await localToken(owner, {});
    const anon = s.newClient();
    for (const key of keys) {
      const [method, path] = fill(key);
      const sent = { noCsrf: true, headers: { authorization: `Bearer ${token}` } };
      const bare = await anon.request(method as string, path as string, { noCsrf: true });
      const bearer = await anon.request(method as string, path as string, sent);
      expect(bare.status, `${key} anonymous`).toBe(401);
      expect(bearer.status, `${key} bearer`).toBe(401);
    }
  });

  it('is not an MCP tool', () => {
    const published = JSON.stringify(TOOLS.map((t) => [t.name, t.title, t.description]));
    expect(published).not.toMatch(/rectif|reverse.?engineer/i);
  });
});

describe('S1 stubs', () => {
  const here = (f: string) => fileURLToPath(new URL(f, import.meta.url));
  const FILES = [
    ['adopt.ts', adoptHandlers],
    ['capabilities.ts', capabilitiesHandlers],
    ['case-trash.ts', caseTrashHandlers],
    ['cases.ts', casesHandlers],
    ['derive.ts', deriveHandlers],
    ['pack.ts', rectifyPackHandlers],
    ['revisions.ts', revisionsHandlers],
    ['summary.ts', summaryHandlers],
  ] as const;
  // An owner replaces its file whole, which drops the marker and with it the stub check for that file.
  const stubbed = FILES.filter(([f]) => readFileSync(here(f), 'utf8').includes('Stub (MRE S1)'));

  it('covers each route exactly once across the handler files', () => {
    const all = FILES.flatMap(([, h]) => Object.keys(h));
    expect([...all].sort()).toEqual([...keys].sort());
  });

  it.each(stubbed)('%s answers NOT_FOUND until replaced', (_file, h) => {
    for (const [key, handler] of Object.entries(h)) {
      let thrown: unknown;
      try {
        (handler as () => unknown)();
      } catch (e) {
        thrown = e;
      }
      expect(thrown, key).toBeInstanceOf(AppError);
      expect((thrown as AppError).code, key).toBe('NOT_FOUND');
    }
  });

  it('answers 404 over HTTP for a logged-in person while capabilities is still a stub', async () => {
    if (!stubbed.some(([f]) => f === 'capabilities.ts')) return;
    const r = await owner.get('/api/rectify/capabilities');
    expect(r.status).toBe(404);
    expect(((await r.json()) as { code: string }).code).toBe('NOT_FOUND');
  });
});
