// What a person's purge does to their MRE cases (docs/handoffs/mre-contracts.md section 6.4, brief D4). A case is the owner's working note, not
// the person's data, so it stays: it is detached (`entity_id` null) and, when the purge rewrites the owner's own words, its title, notes and
// free-text answers (event notes, text answers, their five-deep history and every saved version) go through the same `textScrubber`. A saved
// version also loses `previous_birth`: that is the purged person's birth data and nothing can adopt back into a deleted entry. Counts only
// leave this file; no title, note or answer is logged or audited.
import {
  type AnswerEntry,
  type AnswerSnapshot,
  type AnswersMap,
  type AnswerValue,
  type CaseRevisionSnapshot,
  RECTIFY_LIMITS,
} from '@seshatlas/core';
import { and, eq, inArray } from 'drizzle-orm';
import type { Exec } from '../db/exec.js';
import { rectificationCaseRevisions, rectificationCases } from '../db/schema.js';
import type { TextScrubber } from '../entities/scrub.js';

const NOTE_MAX = 200; // `AnswerValue` event.note

export interface CasePurgePlan {
  /** Cases that lose the link, live and trashed (the preview's `cases_detached`). */
  detached: number;
  cases: { id: string; set: Partial<typeof rectificationCases.$inferInsert> }[];
  revisions: { id: string; snapshot: CaseRevisionSnapshot }[];
}

type Fix = Pick<TextScrubber, 'idle' | 'text'>;

/** The rewritten text, cut to the schema's cap if the replacement made it longer. */
const fit = (fix: Fix, s: string, max: number): string => {
  const t = fix.text(s);
  return t === s || [...t].length <= max ? t : [...t].slice(0, max).join('');
};

function scrubValue(fix: Fix, v: AnswerValue): AnswerValue {
  if (v.kind === 'event' && v.note !== undefined) return { ...v, note: fit(fix, v.note, NOTE_MAX) };
  if (v.kind === 'text')
    return { ...v, text: fit(fix, v.text, RECTIFY_LIMITS.max_text_answer_chars) };
  return v;
}

function scrubAnswers(fix: Fix, answers: AnswersMap): AnswersMap {
  const snap = (a: AnswerSnapshot): AnswerSnapshot =>
    a.value ? { ...a, value: scrubValue(fix, a.value) } : a;
  const entry = (e: AnswerEntry): AnswerEntry => ({ ...snap(e), history: e.history.map(snap) });
  return Object.fromEntries(Object.entries(answers).map(([k, e]) => [k, entry(e)]));
}

export async function planCasePurge(
  db: Exec,
  userId: string,
  entityId: string,
  fix: Fix,
): Promise<CasePurgePlan> {
  const rows = await db.rows(
    db
      .select()
      .from(rectificationCases)
      .where(
        and(eq(rectificationCases.user_id, userId), eq(rectificationCases.entity_id, entityId)),
      ),
  );
  const out: CasePurgePlan = { detached: rows.length, cases: [], revisions: [] };
  for (const r of rows) {
    const set: CasePurgePlan['cases'][number]['set'] = { entity_id: null };
    if (!fix.idle) {
      const title = fit(fix, r.title, RECTIFY_LIMITS.max_title_chars);
      if (title !== r.title) set.title = title;
      const notes = fit(fix, r.notes, RECTIFY_LIMITS.max_notes_chars);
      if (notes !== r.notes) set.notes = notes;
      const answers = scrubAnswers(fix, r.answers);
      if (JSON.stringify(answers) !== JSON.stringify(r.answers)) {
        set.answers = answers;
        // The cached summary and its hash described the old answers (contracts 6.1).
        set.summary = null;
        set.input_hash = null;
      }
    }
    out.cases.push({ id: r.id, set });
  }
  if (!rows.length) return out;
  for (const v of await db.rows(
    db
      .select()
      .from(rectificationCaseRevisions)
      .where(
        inArray(
          rectificationCaseRevisions.case_id,
          rows.map((r) => r.id),
        ),
      ),
  )) {
    const { previous_birth: _gone, ...rest } = v.snapshot;
    const snapshot: CaseRevisionSnapshot = fix.idle
      ? rest
      : { ...rest, answers: scrubAnswers(fix, rest.answers) };
    if (JSON.stringify(snapshot) !== JSON.stringify(v.snapshot))
      out.revisions.push({ id: v.id, snapshot });
  }
  return out;
}

/** Inside the purge transaction, before the entity row is deleted. */
export async function applyCasePurge(tx: Exec, plan: CasePurgePlan): Promise<void> {
  // scope: by id; the plan selected these cases with user_id and entity_id
  for (const c of plan.cases)
    await tx.exec(tx.update(rectificationCases).set(c.set).where(eq(rectificationCases.id, c.id)));
  for (const v of plan.revisions)
    await tx.exec(
      tx
        .update(rectificationCaseRevisions)
        .set({ snapshot: v.snapshot })
        .where(eq(rectificationCaseRevisions.id, v.id)),
    );
}
