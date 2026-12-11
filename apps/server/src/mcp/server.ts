// One McpServer per HTTP request (the SDK serves both protocol eras statelessly from this factory), built
// for the authenticated principal: tools, resources and prompts close over a Ctx that carries the
// client's redaction profile and visibility. Every handler runs through `run`: scope check, outcome,
// ExportRecord for content, AuditEvent for the call (ADR-0022).
import {
  McpServer,
  ProtocolError,
  ProtocolErrorCode,
  ResourceTemplate,
  type ScopeChallengeHandler,
} from '@modelcontextprotocol/server';
import {
  AppError,
  type BundleToggles,
  type BundleVariant,
  BundleVariant as BundleVariantSchema,
  type McpScope,
} from '@seshatlas/core';
import {
  parseResourceUri,
  RESOURCE_TEMPLATES,
  SERVER_INSTRUCTIONS,
  TOOLS,
  type ToolName,
} from '@seshatlas/mcp';
import { z } from 'zod';
import type { AppContext } from '../context.js';
import { dbErrorOf, isOutcomeUnknown } from '../db/exec.js';
import { recordPermissionRequest, recordScopeUse } from '../oauth/permissions.js';
import type { Principal } from '../oauth/store.js';
import { type Ctx, makeCtx, ToolError, toolFromApp } from './ctx.js';
import { type CallRecord, type Outcome, recordCall, recordDisclosure } from './disclose.js';
import type { Args } from './impl.js';
import {
  getAstroContext,
  getEntity,
  getEntityChart,
  getStatistics,
  listEntitiesTool,
} from './tools-entities.js';
import { getCard, getDeck, getPolicy, getSpread, listDecks, listSpreads } from './tools-packs.js';
import {
  addInterpretation,
  getContextBundle,
  getReading,
  listOpenPredictions,
  searchReadings,
} from './tools-readings.js';

export const SERVER_VERSION = '1.0.0';

type Impl = { [N in ToolName]: (ctx: Ctx, a: Args<N>) => Outcome | Promise<Outcome> };

/** A missing implementation is a compile error. */
const IMPL: Impl = {
  get_policy: () => getPolicy(),
  list_decks: async (c) => await listDecks(c),
  get_deck: getDeck,
  get_card: getCard,
  list_spreads: async (c) => await listSpreads(c),
  get_spread: getSpread,
  search_readings: searchReadings,
  get_reading: getReading,
  get_context_bundle: getContextBundle,
  list_entities: listEntitiesTool,
  get_entity: getEntity,
  get_astro_context: getAstroContext,
  get_entity_chart: getEntityChart,
  get_statistics: getStatistics,
  list_open_predictions: listOpenPredictions,
  add_interpretation: addInterpretation,
};

const missing = (ctx: Ctx, scopes: readonly McpScope[]) =>
  scopes.filter((s) => !ctx.p.scopes.includes(s));

/** What a model or a person reading the refusal learns: what is missing and what happens next. */
const refusalText = (lacking: readonly McpScope[]) =>
  `This connection does not have the permission ${lacking.join(', ')} yet. Seshatlas has asked its owner. Try again after they allow it in Seshatlas (Settings, Connected apps), or authorize again asking for a larger scope.`;

/** RFC 6750 error-description grammar: printable ASCII without a quote or a backslash. */
const CHALLENGE_TEXT =
  'Seshatlas has asked its owner to allow this. Try again after they agree, or authorize again with a larger scope.';

/** Scope, outcome, records. Failures become a tool error the model can read; nothing else leaks. */
async function run(
  ctx: Ctx,
  name: string,
  scopes: readonly McpScope[],
  fn: () => Outcome | Promise<Outcome>,
): Promise<{ text: string; isError: boolean }> {
  const fail = async (code: CallRecord['result'], message: string) => {
    await recordCall(ctx, { tool: name, result: code });
    return { text: JSON.stringify({ error: code, message }), isError: true };
  };
  const lacking = missing(ctx, scopes);
  if (lacking.length) {
    // Unreachable over HTTP (the scope challenge answers first); kept as the second lock on the door.
    await recordPermissionRequest(ctx.app, ctx.p.clientId, name, lacking);
    return await fail('FORBIDDEN', refusalText(lacking));
  }
  try {
    const o = await fn();
    const exportId = o.disclosed ? await recordDisclosure(ctx, o.disclosed, o.text) : undefined;
    await recordScopeUse(ctx.app, ctx.p.clientId, scopes);
    await recordCall(ctx, {
      tool: name,
      result: 'ok',
      target: o.target,
      exportRecordId: exportId ?? null,
      ...(o.details ? { extra: o.details } : {}),
    });
    return { text: o.text, isError: false };
  } catch (e) {
    if (isOutcomeUnknown(e)) return await unknownOutcome(ctx, name, e);
    let te: ToolError;
    try {
      te = toolFromApp(e);
    } catch {
      ctx.app.log.error({ err: e, tool: name }, 'mcp tool failed');
      return await fail('INTERNAL', 'Something went wrong on the server.');
    }
    return await fail(te.code, te.message);
  }
}

