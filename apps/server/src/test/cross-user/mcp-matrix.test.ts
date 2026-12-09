// The cross-user matrix of the MCP server (MU.0b, docs/handoffs/mu-contracts.md 3.2 and 3.11): what the second account B can read or
// write through /mcp with the ids and canaries of the first account A. Generated from `TOOLS`, `RESOURCE_TEMPLATES` and the prompt
// packs of `@seshatlas/mcp`: a tool without a recipe fails here, naming the tool. Each recipe is proved twice (not vacuous): the
// owner with the same request succeeds (and shows a canary where the answer can carry one), and B with an UNKNOWN id of the same
// shape is refused; B with A's id must then get the SAME error. Writes: B's calls leave no row of A changed and write only B's own
// audit rows and export records. The bearer gate reads the wall clock while the app runs on the harness clock: the Date is pinned.
import { RESOURCE_TEMPLATES, TOOLS, type ToolName } from '@seshatlas/mcp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AUTHOR, pinClock, withTrailer } from '../../mcp/fixtures-a.js';
import { ALL_SCOPES, localToken, rpc } from '../../mcp/testing.js';
import { T0 } from '../harness.js';
import {
  type Ctx,
  type Digest,
  diff,
  digest,
  type Failure,
  type FailureKind,
  leaks,
  rolledBack,
  unknownIds,
} from './engine.js';
import type { Slice } from './known-holes.js';
import { buildWorld, type World } from './run.js';
import { canary, type Seeded } from './seed.js';

type Args = Record<string, unknown>;

/** `same-error-as-unknown`: B with A's id gets the error B gets for an unknown id. `no-canary`: nothing of A in the answer. */
export interface McpRecipe {
  expect: 'same-error-as-unknown' | 'no-canary';
  /** The arguments of the attack (a pure function of the context: B's own ids in `o`, A's in `f`, unknown ones in the baseline). */
  args: (c: Ctx) => Args | Args[];
  /** What the owner must see: `canary` (default for no-canary: a canary of A in the answer), `ok` (success only), `none`. */
  control?: 'canary' | 'ok' | 'none';
  /**
   * Calls on B's OWN objects that ask for more than the object (history, entities, the querent): served as usual, and nothing of A
   * may come back (the owner must be served too).
   */
  served?: (c: Ctx) => Args | Args[];
  note?: string;
}

/** The seeded account A is `f` and `o` in the control run; B is `o` in the attack. */
const ctxOf = (o: Seeded, f: Seeded, ids = f.ids): Ctx => ({
  o: o.ids,
  ov: o.v,
  f: ids,
  fv: f.v,
  ot: o.tokens,
  ft: f.tokens,
});

const a = (table: string, field: string) => canary(table, field, 'A');
const when = { datetime: '2026-10-31T17:48:00+08:00', tz: 'Asia/Kuala_Lumpur' };
const REPORT_TEXT = withTrailer('## Another view\n\nA plain proposal.');

