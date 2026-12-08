// The admin has no content route (MU.2, P7, ADR-0116): the whole matrix again with the second account an ADMINISTRATOR. Every
// route that answers its own caller with the caller's own rows must still refuse to read, change or leak the first account's
// content to an admin. The admin routes themselves are skipped here (they serve an admin by design); the People routes read
// metadata only, which the last test checks against the canaries.
import { type RouteKey, routes } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { users } from '../../db/schema.js';
import { testServer } from '../harness.js';
import { accessOf, type Failure, leaks, needlesOf } from './engine.js';
import { KNOWN_HOLES, recipes } from './recipes.js';
import { B_PASSPHRASE, FIELD_KEY, runRecipe, type World } from './run.js';
import { seedUser } from './seed.js';

let w: World;
beforeAll(async () => {
  const srv = await testServer({ SESHATLAS_FIELD_KEY: FIELD_KEY, SESHATLAS_MAX_USERS: '10' });
  await srv.client.setup('Ada');
  const first = await srv.ctx.db.row(srv.ctx.db.select().from(users));
  if (!first) throw new Error('no first user');
  const bClient = await srv.addUser({ name: 'Bea', passphrase: B_PASSPHRASE, role: 'admin' });
  const A = await seedUser(srv, srv.client, first.id, 'A');
  const B = await seedUser(srv, bClient, bClient.userId, 'B');
  w = { srv, A, B, anon: srv.newClient(), needlesA: needlesOf(A), needlesB: needlesOf(B) };
}, 120_000);
afterAll(() => w?.srv.close());

const show = (fs: Failure[]) => fs.map((f) => `[${f.kind}/${f.phase}] ${f.message}`).join('\n');

describe('an administrator attacks every route that holds content', () => {
  for (const [key, spec] of Object.entries(routes) as [RouteKey, (typeof routes)[RouteKey]][]) {
    const access = accessOf(spec);
    if (access !== 'own' && access !== 'shared') continue;
    if (KNOWN_HOLES[key]) continue; // the MU.4 and MU.5 holes fail for a member already; their slices fix them
    it(key, async () => {
      const recipe = recipes[key];
      if (!recipe) throw new Error(`no cross-user recipe for ${key}`);
      const failures = await runRecipe(w, key, recipe);
      expect(failures, show(failures)).toEqual([]);
    });
  }
});

describe('the People routes read metadata only', () => {
  it('holds none of the first account content, whatever it wrote', async () => {
    const b = w.B.client;
    for (const path of ['/api/people', '/api/people/invites']) {
      const res = await b.get(path);
      expect(res.status).toBe(200);
      expect(leaks(await res.text(), w.needlesA), path).toEqual([]);
    }
  });

  it('is not vacuous: the list does name both accounts', async () => {
    const list = (await (await w.B.client.get('/api/people')).json()) as {
      items: { username: string }[];
    };
    expect(list.items.map((p) => p.username).sort()).toEqual(['ada', 'bea']);
  });
});
