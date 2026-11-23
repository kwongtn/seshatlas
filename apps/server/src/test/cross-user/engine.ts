// The engine of the cross-user matrix (MU.0b): what a recipe is, how an attack becomes a request, and the checks that make a
// green result mean something. The checks collect failures (they never throw halfway), each with a kind, so a KNOWN_HOLE entry can
// say exactly which failure it expects and a different failure (a seed bug, a 500) is never swallowed by it.
import { createHash } from 'node:crypto';
import { accessOf, newId, type RouteKey, routes } from '@seshatlas/core';
import type { TestClient } from '../harness.js';
import type { Seeded, SeedIds } from './seed.js';

/** How a check can fail. A KNOWN_HOLE names the kinds it expects. */
export type FailureKind =
  | 'leak' //            a canary or an id of the other account is in the response
  | 'status' //          the response is not the one an unknown id gets (status or problem body differ)
  | 'not-refused' //     the foreign request was served (2xx) where a refusal was due, or the status is not the one named
  | 'mutated' //         a row of the database changed, vanished or appeared
  | 'unauthenticated' // the anonymous request was not answered 401
  | 'server-error' //    a 5xx anywhere
  | 'vacuous' //         the attack did not reach what it claims to attack (baseline not refused, control sees nothing)
  | 'missing-recipe'; // a route without a recipe

export interface Failure {
  kind: FailureKind;
  phase: string;
  message: string;
  /** The index of the attack (of the recipe's list) that failed, in the attack phase. */
  attack?: number;
}

export type Expect = 'same-404-as-unknown' | 'no-canary' | `refused:${number}` | `exempt:${string}`;

/** One request an attack makes. `:name` segments of the route key are filled from `params`. */
export interface Attack {
  params?: Record<string, string | number>;
  query?: Record<string, string | string[]>;
  json?: unknown;
  form?: () => FormData;
  /** Ids the request carries where the engine cannot read them (inside an uploaded file): an echo of one is not a leak. */
  echo?: string[];
  headers?: Record<string, string>;
}

/** What a recipe may use: the attacker's own seed (`o`) and the account being attacked (`f`). */
export interface Ctx {
  /** The ids and values of the attacker's own data (account B; in the control run, A itself). */
  o: SeedIds;
  ov: Seeded['v'];
  /** The ids and values of the account under attack (A; in the baseline, fresh unknown ids of the same shape). */
  f: SeedIds;
  fv: Seeded['v'];
  /** Credentials of the account under attack and of the attacker (MCP routes). */
  ot: Seeded['tokens'];
  ft: Seeded['tokens'];
}

export interface Recipe {
  expect: Expect;
  /** One request or several (a route with an id in the path and another in the body gets one attack for each). */
  attack?: (c: Ctx) => Attack | Attack[];
  /**
   * What the owner gets from the same request (proof the attack is not vacuous). Default: `not-404` for `same-404-as-unknown`,
   * `canary` (the response holds a canary of the owner) for `no-canary`, `none` otherwise.
   */
  control?: 'not-404' | 'canary' | 'ok' | 'none';
  /**
   * `strict` (default): the database is identical after the attack. `new-rows-ok`: only rows may be added. `foreign-only`: the
   * attacker's own rows (`user_id` = B) may change, nothing else may, and rows may be added (a legitimate write of its own).
   * `off`: not checked (say why in `note`).
   */
  digest?: 'strict' | 'new-rows-ok' | 'foreign-only' | 'off';
  /** Extra strings that must not appear in the attacker's responses (a day only the other account has: too common to be a global canary). */
  needles?: (c: Ctx) => string[];
  /** A check on the attacker's own response, for leaks no canary can show (a count): returns what is wrong, as `leak` failures. */
  check?: (res: { status: number; json: unknown }, c: Ctx) => string[];
  /** Extra problem codes that count as "refused" for the unknown-id baseline (default: NOT_FOUND, REFERENCE_INVALID). */
  refusals?: string[];
  /** The status the attacker must get (default for `no-canary`: any 2xx). */
  status?: number;
  /** With `refused:<status>`: the problem code the refusal must carry (an admin route says `ADMIN_ONLY`). */
  code?: string;
  /** Do not roll the database back around the attack (routes that need `VACUUM`, `PRAGMA`, ...). */
  rollback?: false;
  /** Why the attack is shaped as it is, or why a check is switched off (read by the next person). */
  note?: string;
}