// ---------------------------------------------------------------------------------------------------------------------
// The recipes. `Record<ToolName, McpRecipe>`: a tool added to packages/mcp without an entry here does not compile, and the
// generated test fails at run time with "no cross-user recipe for MCP tool x" for the same reason.
// ---------------------------------------------------------------------------------------------------------------------
export const mcpRecipes: Record<ToolName, McpRecipe> = {
  get_policy: {
    expect: 'no-canary',
    args: () => ({}),
    control: 'ok',
    note: 'static text of the server',
  },
  list_decks: {
    expect: 'no-canary',
    args: () => ({}),
    control: 'ok',
    note: 'the decks of the instance: names and counts only, no personal layer',
  },
  get_deck: {
    expect: 'no-canary',
    args: (c) => ({ deck_id: c.fv.deck_id }),
    note: 'card names carry the caller own annotation (A: CANARY_user_annotations_name_A on major-00)',
  },
  get_card: {
    expect: 'no-canary',
    args: (c) => ({ card_ref: `${c.fv.deck_id}/${c.fv.card_key}` }),
    note: 'the resolved meaning merges the caller own overlay and annotation: B must get its own, never A',
  },
  list_spreads: {
    expect: 'no-canary',
    args: () => ({}),
    control: 'ok',
    note: 'the spreads of the instance: no personal text is merged in',
  },
  get_spread: {
    expect: 'no-canary',
    args: () => ({ spread_id: 'three-card' }),
    control: 'ok',
    note: 'no position annotation is seeded, so the answer holds no canary',
  },
  search_readings: {
    expect: 'no-canary',
    args: (c): Args[] => [
      { query: a('readings', 'question') },
      { query: 'CANARY' },
      { query: a('interpretations', 'body_markdown') },
      { querent_entity_id: c.f.client },
      { mentions_entity_id: c.f.entity },
      { tags: [c.fv.tag_name] },
      { deck_id: c.fv.deck_id },
    ],
    note: 'full-text and every filter that names an id or a tag of A; B has its own readings, never A',
  },
  get_reading: {
    expect: 'same-error-as-unknown',
    args: (c): Args[] => [
      { reading_id: c.f.reading, include: ['interpretations', 'followups', 'facts', 'snapshots'] },
      { reading_id: c.f.reading_client },
    ],
  },
  get_context_bundle: {
    expect: 'same-error-as-unknown',
    // The path-like id is A's reading; the body-like ids sit on B's OWN reading (a foreign template or interpretation id)
    args: (c): Args[] => [
      { reading_id: c.f.reading },
      { reading_id: c.f.reading_client, variant: 'minimal' },
      { reading_id: c.f.reading, format: 'json' },
      { reading_id: c.o.reading, template_id: c.f.template },
      {
        reading_id: c.o.reading,
        variant: 'continue',
        question: 'And what changed since then?',
        interpretation_id: c.f.interp_accepted,
      },
    ],
    // the bundle of B's own reading pulls related readings, people and charts: only B's own may come into it
    served: (c): Args[] => [
      {
        reading_id: c.o.reading,
        toggles: { history: 20, querent: true, entities: true, astro: true, charts: true },
      },
      { reading_id: c.o.reading, variant: 'minimal', format: 'both' },
    ],
  },
  list_entities: {
    expect: 'no-canary',
    args: (): Args[] => [
      {},
      { query: a('entities', 'name') },
      { query: a('entities', 'name_client') },
      { query: 'CANARY', type: ['person'] },
    ],
  },
  get_entity: {
    expect: 'same-error-as-unknown',
    args: (c): Args[] => [{ entity_id: c.f.entity }, { entity_id: c.f.client }],
  },
  get_astro_context: {
    expect: 'no-canary',
    args: () => when,
    control: 'ok',
    note: 'computed from the typed instant; nothing stored is read',
  },
  get_entity_chart: {
    expect: 'same-error-as-unknown',
    args: (c) => ({ entity_id: c.f.entity }),
  },
  get_statistics: {
    expect: 'no-canary',
    args: (c): Args[] => [{}, { querent: c.f.client }, { deck: c.fv.deck_id }],
    control: 'ok',
    note: 'counts by card, orientation and suit hold no free text, so no canary can appear; a tag filter is echoed back (an echo is not a leak) and is proved by the equality test below',
  },
  list_open_predictions: {
    expect: 'no-canary',
    args: () => ({ until: '2027-06-01T00:00:00+08:00' }),
    control: 'ok',
    note: 'SEED GAP: needs an open prediction with a check-in (the seeded one is closed by its follow-up); only the answer shape is proved',
  },
  add_interpretation: {
    expect: 'same-error-as-unknown',
    args: (c) => ({ reading_id: c.f.reading, body_markdown: REPORT_TEXT, author: AUTHOR }),
    note: 'a write: B names the reading of A. Nothing may be stored (the interpretations table is compared as a whole)',
  },
};

/** A resource read or a prompt: the same two proofs. */
interface McpOther {
  expect: 'same-error-as-unknown' | 'no-canary';
  /** JSON-RPC method and params of the attack. */
  req: (c: Ctx, w: { prompt: string }) => { method: string; params: Args };
  control?: 'canary' | 'ok' | 'none';
  note?: string;
}

const readUri = (uri: string) => ({ method: 'resources/read', params: { uri } });

