// Runs one recipe against the seeded world: anonymous, owner (control), attacker with unknown ids (baseline), attacker with the
// other account's ids. Every phase is rolled back, and every check says why it failed.
import type { RouteKey } from '@seshatlas/core';
import { users } from '../../db/schema.js';
import { type TestClient, type TestServer, testServer } from '../harness.js';
import {
  type Attack,
  type Ctx,
  type Digest,
  diff,
  digest,
  type Failure,
  type FailureKind,
  fillPath,
  leaks,
  type Needles,
  needlesOf,
  normalProblem,
  type Recipe,
  rolledBack,
  type Sent,
  send,
  unknownIds,
} from './engine.js';
import { type Seeded, seedUser } from './seed.js';

/** Fixed, valid 32-byte key for the encrypted client contact (not random: the randomness guard scans tests). */
/** B's own passphrase: the two accounts must not share one, or a login or passphrase attack tests nothing. */
export const B_PASSPHRASE = 'bea keeps a different passphrase';

export const FIELD_KEY = Buffer.alloc(32, 7).toString('base64');

export interface World {
  srv: TestServer;
  A: Seeded;
  B: Seeded;
  anon: TestClient;
  needlesA: Needles;
  needlesB: Needles;
}

export async function buildWorld(env: Record<string, string> = {}): Promise<World> {
  const srv = await testServer({ SESHATLAS_FIELD_KEY: FIELD_KEY, ...env });
  await srv.client.setup('Ada');
  const first = await srv.ctx.db.row(srv.ctx.db.select().from(users));
  if (!first) throw new Error('no first user');
  const bClient = await srv.addUser({ name: 'Bea', passphrase: B_PASSPHRASE });
  const A = await seedUser(srv, srv.client, first.id, 'A');
  const B = await seedUser(srv, bClient, bClient.userId, 'B');
  return { srv, A, B, anon: srv.newClient(), needlesA: needlesOf(A), needlesB: needlesOf(B) };
}

const ctxOf = (o: Seeded, f: Seeded, fIds = f.ids): Ctx => ({
  o: o.ids,
  ov: o.v,
  f: fIds,
  fv: f.v,
  ot: o.tokens,
  ft: f.tokens,
});

const attacksOf = (r: Recipe, c: Ctx): Attack[] => {
  const a = r.attack?.(c) ?? {};
  return Array.isArray(a) ? a : [a];
};

/** One request phase: rolled back, and the client's cookie jar restored (a logout or a rotation must not end the shared client's session). */
async function phase<T>(
  srv: TestServer,
  client: TestClient,
  roll: boolean,
  fn: () => Promise<T>,
): Promise<T> {
  const cookies = new Map(client.cookies);
  const csrf = client.csrf;
  try {
    return await rolledBack(srv, roll, fn);
  } finally {
    client.cookies.clear();
    for (const [k, v] of cookies) client.cookies.set(k, v);
    client.csrf = csrf;
  }
}

const REFUSAL_OK = ['NOT_FOUND', 'REFERENCE_INVALID'];
const code = (s: Sent) => (s.json as { code?: string } | null)?.code;