export type Recipes = Partial<Record<RouteKey, Recipe>>;

// ---- unknown ids ----

/** A copy of the target's ids with every id replaced by an unknown one of the same shape. */
export function unknownIds(seed: Seeded): SeedIds {
  const out: Record<string, string> = {};
  for (const key of Object.keys(seed.ids)) out[key] = seed.unknown[key as keyof SeedIds] ?? newId();
  return out as unknown as SeedIds;
}

// ---- requests ----

export interface Sent {
  status: number;
  /** The body as text, plus the headers, for scanning. */
  text: string;
  json: unknown;
  contentType: string;
  /** The attack as sent: path, query, body, for the echo exclusion. */
  echoed: string;
}

export function fillPath(key: string, params: Attack['params'] = {}): string {
  const path = key.slice(key.indexOf(' ') + 1);
  return path.replace(/:([a-z_]+)/g, (_m, name: string) => {
    const v = params[name];
    if (v === undefined) throw new Error(`recipe for ${key} gives no value for :${name}`);
    return encodeURIComponent(String(v));
  });
}

export async function send(client: TestClient, key: string, a: Attack): Promise<Sent> {
  const method = key.slice(0, key.indexOf(' '));
  let path = fillPath(key, a.params);
  if (a.query) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(a.query))
      for (const x of Array.isArray(v) ? v : [v]) q.append(k, x);
    path += `?${q}`;
  }
  const sent = {
    ...(a.headers ? { headers: a.headers } : {}),
    ...(a.json !== undefined ? { json: a.json } : {}),
    ...(a.form ? { form: a.form() } : {}),
  };
  const res = await client.request(method, path, sent);
  const bytes = Buffer.from(await res.arrayBuffer());
  const headers = [...res.headers].map(([k, v]) => `${k}: ${v}`).join('\n');
  const text = `${bytes.toString('latin1')}\n${headers}`;
  let json: unknown = null;
  if (res.headers.get('content-type')?.includes('json'))
    try {
      json = JSON.parse(bytes.toString('utf8'));
    } catch {
      /* not JSON */
    }
  return {
    status: res.status,
    text,
    json,
    contentType: res.headers.get('content-type') ?? '',
    echoed: `${path}\n${a.json === undefined ? '' : JSON.stringify(a.json)}\n${(a.echo ?? []).join('\n')}`,
  };
}

export { type Digest, diff, digest, rolledBack } from './testing.js';

// ---- scanning ----

const ID_LIKE = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-|mcp_|req_|[0-9a-f]{32}$|persona\.my-|tpl\.my-)/;

export interface Needles {
  /** Lower-cased canaries of the account under attack. */
  canaries: string[];
  /** Its ids, as the routes print them. */
  ids: string[];
}

export function needlesOf(seed: Seeded): Needles {
  return {
    canaries: seed.canaries.map((c) => c.toLowerCase()),
    ids: Object.values(seed.ids).filter((v) => v && ID_LIKE.test(v)),
  };
}

/** What of the attacked account is in `text`. Ids the request itself carried are left out (an echo is not a leak). */
export function leaks(text: string, n: Needles, echoed = ''): string[] {
  const hay = text.toLowerCase();
  const found = n.canaries.filter((c) => hay.includes(c));
  for (const id of n.ids) if (!echoed.includes(id) && text.includes(id)) found.push(`id ${id}`);
  return found;
}

/** The problem body with the ids of this request made comparable between two runs. */
export function normalProblem(s: Sent, subst: Map<string, string>): unknown {
  if (!s.json || typeof s.json !== 'object') return s.text.split('\n')[0];
  let t = JSON.stringify(s.json, (k, v) => (k === 'instance' || k === 'trace_id' ? undefined : v));
  for (const [id, label] of subst) t = t.split(id).join(label);
  return JSON.parse(t);
}

export const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12);

export { accessOf, routes };