export const mcpResources: Record<string, McpOther> = {
  'resource:readings': {
    expect: 'same-error-as-unknown',
    req: (c) => readUri(`seshatlas://readings/${c.f.reading}`),
  },
  'resource:entities': {
    expect: 'same-error-as-unknown',
    req: (c) => readUri(`seshatlas://entities/${c.f.entity}`),
  },
  'resource:decks': {
    expect: 'no-canary',
    req: (c) => readUri(`seshatlas://decks/${c.fv.deck_id}`),
    note: 'global deck; B reads its own personal layer of it, never A',
  },
  'resource:spreads': {
    expect: 'no-canary',
    req: () => readUri('seshatlas://spreads/three-card'),
    control: 'ok',
    note: 'global spread, no personal text',
  },
  'prompt:get': {
    expect: 'same-error-as-unknown',
    req: (c, w) => ({
      method: 'prompts/get',
      params: { name: w.prompt, arguments: { reading_id: c.f.reading } },
    }),
    note: 'a prompt assembles the context bundle of the reading named in its arguments',
  },
  'prompt:personal-template': {
    expect: 'same-error-as-unknown',
    req: (c) => ({
      method: 'prompts/get',
      params: { name: c.f.template, arguments: { reading_id: c.o.reading } },
    }),
    control: 'none',
    note: 'A personal prompt template is not a prompt of the server (only installed packs are), so the name is unknown for B, as an unknown name is',
  },
};

// ---------------------------------------------------------------------------------------------------------------------
// Known holes: today's failures that MU.4 (OAuth and MCP per user) or a real fix removes. Same discipline as the HTTP matrix.
// ---------------------------------------------------------------------------------------------------------------------
export interface McpHole {
  slice: Slice;
  kinds: FailureKind[];
  reason: string;
}
export const MCP_HOLES: Record<string, McpHole> = {};

// ---------------------------------------------------------------------------------------------------------------------
// The runner
// ---------------------------------------------------------------------------------------------------------------------
/** Tables a call writes by being made: the audit trail of the call, the export record, scope counters, last-used times. */
const CALL_TABLES: ReadonlySet<string> = new Set([
  'audit_events',
  'export_records',
  'client_scope_usage',
  'oauth_clients',
]);

/** `diff()` without the rows of the tables a call writes by being made (diff() lines read `table: row`). */
const changedOutside = (before: Digest, after: Digest): string[] => {
  const d = diff(before, after);
  return [...d.lost, ...d.added].filter((l) => !CALL_TABLES.has(l.slice(0, l.indexOf(':'))));
};

let w: World;
/** Maximal tokens: every scope, no redaction, may see clients. B attacks with one of these, A's control uses its own. */
let strong: { A: string; B: string };
const unknown = () => unknownIds(w.A);

interface Got {
  status: number;
  raw: string;
  /** The text of a successful answer. */
  text: string;
  /** Set when the call was refused: the tool error `{error, message}` or the JSON-RPC error `{code, message}`. */
  refused: { code: string; message: string } | null;
}

async function send(token: string, method: string, params: Args): Promise<Got> {
  const r = await rpc(w.srv.app, token, method, params);
  const m = r.message;
  if (m?.error)
    return {
      status: r.status,
      raw: r.raw,
      text: '',
      refused: { code: String(m.error.code), message: m.error.message },
    };
  const res = m?.result as
    | {
        content?: { text: string }[];
        isError?: boolean;
        messages?: unknown[];
        contents?: unknown[];
      }
    | undefined;
  if (method === 'tools/call') {
    const text = res?.content?.map((c) => c.text).join('\n') ?? '';
    if (res?.isError) {
      let e: { error?: string; message?: string } = {};
      try {
        e = JSON.parse(text) as typeof e;
      } catch {
        /* the SDK's own validation text */
      }
      return {
        status: r.status,
        raw: r.raw,
        text: '',
        refused: { code: e.error ?? 'TOOL_ERROR', message: e.message ?? text },
      };
    }
    return { status: r.status, raw: r.raw, text, refused: null };
  }
  return { status: r.status, raw: r.raw, text: JSON.stringify(res ?? null), refused: null };
}

