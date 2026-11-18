// The cross-user matrix (MU.0b, docs/ideas/multi-user.md 5.1, docs/handoffs/mu-contracts.md 3.2): generated from the route table.
// Every route needs a recipe that says how the second account attacks it; a route without one fails here, naming the key.
import { type RouteKey, routes } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { accessOf, type Failure } from './engine.js';
import { KNOWN_HOLES, recipes } from './recipes.js';
import { buildWorld, runRecipe, type World } from './run.js';

let w: World;
beforeAll(async () => {
  w = await buildWorld();
}, 120_000);
afterAll(() => w?.srv.close());

const show = (fs: Failure[]) => fs.map((f) => `[${f.kind}/${f.phase}] ${f.message}`).join('\n');
const only = process.env.XU_ONLY ? new RegExp(process.env.XU_ONLY) : null;

describe('every route has a cross-user recipe and holds', () => {
  for (const [key, spec] of Object.entries(routes) as [RouteKey, (typeof routes)[RouteKey]][]) {
    if (only && !only.test(key)) continue;
    it(key, async () => {
      const recipe = recipes[key];
      if (!recipe)
        throw new Error(
          `no cross-user recipe for ${key}: write how to attack it (apps/server/src/test/cross-user/recipes-*.ts)`,
        );
      if (recipe.expect.startsWith('exempt:')) {
        expect(recipe.expect.length, `${key}: say why the route is exempt`).toBeGreaterThan(
          'exempt:'.length + 15,
        );
        return;
      }
      expect(
        ['public', 'feed'],
        `${key} is ${accessOf(spec)}: its recipe must be exempt:<reason> (public and feed routes carry no account)`,
      ).not.toContain(accessOf(spec));
      if (accessOf(spec) === 'admin')
        expect(
          [recipe.expect, recipe.code],
          `${key} is an admin route: the second account is a member and must be refused with 403 ADMIN_ONLY`,
        ).toEqual(['refused:403', 'ADMIN_ONLY']);
      const failures = await runRecipe(w, key, recipe);
      const hole = KNOWN_HOLES[key];
      if (!hole) return expect(failures, show(failures)).toEqual([]);
      const kinds = [...new Set(failures.map((f) => f.kind))].sort();
      expect(
        failures.length,
        `KNOWN_HOLES[${JSON.stringify(key)}] (${hole.slice}) now passes: remove the entry. It said: ${hole.reason}`,
      ).toBeGreaterThan(0);
      expect(
        kinds,
        `KNOWN_HOLES[${JSON.stringify(key)}] fails differently than it says:\n${show(failures)}`,
      ).toEqual([...hole.kinds].sort());
      if (hole.attacks)
        expect(
          [...new Set(failures.filter((f) => f.attack !== undefined).map((f) => f.attack))].sort(),
          `KNOWN_HOLES[${JSON.stringify(key)}] expects only attacks ${hole.attacks} to fail:\n${show(failures)}`,
        ).toEqual([...hole.attacks].sort());
    });
  }
});

describe('the engine notices a broken filter (the attacker is rigged to be the owner)', () => {
  // Same routes and recipes, but "B" sends A's own cookie: what a missing user filter would look like from outside.
  const rigged = () => ({ ...w, B: { ...w.B, client: w.A.client, userId: w.A.userId } });
  const kinds = async (key: RouteKey) =>
    [...new Set((await runRecipe(rigged(), key, recipes[key] as never)).map((f) => f.kind))].sort();

  it('flags a read of the other account by id (status differs from an unknown id, and it leaks)', async () => {
    expect(await kinds('GET /api/readings/:id')).toEqual(['leak', 'status']);
  });
  it('flags a list that holds the other account', async () => {
    expect(await kinds('GET /api/readings')).toContain('leak');
  });
  it('flags a write that changes the other account', async () => {
    expect(await kinds('PATCH /api/readings/:id')).toEqual(
      expect.arrayContaining(['mutated', 'status']),
    );
  });
});

describe('the tables themselves', () => {
  it('has no recipe or known hole for a route that does not exist', () => {
    for (const k of Object.keys(recipes))
      expect(routes, `recipe for unknown route ${k}`).toHaveProperty([k]);
    for (const k of Object.keys(KNOWN_HOLES)) {
      expect(routes, `KNOWN_HOLES entry for unknown route ${k}`).toHaveProperty([k]);
      expect(recipes, `KNOWN_HOLES entry ${k} has no recipe`).toHaveProperty([k]);
    }
  });
  it('gives every known hole a reason and a slice', () => {
    for (const [k, h] of Object.entries(KNOWN_HOLES)) {
      expect(h?.reason.length, k).toBeGreaterThan(30);
      expect(h?.kinds.length, k).toBeGreaterThan(0);
    }
  });
});
