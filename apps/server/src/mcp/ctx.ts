// What a tool call knows (ADR-0022): who is calling, which entities that client may not see, and the
// redactor for the profile that applies. Every read tool goes through this: redaction and visibility are
// decided here, server side, whatever the client claims.
import {
  AppError,
  createRedactor,
  type Reading,
  type RedactableEntity,
  type RedactionProfile,
  type Redactor,
  resolveProfile,
  strictestProfile,
} from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { entities } from '../db/schema.js';
import { exportAllowed, redactableEntities } from '../entities/store.js';
import type { Req } from '../http/request.js';
import type { Principal } from '../oauth/store.js';
import { entityRefs } from '../readings/store.js';
import { settingsDoc } from '../settings/store.js';

/** A failure a tool reports to the model: a stable code and one plain sentence, never content. */
export class ToolError extends Error {
  constructor(
    readonly code:
      | 'NOT_FOUND'
      | 'CONSENT_REQUIRED'
      | 'INVALID_ARGUMENT'
      | 'UNAVAILABLE'
      | 'FORBIDDEN',
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new ToolError('NOT_FOUND', `${what} not found.`);

export interface Ctx {
  app: AppContext;
  p: Principal;
  userId: string;
  /** Entities this client may not see (clients, unless the owner allowed them). */
  hidden: string[];
  chain: string[];
  /** Redacts free text for `profile` against every entity the user has (trashed ones too). */
  redactor(profile: RedactionProfile): Promise<Redactor>;
  /** A request the pack catalog handlers accept (they only need the app and the user). */
  req: Req;
}

/** The pack and context handlers are written for a cookie request; they read nothing but app and user. */
export function syntheticReq(app: AppContext, userId: string): Req {
  return {
    app,
    c: undefined as never,
    url: new URL('http://mcp.invalid/'),
    session: { tokenHash: 'mcp', userId, role: 'member' }, // never an admin: no admin route is reachable by token
    ip: 'mcp',
    secure: true,
    origin: 'http://mcp.invalid',
  };
}

export async function makeCtx(app: AppContext, p: Principal): Promise<Ctx> {
  const userId = p.userId;
  const settings = await settingsDoc(app, userId);
  const hidden = p.canSeeClients
    ? []
    : (
        await app.db.rows(
          app.db
            .select({ id: entities.id })
            .from(entities)
            .where(and(eq(entities.user_id, userId), eq(entities.is_client, true))),
        )
      ).map((e) => e.id);
  let all: RedactableEntity[] | undefined;
  const everyone = async () => {
    if (!all) {
      const ids = (
        await app.db.rows(
          app.db.select({ id: entities.id }).from(entities).where(eq(entities.user_id, userId)),
        )
      ).map((e) => e.id);
      all = [...(await redactableEntities(app.db, ids, false)).values()];
    }
    return all;
  };
  return {
    app,
    p,
    userId,
    hidden,
    chain: settings.locale_chain,
    redactor: async (profile) =>
      createRedactor(profile, await everyone(), {
        keep_birth_data: settings.redaction_options.keep_birth_data,
        keep_locations: settings.redaction_options.keep_locations,
        coarsen_dates: settings.redaction_options.coarsen_dates,
      }),
    req: syntheticReq(app, userId),
  };
}

/** The reading names an entity this client may not see: to the client it does not exist. */
export function readingHidden(
  ctx: Ctx,
  r: Pick<Reading, 'querent' | 'reader' | 'mentions'>,
): boolean {
  return entityRefs(r).some((id) => ctx.hidden.includes(id));
}

/**
 * The profile for content about `entityIds`: the client's setting raised by each entity's consent, or
 * a refusal when an entity may not leave at all (SPEC §9 consent gate).
 */
export async function profileFor(
  ctx: Ctx,
  entityIds: readonly string[],
): Promise<{ ok: true; profile: RedactionProfile } | { ok: false }> {
  const found = [
    ...(await redactableEntities(ctx.app.db, [...new Set(entityIds)], false)).values(),
  ];
  const r = resolveProfile('none', ctx.p.redaction, found);
  return r.ok ? { ok: true, profile: r.profile } : { ok: false };
}

/** A reading a client may read: visible, past the consent gate. Throws the tool error otherwise. */
export async function gateReading(ctx: Ctx, r: Reading): Promise<RedactionProfile> {
  if (readingHidden(ctx, r)) throw notFound('Reading');
  const g = await profileFor(ctx, entityRefs(r));
  if (!g.ok)
    throw new ToolError(
      'CONSENT_REQUIRED',
      'This reading names a person who has not consented to LLM export, so it cannot be shared.',
    );
  return g.profile;
}

export { strictestProfile };

export function toolFromApp(e: unknown): ToolError {
  if (e instanceof ToolError) return e;
  if (e instanceof AppError) {
    if (e.code === 'CONSENT_REQUIRED')
      return new ToolError(
        'CONSENT_REQUIRED',
        'An entity in this reading has not consented to LLM export, so it cannot be shared.',
      );
    if (e.code === 'NOT_FOUND') return new ToolError('NOT_FOUND', 'Not found.');
    // A cursor that does not parse is the caller's mistake, not a server fault.
    if (e.code === 'BAD_REQUEST')
      return new ToolError('INVALID_ARGUMENT', e.detail ?? 'The request is not valid.');
    if (e.code === 'REFERENCE_INVALID' || e.code === 'VALIDATION_FAILED')
      return new ToolError(
        'INVALID_ARGUMENT',
        e.detail ?? 'A reference in the request is not valid.',
      );
  }
  throw e;
}

/**
 * Runs `body` in one database transaction: statements only inside, no I/O (contract 4.1). The tool files may not open a transaction
 * themselves (P10 counts their writes by text, mcp/architecture.test.ts), so the one tool that must read and write without another
 * call in between (add_interpretation: the cap, then its single write) goes through here.
 */
export async function atomically<T>(ctx: Ctx, body: (tx: Exec) => Promise<T>): Promise<T> {
  return await ctx.app.db.tx(body);
}

/** Entities whose data may not leave at all (clients without consent), trashed ones included. */
export async function blockedByConsent(ctx: Ctx): Promise<string[]> {
  return (
    await ctx.app.db.rows(
      ctx.app.db
        .select({ id: entities.id, is_client: entities.is_client, consent: entities.consent })
        .from(entities)
        .where(eq(entities.user_id, ctx.userId)),
    )
  )
    .filter((e) => !exportAllowed(e))
    .map((e) => e.id);
}