const callOf = (name: string, args: Args) => ({
  method: 'tools/call',
  params: { name, arguments: args },
});

/** The refusal with the ids of this attack made comparable between the attack and the baseline. */
const normal = (g: Got, subst: Map<string, string>): string => {
  let t = JSON.stringify({ status: g.status, refused: g.refused });
  for (const [id, label] of subst) t = t.split(id).join(label);
  return t;
};

function substitutions(): Map<string, string> {
  const unk = unknown();
  const subst = new Map<string, string>();
  for (const k of Object.keys(w.A.ids) as (keyof typeof w.A.ids)[]) {
    subst.set(w.A.ids[k], `<${k}>`);
    subst.set(unk[k], `<${k}>`);
  }
  return subst;
}

const rows = (d: Digest, table: string) => [...(d.get(table) ?? [])];
const parsed = (d: Digest, table: string) =>
  rows(d, table).map((r) => JSON.parse(r) as Record<string, unknown>);

interface Request {
  method: string;
  params: Args;
}

/** All failures of one recipe (empty = the surface holds). `token` is the attacker's credential. */
async function runRecipe(
  label: string,
  recipe: { expect: McpRecipe['expect']; control?: McpRecipe['control'] },
  requests: (c: Ctx) => Request[],
  attackerToken: string,
): Promise<Failure[]> {
  const failures: Failure[] = [];
  const fail = (kind: FailureKind, phase: string, message: string) =>
    failures.push({ kind, phase, message: `${label}: ${message}` });
  const gate = (g: Got, phase: string) => {
    if (g.status >= 500) fail('server-error', phase, `HTTP ${g.status}: ${g.raw.slice(0, 200)}`);
    else if (g.status !== 200)
      fail(
        'vacuous',
        phase,
        `the call did not reach the server: HTTP ${g.status} ${g.raw.slice(0, 120)}`,
      );
  };
  const control = recipe.control ?? (recipe.expect === 'no-canary' ? 'canary' : 'ok');

  // 1. the owner, with its own ids: the attack is not vacuous
  if (control !== 'none') {
    let saw = false;
    for (const rq of requests(ctxOf(w.A, w.A))) {
      const g = await rolledBack(w.srv, true, () => send(strong.A, rq.method, rq.params));
      gate(g, 'control');
      if (g.refused)
        fail('vacuous', 'control', `the owner is refused too: ${JSON.stringify(g.refused)}`);
      if (control === 'canary' && leaks(g.raw, w.needlesA).length) saw = true;
    }
    if (control === 'canary' && !saw)
      fail(
        'vacuous',
        'control',
        'the owner sees none of its own canaries: the check would pass for any answer',
      );
  }

  // 2. B with unknown ids of the same shape: refused
  const baseline: Got[] = [];
  if (recipe.expect === 'same-error-as-unknown')
    for (const rq of requests(ctxOf(w.B, w.A, unknown()))) {
      const g = await rolledBack(w.srv, true, () => send(attackerToken, rq.method, rq.params));
      gate(g, 'baseline');
      baseline.push(g);
      if (!g.refused)
        fail('vacuous', 'baseline', `an unknown id is not refused: ${g.text.slice(0, 160)}`);
    }

  // 3. B with the ids of A
  const subst = substitutions();
  let i = 0;
  for (const rq of requests(ctxOf(w.B, w.A))) {
    const before = await digest(w.srv);
    const g = await rolledBack(w.srv, true, async () => {
      const got = await send(attackerToken, rq.method, rq.params);
      const after = await digest(w.srv);
      const changed = changedOutside(before, after);
      if (changed.length)
        fail('mutated', 'attack', `a row changed or appeared: ${changed.slice(0, 3).join(' | ')}`);
      // what the call itself records must be B's own: audit rows and export records name B, never A
      for (const t of ['audit_events', 'export_records'])
        for (const r of parsed(after, t))
          if (!rows(before, t).includes(JSON.stringify(r)) && r.user_id !== w.B.userId)
            fail(
              'mutated',
              'attack',
              `${t}: a new row belongs to ${String(r.user_id)}, not to the caller`,
            );
      const lostCall = [...diff(before, after).lost].filter((l) =>
        /^(audit_events|export_records):/.test(l),
      );
      if (lostCall.length)
        fail('mutated', 'attack', `a record of a call was changed: ${lostCall[0]}`);
      return got;
    });
    gate(g, 'attack');
    const echoed = JSON.stringify(rq.params);
    const found = leaks(g.raw, w.needlesA, echoed);
    if (found.length) fail('leak', 'attack', `the answer holds ${found.slice(0, 5).join(', ')}`);
    if (recipe.expect === 'same-error-as-unknown') {
      const base = baseline[i];
      if (base && normal(g, subst) !== normal(base, subst))
        fail(
          'status',
          'attack',
          `${normal(g, subst).slice(0, 220)} differs from the unknown id's ${normal(base, subst).slice(0, 220)}`,
        );
    } else if (g.refused) {
      fail('not-refused', 'attack', `expected a success, got ${JSON.stringify(g.refused)}`);
    }
    i++;
  }
  return failures;
}