/**
 * A write whose connection was lost after it was sent (ADR-0155): it may or may not have been saved. The tool error says so in the
 * words of the HTTP side, never the "something went wrong" an agent answers with a second call. The call is recorded if the
 * database answers; that record is a write of its own, and its failure is logged without replacing this answer.
 */
async function unknownOutcome(
  ctx: Ctx,
  name: string,
  e: unknown,
): Promise<{ text: string; isError: boolean }> {
  ctx.app.log.warn({ err: dbErrorOf(e), tool: name }, 'mcp tool: the outcome is unknown');
  await recordCall(ctx, { tool: name, result: 'INTERNAL', extra: { outcome: 'unknown' } }).catch(
    (err: unknown) =>
      ctx.app.log.warn({ err: dbErrorOf(err), tool: name }, 'mcp call not recorded'),
  );
  const { code, message } = new AppError('OUTCOME_UNKNOWN');
  return { text: JSON.stringify({ error: code, message }), isError: true };
}

const textResult = (r: { text: string; isError: boolean }) => ({
  content: [{ type: 'text' as const, text: r.text }],
  ...(r.isError ? { isError: true } : {}),
});

/**
 * `403 insufficient_scope` before the tool runs (MCP authorization spec 2026-07-28, "Scope Challenge Handling"):
 * `WWW-Authenticate: Bearer error="insufficient_scope", scope="<all scopes the operation needs>",
 * resource_metadata="...", error_description="..."`, so a client can re-run authorization asking for the union of
 * what it has and what is named. The SDK gate runs ahead of `run()`, so the refusal is audited here, like any other
 * call, and leaves a permission request for the owner (ADR-0030).
 */
function challenge(
  ctx: Ctx,
  label: string,
  scopes: readonly McpScope[],
): ScopeChallengeHandler | undefined {
  if (!scopes.length) return undefined;
  const required = scopes as unknown as readonly [string, ...string[]];
  return async ({ authInfo }) => {
    const lacking = scopes.filter((s) => !authInfo?.scopes.includes(s));
    if (!lacking.length) return undefined;
    await recordCall(ctx, { tool: label, result: 'FORBIDDEN', extra: { missing: lacking } });
    await recordPermissionRequest(ctx.app, ctx.p.clientId, label, lacking);
    return { scopes: required, errorDescription: CHALLENGE_TEXT };
  };
}

/** `exactOptionalPropertyTypes`: the SDK option exists only when there is a handler. */
const scopeChallenge = (h: ScopeChallengeHandler | undefined) => (h ? { scopeChallenge: h } : {});

/** A failed resource read or prompt get: JSON-RPC invalid params with the plain sentence, no content. */
function protocolFailure(r: { text: string }): ProtocolError {
  const message = (JSON.parse(r.text) as { message?: string }).message ?? 'The request failed.';
  return new ProtocolError(ProtocolErrorCode.InvalidParams, message);
}

const BOOL = z.enum(['true', 'false']);
const PROMPT_ARGS = z.object({
  reading_id: z.string().describe('The reading to interpret'),
  variant: z.string().optional().describe('full, minimal or continue'),
  question: z.string().optional().describe('variant continue: the follow-up question'),
  history: z.string().optional().describe('Related readings to include, 0 to 20'),
  deck_meanings: z.string().optional(),
  spread_meanings: z.string().optional(),
  orientation_hints: z.string().optional(),
  querent: z.string().optional(),
  entities: z.string().optional(),
  astro: z.string().optional(),
  charts: z.string().optional(),
});

