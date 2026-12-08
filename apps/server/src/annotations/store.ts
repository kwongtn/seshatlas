// The personal annotation layer on the server (ADR-0043): rows, views and the label of a target. The layer only adds to the packs; nothing here writes a pack (P9) or any interpretation (P2).
import {
  type AnnotationData,
  type AnnotationKind,
  type AnnotationView,
  newId,
  resolveI18n,
} from '@seshatlas/core';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import { userAnnotations } from '../db/schema.js';
import {
  cardView,
  deckSummary,
  methodSummary,
  positionViews,
  spreadSummary,
} from '../packs/views.js';
import { mergedDataOf } from '../readings/method-context.js';
import { userNow } from '../time.js';
import { rowsOf } from './names.js';

export type AnnotationRow = typeof userAnnotations.$inferSelect;

/** The pack's own name for the target, or null when the pack or the item is not installed. */
export function labelFor(
  app: AppContext,
  kind: AnnotationKind,
  packId: string,
  ref: string,
  chain: readonly string[],
): string | null {
  if (kind === 'card' || kind === 'deck') {
    const deck = app.packs.resolve('deck', packId);
    if (!deck) return null;
    if (kind === 'deck') return deckSummary(deck, app.packs, chain).name;
    const card = deck.loaded.manifest.cards.find((c) => c.key === ref);
    return card ? cardView(deck, card, chain).name : null;
  }
  if (kind === 'spread' || kind === 'position') {
    const spread = app.packs.resolve('spread', packId);
    if (!spread) return null;
    if (kind === 'spread') return spreadSummary(spread, app.packs, chain).name;
    return positionViews(spread.loaded, chain).find((p) => p.key === ref)?.label ?? null;
  }
  const method = app.packs.resolve('method', packId);
  if (!method) return null;
  if (kind === 'method') return methodSummary(method, chain).name;
  const data = mergedDataOf(method);
  const row =
    kind === 'hexagram'
      ? rowsOf(data, 'hexagrams').find((h) => String(h.number) === ref)
      : rowsOf(data, 'trigrams').find((t) => t.key === ref);
  return row ? (resolveI18n(row.name as never, chain, 'en') ?? ref) : null;
}

export function annotationView(
  app: AppContext,
  r: AnnotationRow,
  chain: readonly string[],
): AnnotationView {
  const kind = r.kind as AnnotationKind;
  return {
    id: r.id,
    kind,
    pack_id: r.pack_id,
    ref: r.ref,
    locale: r.locale,
    name: r.name,
    note: r.note,
    review: r.review as AnnotationView['review'],
    review_note: r.review_note,
    label: labelFor(app, kind, r.pack_id, r.ref, chain),
    created_at: r.created_at,
    updated_at: r.updated_at,
    deleted_at: r.deleted_at,
  };
}

const sameTarget = (
  userId: string,
  d: Pick<AnnotationData, 'kind' | 'pack_id' | 'ref' | 'locale'>,
) =>
  and(
    eq(userAnnotations.user_id, userId),
    eq(userAnnotations.kind, d.kind),
    eq(userAnnotations.pack_id, d.pack_id),
    eq(userAnnotations.ref, d.ref),
    d.locale === null ? isNull(userAnnotations.locale) : eq(userAnnotations.locale, d.locale),
  );

/** Create or replace the annotation of one target; a deleted one is revived (its row keeps the unique key). */
export async function saveAnnotation(app: AppContext, userId: string, d: AnnotationData) {
  const now = await userNow(app, userId);
  const content = { name: d.name, note: d.note, review: d.review, review_note: d.review_note };
  return await app.db.tx(async (tx) => {
    const old = await tx.row(tx.select().from(userAnnotations).where(sameTarget(userId, d)));
    if (old) {
      // scope: by id of the row selected with sameTarget(userId, d) above
      await tx.exec(
        tx
          .update(userAnnotations)
          .set({ ...content, updated_at: now, deleted_at: null })
          .where(eq(userAnnotations.id, old.id)),
      );
    } else {
      await tx.exec(
        tx.insert(userAnnotations).values({
          id: newId(),
          user_id: userId,
          kind: d.kind,
          pack_id: d.pack_id,
          ref: d.ref,
          locale: d.locale,
          ...content,
          created_at: now,
          updated_at: now,
        }),
      );
    }
    const row = await tx.row(tx.select().from(userAnnotations).where(sameTarget(userId, d)));
    if (!row) throw new Error('annotation vanished');
    return { row, nameChanged: (old?.deleted_at ? null : (old?.name ?? null)) !== d.name };
  });
}

// shortcut: one page of at most 1000 rows, no cursor; add one if a person ever annotates more than that.
export async function listAnnotations(
  app: AppContext,
  userId: string,
  q: Partial<Record<'pack_id' | 'kind' | 'ref' | 'locale' | 'review', string | undefined>>,
  limit = 1000,
): Promise<AnnotationRow[]> {
  return await app.db.rows(
    app.db
      .select()
      .from(userAnnotations)
      .where(
        and(
          eq(userAnnotations.user_id, userId),
          isNull(userAnnotations.deleted_at),
          q.pack_id ? eq(userAnnotations.pack_id, q.pack_id) : undefined,
          q.kind ? eq(userAnnotations.kind, q.kind) : undefined,
          q.ref ? eq(userAnnotations.ref, q.ref) : undefined,
          q.locale ? eq(userAnnotations.locale, q.locale) : undefined,
          q.review ? eq(userAnnotations.review, q.review) : undefined,
        ),
      )
      .orderBy(desc(userAnnotations.updated_at), userAnnotations.id)
      .limit(limit),
  );
}