const show = (fs: Failure[]) => fs.map((f) => `[${f.kind}/${f.phase}] ${f.message}`).join('\n');

/** Asserts the failures against the MCP_HOLES entry of `key` (the HTTP matrix discipline). */
function judge(key: string, failures: Failure[]) {
  const hole = MCP_HOLES[key];
  if (!hole) return expect(failures, show(failures)).toEqual([]);
  const kinds = [...new Set(failures.map((f) => f.kind))].sort();
  expect(
    failures.length,
    `MCP_HOLES[${JSON.stringify(key)}] (${hole.slice}) now passes: remove the entry. It said: ${hole.reason}`,
  ).toBeGreaterThan(0);
  expect(
    kinds,
    `MCP_HOLES[${JSON.stringify(key)}] fails differently than it says:\n${show(failures)}`,
  ).toEqual([...hole.kinds].sort());
}

/** The names of the prompts the server lists for `token`. */
async function promptNames(token: string): Promise<string[]> {
  const r = await rpc(w.srv.app, token, 'prompts/list');
  const result = r.message?.result as { prompts: { name: string }[] } | undefined;
  return (result?.prompts ?? []).map((p) => p.name);
}

const asList = (x: Args | Args[]): Args[] => (Array.isArray(x) ? x : [x]);

beforeAll(async () => {
  pinClock();
  w = await buildWorld();
  const make = async (s: Seeded, name: string) => {
    const t = await localToken(s.client, {
      name,
      scopes: ALL_SCOPES,
      redaction_profile: 'none',
      can_see_clients: true,
    });
    // 60 calls a minute by default: this file makes more (the limiter has its own tests)
    for (const id of [t.id, s.ids.app_pat, s.ids.app_oauth])
      await s.client.ok(s.client.patch(`/api/connected-apps/${id}`, { rate_limit_per_min: 6000 }));
    return t.token;
  };
  strong = { A: await make(w.A, 'xuser strong A'), B: await make(w.B, 'xuser strong B') };
}, 120_000);

afterAll(async () => {
  vi.useRealTimers();
  await w?.srv.close();
});

/** B attacks with a token of every kind: the strong personal token, and the token OAuth issued to B's connected app. */
const attackers = () => [
  { kind: 'pat', token: strong.B },
  { kind: 'oauth', token: w.B.tokens.oauth.access_token },
];

describe('every MCP tool has a cross-user recipe and holds', () => {
  for (const spec of TOOLS)
    it(`tool ${spec.name}`, async () => {
      const recipe = mcpRecipes[spec.name];
      if (!recipe)
        throw new Error(
          `no cross-user recipe for MCP tool ${spec.name}: write how to attack it (apps/server/src/test/cross-user/mcp-matrix.test.ts)`,
        );
      const failures: Failure[] = [];
      for (const att of attackers())
        failures.push(
          ...(await runRecipe(
            `${spec.name} (${att.kind})`,
            recipe,
            (c) => asList(recipe.args(c)).map((a) => callOf(spec.name, a)),
            att.token,
          )),
        );
      if (recipe.served) {
        const own = recipe.served;
        for (const att of attackers())
          failures.push(
            ...(await runRecipe(
              `${spec.name} served (${att.kind})`,
              { expect: 'no-canary', control: 'ok' },
              (c) => asList(own(c)).map((a) => callOf(spec.name, a)),
              att.token,
            )),
          );
      }
      judge(`tool:${spec.name}`, failures);
    });
});

