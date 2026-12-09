// Context snapshots (SPEC §5.13, §12, docs/handoffs/stats-core.md §1): derived provider output for a
// reading (at save time, in the reading's tz) or an entity's birth data. P3: never edited by hand;
// a snapshot is current while its provider version and input hash match, else it is recomputed.
import {
  AppError,
  ChartError,
  type ContextSnapshot,
  type ContextSnapshotDraft,
  computeSnapshot,
  getProvider,
  inputHash,
  newId,
  type ProviderInput,
  type ProviderOptions,
} from '@seshatlas/core';
import { and, eq, inArray } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { contextSnapshots, entities, readings } from '../db/schema.js';
import { settingsDoc } from '../settings/store.js';
import { serverNow } from '../time.js';
import { chartOptionsFor, skyOptions } from './chart-options.js';

export interface Owner {
  type: 'reading' | 'entity';
  id: string;
}

type Row = typeof contextSnapshots.$inferSelect;

export const snapshotView = (r: Row): ContextSnapshot => ({
  id: r.id,
  provider_id: r.provider_id,
  provider_version: r.provider_version,
  input_hash: r.input_hash,
  as_of: r.as_of,
  location: r.location,
  payload: r.payload,
  rendered_text: r.rendered_text,
  created_at: r.created_at,
});

export async function providerOptions(
  app: AppContext,
  userId: string | null,
): Promise<ProviderOptions> {
  const s = await settingsDoc(app, userId);
  return {
    late_zi_next_day: s.late_zi_next_day,
    // The western sky of a reading (when the operator lists the provider) follows the person's western options and
    // pack. lunar and moon read none of these keys.
    ...(app.config.providers.includes('western-astrology')
      ? skyOptions(chartOptionsFor(app, 'western-astrology', s))
      : {}),
  };
}

/** Stored snapshots of the enabled providers, in `SESHATLAS_PROVIDERS` order. */
export async function storedSnapshots(
  app: AppContext,
  db: Exec,
  owner: Owner,
  ids: readonly string[] = app.config.providers,
): Promise<ContextSnapshot[]> {
  if (!ids.length) return [];
  const rows = await db.rows(
    db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, owner.type),
          eq(contextSnapshots.owner_id, owner.id),
          inArray(contextSnapshots.provider_id, [...ids]),
        ),
      ),
  );
  return ids.flatMap((id) => rows.filter((r) => r.provider_id === id).map(snapshotView));
}

/**
 * `computeSnapshot`, with a date the calendar libraries cannot read (the days dropped in October 1582, the ends of
 * the supported years) answered as the caller's input to fix: a 422 with a fixed sentence, never a 500.
 */
export async function computeOrRefuse(
  provider: Parameters<typeof computeSnapshot>[0],
  input: ProviderInput,
  opts: ProviderOptions,
  env: { now: string },
): Promise<ContextSnapshotDraft> {
  try {
    return await computeSnapshot(provider, input, opts, env);
  } catch (e) {
    if (!(e instanceof RangeError || (e instanceof ChartError && e.code === 'DATE_OUT_OF_RANGE')))
      throw e;
    throw new AppError('VALIDATION_FAILED', {
      errors: [
        {
          code: 'CONTEXT_DATE_UNSUPPORTED',
          detail:
            'The calendars cannot read that date (the days from 5 to 14 October 1582 do not exist, and the calendars and the sky cover limited years).',
          pointer: '/body/occurred_at',
        },
      ],
    });
  }
}

/**
 * Snapshots for `input`: each stored one is kept while current, the others are computed. `changed`
 * says whether anything must be written. `input: null` (no datetime) gives none.
 */
export async function freshSnapshots(
  app: AppContext,
  input: ProviderInput | null,
  opts: ProviderOptions,
  stored: readonly ContextSnapshot[],
  force = false,
  /** The providers to compute (default: `SESHATLAS_PROVIDERS`; an entity's charts pass the others, ADR-0047). */
  ids: readonly string[] = app.config.providers,
  /** The stamp of a snapshot computed now: the owner's zone (`userNow` or `reqNow`), else the instance's. */
  now?: string,
): Promise<{ snapshots: ContextSnapshot[]; changed: boolean }> {
  const stamp = now ?? (await serverNow(app));
  if (!input) return { snapshots: [], changed: stored.length > 0 };
  let changed = false;
  const snapshots: ContextSnapshot[] = [];
  for (const id of ids) {
    const p = getProvider(id);
    if (!p) continue; // parseProviderList refused unknown ids at boot
    const keep = force
      ? undefined
      : stored.find(
          (s) =>
            s.provider_id === id &&
            s.provider_version === p.version &&
            s.input_hash === inputHash(p, input, opts),
        );
    if (keep) snapshots.push(keep);
    else {
      snapshots.push({ id: newId(), ...(await computeOrRefuse(p, input, opts, { now: stamp })) });
      changed = true;
    }
  }
  return { snapshots, changed };
}

/** Replaces the owner's snapshots (all providers, so a disabled provider's old rows go too). */
export async function writeSnapshots(
  db: Exec,
  owner: Owner,
  snapshots: readonly ContextSnapshot[],
) {
  await deleteSnapshots(db, owner);
  if (snapshots.length)
    await db.exec(
      db
        .insert(contextSnapshots)
        .values(snapshots.map((s) => ({ ...s, owner_type: owner.type, owner_id: owner.id }))),
    );
}

export async function deleteSnapshots(db: Exec, owner: Owner): Promise<number> {
  return (
    await db.exec(
      db
        .delete(contextSnapshots)
        .where(
          and(eq(contextSnapshots.owner_type, owner.type), eq(contextSnapshots.owner_id, owner.id)),
        ),
    )
  ).changes;
}

/** Current snapshots of an owner, recomputing (and storing) stale or missing ones. */
export async function ensureSnapshots(
  app: AppContext,
  owner: Owner,
  input: ProviderInput | null,
  opts: ProviderOptions,
  force = false,
  now?: string,
): Promise<ContextSnapshot[]> {
  const stored = await storedSnapshots(app, app.db, owner);
  const fresh = await freshSnapshots(app, input, opts, stored, force, undefined, now);
  // One transaction: the DELETE and the INSERT of two requests that computed together must not interleave, and an owner
  // purged since it was read (no foreign key: `owner_id` is polymorphic) must not get its snapshots written back.
  if (fresh.changed)
    await app.db.tx(async (tx) => {
      // scope: by id: purge-race check of the owner the caller just computed snapshots for
      const alive = await (owner.type === 'reading'
        ? tx.row(tx.select({ id: readings.id }).from(readings).where(eq(readings.id, owner.id)))
        : tx.row(tx.select({ id: entities.id }).from(entities).where(eq(entities.id, owner.id))));
      if (alive) await writeSnapshots(tx, owner, fresh.snapshots);
    });
  return fresh.snapshots;
}
