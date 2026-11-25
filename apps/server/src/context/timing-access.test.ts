// MM.4a: the Western timing view is the owner's (access `own`), and the switch is each account's own setting. Another account reads
// nothing through it: an entity of someone else is the same 404 as an id that does not exist, with the switch on for both; with the
// switch off for the asker the route does not exist for them. (The cross-user matrix holds the recipe of the route as well.)
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addPerson,
  B,
  type Fixture,
  openFixture,
  switchOn,
  timing,
  timingPath,
} from './timing-fixture.js';

let f: Fixture;
beforeAll(async () => {
  f = await openFixture();
  await switchOn(f.c);
}, 90_000);
afterAll(() => f.close());

const Q = { technique: 'solar-return', target: '2026' };
const GHOST = '01a21261-0ae4-75f9-9bfd-e3864ef2653f';
const problem = async (res: Response) => ({ status: res.status, body: await res.json() });

describe('another account', () => {
  it('cannot read the view of an entity that is not its own: the same 404 as an unknown id, and no birth data in it', async () => {
    const bea = await f.s.addUser({ name: 'Bea' });
    await switchOn(bea);
    const own = await addPerson(bea, 'Bea Own', { ...B, datetime: '1985-03-03T03:03:00+00:00' });
    expect((await timing({ c: bea, entityId: own }, Q)).status).toBe('ok');

    const foreign = await problem(await bea.get(timingPath(f.entityId, Q)));
    const unknown = await problem(await bea.get(timingPath(GHOST, Q)));
    expect(foreign.status).toBe(404);
    expect(foreign).toEqual(unknown);
    expect(JSON.stringify(foreign)).not.toMatch(/1990|Tim Timing|virgo/i);
    // and the owner still reads their own
    expect((await timing(f, Q)).status).toBe('ok');
  });

  it('has its own switch: off for one account is a missing route for that account only', async () => {
    const cy = await f.s.addUser({ name: 'Cy' });
    const own = await addPerson(cy, 'Cy Own', B);
    const off = await problem(await cy.get(timingPath(own, Q)));
    expect(off.status).toBe(404);
    expect(off).toEqual(await problem(await cy.get(`/api/entities/${own}/charts/nope`)));
    expect((await timing(f, Q)).status).toBe('ok');
    await switchOn(cy);
    expect((await timing({ c: cy, entityId: own }, Q)).status).toBe('ok');
  });

  it('is not signed in: 401 like every route of the owner', async () => {
    const anon = f.s.newClient();
    const res = await anon.get(timingPath(f.entityId, Q));
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ code: 'UNAUTHENTICATED' });
  });
});