describe('resources and prompts hold', () => {
  it('has a recipe for every resource template', () => {
    for (const t of RESOURCE_TEMPLATES)
      expect(mcpResources, `no cross-user recipe for MCP resource ${t.name}`).toHaveProperty([
        `resource:${t.kind}`,
      ]);
  });

  for (const [key, recipe] of Object.entries(mcpResources))
    it(key, async () => {
      const first = (await promptNames(strong.B))[0];
      if (!first) throw new Error('the server lists no prompt: the prompt packs are not installed');
      const failures: Failure[] = [];
      for (const att of attackers())
        failures.push(
          ...(await runRecipe(
            `${key} (${att.kind})`,
            recipe,
            (c) => [recipe.req(c, { prompt: first })],
            att.token,
          )),
        );
      judge(key, failures);
    });
});

describe('what a listing shows', () => {
  it('holds nothing of the other account (tools, resource templates, prompts)', async () => {
    for (const att of attackers())
      for (const method of [
        'tools/list',
        'resources/templates/list',
        'resources/list',
        'prompts/list',
      ]) {
        const r = await rpc(w.srv.app, att.token, method);
        expect(r.status, `${att.kind} ${method}`).toBe(200);
        expect(leaks(r.raw, w.needlesA), `${att.kind} ${method}`).toEqual([]);
      }
  });
  it('lists the prompts of the installed packs, not the personal templates of anybody', async () => {
    const names = await promptNames(strong.B);
    expect(names.length).toBeGreaterThan(0);
    expect(names).not.toContain(w.A.ids.template);
    expect(names).not.toContain(w.B.ids.template);
  });
});

describe('what a filter reveals', () => {
  // A tag in a filter is echoed back by get_statistics (an echo is not a leak), and the answer is numbers: so the proof is that
  // the tag of A gives B exactly what a tag nobody has gives it, and that the same filter does show A its own readings.
  it('a tag of A in a statistics filter gives B what an unknown tag gives', async () => {
    const stats = async (token: string, tag: string) =>
      (await send(token, 'tools/call', { name: 'get_statistics', arguments: { tags: [tag] } })).text
        .split(tag)
        .join('<tag>');
    const nobody = 'canary_tags_name_nobody';
    const own = await stats(strong.A, w.A.v.tag_name);
    expect(own, 'A sees nothing for its own tag: the check proves nothing').not.toBe('');
    expect(own, 'the filter does not reach the data').not.toBe(await stats(strong.A, nobody));
    for (const att of attackers())
      expect(await stats(att.token, w.A.v.tag_name), att.kind).toBe(await stats(att.token, nobody));
  });
});

