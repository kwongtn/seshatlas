// MRE engine/ (E2b): "is anything left if only these answers are true?", the callback the contradiction finder (E4) asks. Each answer is
// evaluated alone over the start space of a variant (and cached), so a subset is a plain intersection. The finder may ask a few
// thousand times; the kernels run once per (variant, answer, search range).
import { intersect } from '../interval/index.js';
import { inertReason, type KernelCache } from '../predicates/index.js';
import type {
  AnswerKey,
  AnswersMap,
  CaseSettings,
  CivilVariant,
  DeriveInput,
  Interval,
  IntervalSet,
  SchoolVariant,
} from '../types.js';
import { DeriveError } from './error.js';
import { evaluateOver } from './evaluate.js';
import type { Pacer } from './pace.js';
import { type Combo, combosOf, ctxOf, type Item } from './plan.js';
import { effectiveRange } from './range.js';

type StartSpace = (c: Combo, cover: Interval, answers: AnswersMap) => IntervalSet;

export class Feasibility {
  private readonly starts = new Map<string, IntervalSet>();
  private readonly alone = new Map<string, IntervalSet>();

  constructor(
    private readonly input: DeriveInput,
    /** The answers that pruned, in application order. */
    private readonly items: readonly Item[],
    private readonly combos: readonly Combo[],
    private readonly startSpace: StartSpace,
    /** The margin an item prunes with in a variant (one rule, in the pipeline). */
    private readonly marginOf: (it: Item, c: Combo) => number,
    private readonly pace: Pacer,
    /** The derive's shared kernel pieces (E7): the answers evaluated alone over the same start space share their walks. */
    private readonly cache?: KernelCache,
  ) {}

  /** The variants a `widen` request tries on top of the case's own: the other civil rules, or every school preset of the pack. */
  private widened(kind: 'civil_time_rule' | 'school'): readonly Combo[] {
    const s: CaseSettings = this.input.settings;
    let settings: CaseSettings;
    if (kind === 'civil_time_rule') {
      const have = new Set(s.civil.map((c) => c.kind));
      const extra: CivilVariant[] = [];
      // A zone rule needs the zone data of every place; the mean-time rule needs a place.
      if (
        !have.has('tz_rule') &&
        s.places.every((p) => (this.input.tz.places[p.id]?.length ?? 0) > 0)
      )
        extra.push({ id: 'w_tz', kind: 'tz_rule' });
      if (!have.has('lmt') && s.places.length > 0) extra.push({ id: 'w_lmt', kind: 'lmt' });
      if (extra.length === 0) return [];
      settings = { ...s, civil: [...s.civil, ...extra] };
    } else {
      const have = new Set(s.schools.map((x) => x.id));
      const extra: SchoolVariant[] = this.input.pack.schools
        .filter((p) => !have.has(p.id))
        .map((p) => ({ id: p.id, ...p.conventions }));
      if (extra.length === 0) return [];
      settings = { ...s, schools: [...s.schools, ...extra] };
    }
    try {
      return combosOf(settings, this.input.tz);
    } catch {
      return []; // too many variants to widen over
    }
  }

  private async aloneOver(
    c: Combo,
    it: Item,
    cover: Interval,
    coverKey: string,
    sub: AnswersMap,
  ): Promise<IntervalSet> {
    const key = `${c.key}|${it.key}|${coverKey}`;
    const hit = this.alone.get(key);
    if (hit) return hit;
    const space = this.start(c, cover, coverKey, sub);
    const margin = this.marginOf(it, c);
    const out = await evaluateOver({
      value: it.value,
      spec: it.spec,
      ctx: ctxOf(c, space, new Set(this.input.capabilities), margin, it.entry.precision),
      pace: this.pace,
      ...(this.cache ? { cache: this.cache } : {}),
    });
    this.alone.set(key, out);
    return out;
  }

  private start(c: Combo, cover: Interval, coverKey: string, answers: AnswersMap): IntervalSet {
    const key = `${c.key}|${coverKey}`;
    let s = this.starts.get(key);
    if (!s) {
      s = this.startSpace(c, cover, answers);
      this.starts.set(key, s);
    }
    return s;
  }

  /** Whether any variant keeps time when only `keys` are true (and, with `widen`, over the wider set of variants). */
  async feasible(
    keys: readonly AnswerKey[],
    widen?: 'civil_time_rule' | 'school',
  ): Promise<boolean> {
    const wanted = new Set(keys);
    const kept = this.items.filter((i) => wanted.has(i.key));
    const sub: AnswersMap = Object.fromEntries(kept.map((i) => [i.key, i.entry]));
    let cover: Interval | null;
    try {
      cover = effectiveRange(this.input.settings, sub);
    } catch {
      return false; // a range outside the measured span
    }
    if (!cover) return true; // nothing bounds the search any more: not a contradiction
    const coverKey = `${cover.start}-${cover.end}`;
    const combos = widen ? this.widened(widen) : this.combos;
    try {
      for (const c of combos) {
        let running = this.start(c, cover, coverKey, sub);
        for (const it of kept) {
          if (running.length === 0) break;
          if (inertReason(it.spec, { place: c.place, school: c.school })) continue;
          running = intersect(running, await this.aloneOver(c, it, cover, coverKey, sub));
        }
        if (running.length > 0) return true;
      }
    } catch (e) {
      // A widened variant may lack zone data the case never needed; that is "cannot tell", not a failed derive.
      if (widen && e instanceof DeriveError && e.code === 'INPUT_INVALID') return false;
      throw e;
    }
    return false;
  }
}