/** All failures of one recipe on one route (empty = the route holds). */
export async function runRecipe(w: World, key: RouteKey, recipe: Recipe): Promise<Failure[]> {
  const { srv, A, B } = w;
  const failures: Failure[] = [];
  let current: number | undefined; // the attack being sent in phase 4
  const fail = (kind: FailureKind, phase: string, message: string) =>
    failures.push({
      kind,
      phase,
      message,
      ...(phase === 'attack' && current !== undefined ? { attack: current } : {}),
    });
  const roll = recipe.rollback !== false;
  const noServerError = (s: Sent, phase: string) => {
    if (s.status >= 500) fail('server-error', phase, `HTTP ${s.status}: ${s.text.slice(0, 200)}`);
  };

  // 1. anonymous: no cookie, the attacker's ids
  const anonCtx = ctxOf(B, A);
  for (const a of attacksOf(recipe, anonCtx)) {
    const s = await phase(srv, w.anon, roll, () => send(w.anon, key, a));
    noServerError(s, 'anonymous');
    if (s.status !== 401 || code(s) !== 'UNAUTHENTICATED')
      fail(
        'unauthenticated',
        'anonymous',
        `expected 401 UNAUTHENTICATED, got ${s.status} ${code(s) ?? ''}`,
      );
  }

  // 2. the owner, with the same request: proof that the attack reaches something
  const control =
    recipe.control ??
    (recipe.expect === 'no-canary'
      ? 'canary'
      : recipe.expect === 'same-404-as-unknown'
        ? 'not-404'
        : 'none');
  if (control !== 'none') {
    let saw = false;
    for (const a of attacksOf(recipe, ctxOf(A, A))) {
      const s = await phase(srv, A.client, roll, () => send(A.client, key, a));
      noServerError(s, 'control');
      if (control === 'not-404' && s.status === 404)
        fail(
          'vacuous',
          'control',
          `the owner gets 404 for ${fillPath(key, a.params)}: the attack does not name a real object`,
        );
      if (control === 'ok' && (s.status < 200 || s.status > 299))
        fail('vacuous', 'control', `the owner gets ${s.status} ${code(s) ?? ''}`);
      if (control === 'canary' && leaks(s.text, w.needlesA).length) saw = true;
    }
    if (control === 'canary' && !saw)
      fail(
        'vacuous',
        'control',
        'the owner sees none of its own canaries: the check below would pass for any response',
      );
  }

  // 3. the attacker with unknown ids (same shape as the other account's)
  const unknown = unknownIds(A);
  const subst = new Map<string, string>();
  for (const k of Object.keys(A.ids) as (keyof typeof A.ids)[]) {
    subst.set(A.ids[k], `<${k}>`);
    subst.set(unknown[k], `<${k}>`);
  }
  const baseline: Sent[] = [];
  if (recipe.expect === 'same-404-as-unknown') {
    for (const a of attacksOf(recipe, ctxOf(B, A, unknown))) {
      const s = await phase(srv, B.client, roll, () => send(B.client, key, a));
      noServerError(s, 'baseline');
      baseline.push(s);
      const refused =
        s.status >= 400 &&
        s.status < 500 &&
        [...REFUSAL_OK, ...(recipe.refusals ?? [])].includes(code(s) ?? '');
      if (!refused)
        fail(
          'vacuous',
          'baseline',
          `an unknown id is not refused as not found: ${s.status} ${code(s) ?? ''} ${JSON.stringify(s.json).slice(0, 200)}`,
        );
      if (recipe.status !== undefined && s.status !== recipe.status)
        fail('vacuous', 'baseline', `expected ${recipe.status} for an unknown id, got ${s.status}`);
    }
  }

  // 4. the attacker with the other account's ids
  const before: Digest = await digest(srv);
  const attacks = attacksOf(recipe, ctxOf(B, A));
  let i = 0;
  for (const a of attacks) {
    current = i;
    const s = await phase(srv, B.client, roll, async () => {
      const r = await send(B.client, key, a);
      // look at the database inside the savepoint, before it is undone
      if (recipe.digest !== 'off') {
        const d = diff(
          before,
          await digest(srv),
          recipe.digest === 'foreign-only' ? B.userId : undefined,
        );
        const mutated =
          recipe.digest === 'strict' || recipe.digest === undefined
            ? [...d.lost, ...d.added]
            : d.lost;
        if (mutated.length)
          fail('mutated', 'attack', `the database changed: ${mutated.slice(0, 4).join(' | ')}`);
      }
      return r;
    });
    noServerError(s, 'attack');
    const extra = recipe.needles?.(ctxOf(B, A)) ?? [];
    const found = [
      ...leaks(s.text, w.needlesA, s.echoed),
      ...extra.filter((x) => s.text.includes(x)).map((x) => `string ${x}`),
    ];
    if (found.length) fail('leak', 'attack', `the response holds ${found.slice(0, 5).join(', ')}`);
    for (const m of recipe.check?.({ status: s.status, json: s.json }, ctxOf(B, A)) ?? [])
      fail('leak', 'attack', m);
    if (recipe.expect === 'same-404-as-unknown') {
      const base = baseline[i];
      if (base) {
        const same =
          s.status === base.status &&
          JSON.stringify(normalProblem(s, subst)) === JSON.stringify(normalProblem(base, subst));
        if (!same)
          fail(
            'status',
            'attack',
            `${s.status} ${JSON.stringify(normalProblem(s, subst)).slice(0, 240)} differs from the unknown id's ${base.status} ${JSON.stringify(normalProblem(base, subst)).slice(0, 240)}`,
          );
      }
    } else if (recipe.expect.startsWith('refused:')) {
      const want = Number(recipe.expect.slice('refused:'.length));
      if (s.status !== want || (recipe.code !== undefined && code(s) !== recipe.code))
        fail(
          'not-refused',
          'attack',
          `expected ${want} ${recipe.code ?? ''}, got ${s.status} ${code(s) ?? ''}`,
        );
    } else if (recipe.expect === 'no-canary') {
      const ok =
        recipe.status !== undefined
          ? s.status === recipe.status
          : s.status >= 200 && s.status < 300;
      if (!ok)
        fail(
          'not-refused',
          'attack',
          `expected ${recipe.status ?? '2xx'}, got ${s.status} ${code(s) ?? ''}`,
        );
    }
    i++;
  }
  return failures;
}