describe('what B writes', () => {
  it("leaves A's rows and every other table as they were, and records only B's own calls", async () => {
    const before = await digest(w.srv);
    const interpBefore = rows(before, 'interpretations');
    // every attack of every recipe, for both kinds of token
    let calls = 0;
    for (const att of attackers()) {
      for (const spec of TOOLS)
        for (const args of asList(mcpRecipes[spec.name].args(ctxOf(w.B, w.A)))) {
          await send(att.token, 'tools/call', { name: spec.name, arguments: args });
          calls++;
        }
      const prompt = (await promptNames(att.token))[0];
      for (const r of Object.values(mcpResources)) {
        const rq = r.req(ctxOf(w.B, w.A), { prompt: prompt ?? '' });
        await send(att.token, rq.method, rq.params);
        calls++;
      }
    }
    expect(calls).toBeGreaterThan(40);
    const after = await digest(w.srv);
    // 1. nothing outside the tables a call writes by being made
    expect(changedOutside(before, after), 'a table outside the call records changed').toEqual([]);
    // 2. P10: not one interpretation was written, nothing of A's was touched
    expect(rows(after, 'interpretations')).toEqual(interpBefore);
    // 3. the records of calls: nothing of the earlier rows changed or went, and every new row is B's
    const all = diff(before, after);
    expect(
      all.lost.filter((l) => /^(audit_events|export_records):/.test(l)),
      'an earlier audit row or export record changed',
    ).toEqual([]);
    for (const t of ['audit_events', 'export_records']) {
      const old = new Set(rows(before, t));
      const fresh = parsed(after, t).filter((r) => !old.has(JSON.stringify(r)));
      expect(fresh.length, `${t}: B's calls left no record at all`).toBeGreaterThan(0);
      for (const r of fresh)
        expect(r.user_id, `${t}: ${JSON.stringify(r).slice(0, 160)}`).toBe(w.B.userId);
    }
    // 4. A's connected apps and scope counters are byte-identical (B's token use touches B's rows only)
    const mine = (d: Digest, t: string, col: string, id: string) =>
      parsed(d, t).filter((r) => r[col] === id);
    expect(mine(after, 'oauth_clients', 'user_id', w.A.userId)).toEqual(
      mine(before, 'oauth_clients', 'user_id', w.A.userId),
    );
    const aClients = new Set(mine(before, 'oauth_clients', 'user_id', w.A.userId).map((r) => r.id));
    const scope = (d: Digest) =>
      parsed(d, 'client_scope_usage').filter((r) => aClients.has(r.client_id));
    expect(scope(after)).toEqual(scope(before));
  });

  it("writes B's own pending interpretation when B names B's own reading (the write path is alive)", async () => {
    const before = rows(await digest(w.srv), 'interpretations').length;
    const g = await rolledBack(w.srv, true, async () => {
      const got = await send(strong.B, 'tools/call', {
        name: 'add_interpretation',
        arguments: { reading_id: w.B.ids.reading, body_markdown: REPORT_TEXT, author: AUTHOR },
      });
      const now = rows(await digest(w.srv), 'interpretations').length;
      return { got, added: now - before };
    });
    expect(g.got.refused, JSON.stringify(g.got.refused)).toBeNull();
    expect(g.added, 'one pending interpretation of B').toBe(1);
  });
});

describe('the checks can see a leak', () => {
  // The attacker below is A itself, so every attack names an object it owns: a check that cannot tell must pass, these must fail.
  const asOwner = (name: ToolName) =>
    runRecipe(
      `${name} as its owner`,
      mcpRecipes[name],
      (c) => asList(mcpRecipes[name].args(c)).map((a) => callOf(name, a)),
      strong.A,
    );
  const kindsOf = (fs: Failure[]) => [...new Set(fs.map((f) => f.kind))];

  it('names a canary of A in the answer to a search', async () => {
    expect(kindsOf(await asOwner('search_readings'))).toContain('leak');
  });
  it('sees an answer where an unknown id is refused', async () => {
    const kinds = kindsOf(await asOwner('get_reading'));
    expect(kinds).toContain('status');
    expect(kinds).toContain('leak');
  });
  it('sees a row written by a write tool', async () => {
    const kinds = kindsOf(await asOwner('add_interpretation'));
    expect(kinds).toContain('mutated');
    expect(kinds).toContain('status');
  });
});

describe('the table of recipes', () => {
  it('has a recipe for every tool and none for a tool that does not exist', () => {
    const names = TOOLS.map((t) => t.name).sort();
    expect(Object.keys(mcpRecipes).sort()).toEqual(names);
  });
  it('has a known hole only for a recipe that exists, with a reason', () => {
    for (const [k, h] of Object.entries(MCP_HOLES)) {
      const known = k.startsWith('tool:') ? k.slice(5) in mcpRecipes : k in mcpResources;
      expect(known, `MCP_HOLES entry ${k} has no recipe`).toBe(true);
      expect(h.reason.length, k).toBeGreaterThan(30);
      expect(h.kinds.length, k).toBeGreaterThan(0);
    }
  });
  it('pins the harness clock the bearer gate compares with', () => {
    expect(Date.now()).toBeGreaterThanOrEqual(T0);
    expect(Date.now()).toBeLessThan(T0 + 3_600_000);
  });
});