function promptToggles(a: z.output<typeof PROMPT_ARGS>): BundleToggles {
  const t: BundleToggles = {};
  for (const k of [
    'deck_meanings',
    'spread_meanings',
    'orientation_hints',
    'querent',
    'entities',
    'astro',
    'charts',
  ] as const) {
    const v = BOOL.safeParse(a[k]);
    if (v.success) t[k] = v.data === 'true';
  }
  const h = Number(a.history);
  if (a.history !== undefined && Number.isInteger(h) && h >= 0 && h <= 20) t.history = h;
  return t;
}

export async function buildMcpServer(app: AppContext, p: Principal): Promise<McpServer> {
  const ctx = await makeCtx(app, p);
  const server = new McpServer(
    { name: 'seshatlas', title: 'Seshatlas', version: SERVER_VERSION },
    {
      instructions: SERVER_INSTRUCTIONS,
      // Nothing here changes while a client is connected, so there is nothing to subscribe to.
      capabilities: {
        tools: { listChanged: false },
        resources: { listChanged: false, subscribe: false },
        prompts: { listChanged: false },
      },
    },
  );

  for (const spec of TOOLS) {
    const sc = challenge(ctx, spec.name, spec.scopes);
    const impl = IMPL[spec.name] as (c: Ctx, a: never) => Outcome | Promise<Outcome>;
    server.registerTool(
      spec.name,
      {
        title: spec.title,
        description: spec.description,
        inputSchema: spec.input,
        annotations: {
          readOnlyHint: !spec.writes,
          destructiveHint: false,
          idempotentHint: !spec.writes,
          openWorldHint: false,
        },
        ...scopeChallenge(sc),
      },
      async (args: unknown) =>
        textResult(await run(ctx, spec.name, spec.scopes, () => impl(ctx, args as never))),
    );
  }

  for (const t of RESOURCE_TEMPLATES) {
    const scopes = [t.scope] as McpScope[];
    server.registerResource(
      t.name,
      new ResourceTemplate(t.uriTemplate, { list: undefined }),
      {
        title: t.title,
        description: t.description,
        mimeType: t.mimeType,
        ...scopeChallenge(challenge(ctx, `resource:${t.name}`, scopes)),
      },
      async (uri) => {
        const target = parseResourceUri(uri.href);
        const r = await run(ctx, `resource:${t.name}`, scopes, async () => {
          if (!target || target.kind !== t.kind)
            throw new ToolError('INVALID_ARGUMENT', 'Not a Seshatlas resource URI.');
          switch (target.kind) {
            case 'decks':
              return await getDeck(ctx, { deck_id: target.id });
            case 'spreads':
              return await getSpread(ctx, { spread_id: target.id });
            case 'readings':
              return getContextBundle(ctx, {
                reading_id: target.id,
                variant: 'full',
                format: 'markdown',
              });
            case 'entities':
              return await getEntity(ctx, { entity_id: target.id });
          }
        });
        if (r.isError) throw protocolFailure(r);
        return { contents: [{ uri: uri.href, mimeType: t.mimeType, text: r.text }] };
      },
    );
  }

  // Every template of the installed prompt packs is a prompt (SPEC §11.5).
  if (p.scopes.includes('readings:read')) {
    const seen = new Set<string>();
    for (const pack of app.packs.ofKind('prompts').filter((x) => x.enabled))
      for (const tpl of pack.loaded.manifest.templates ?? []) {
        if (seen.has(tpl.id)) continue;
        seen.add(tpl.id);
        server.registerPrompt(
          tpl.id,
          {
            title: typeof tpl.name === 'string' ? tpl.name : tpl.id,
            description: 'Assembles the context bundle of a reading with this prompt template.',
            argsSchema: PROMPT_ARGS,
            ...scopeChallenge(challenge(ctx, `prompt:${tpl.id}`, ['readings:read'])),
          },
          async (a) => {
            const variant = BundleVariantSchema.safeParse(a.variant ?? 'full');
            const r = await run(ctx, `prompt:${tpl.id}`, ['readings:read'], () =>
              getContextBundle(ctx, {
                reading_id: a.reading_id,
                variant: (variant.success ? variant.data : 'full') as BundleVariant,
                template_id: tpl.id,
                toggles: promptToggles(a),
                format: 'markdown',
                ...(a.question ? { question: a.question } : {}),
              } as Args<'get_context_bundle'>),
            );
            if (r.isError) throw protocolFailure(r);
            return {
              messages: [
                { role: 'user' as const, content: { type: 'text' as const, text: r.text } },
              ],
            };
          },
        );
      }
  }
  return server;
}
