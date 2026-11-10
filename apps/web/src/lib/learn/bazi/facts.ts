// The facts of the 八字 stack as data (plan 5.2, 7): what the table twin lists and what the picture writes, from the same flow answer. The
// natal pillars (the hour pillar only with a birth time), the 大运 with the 起运 and the current cycle, and the flowing pillars of the
// layer chosen, each with its 十神 (of the stem and of the hidden stems), 五行 and, when the person's options show them, 纳音 and 十二长生,
// and its span to the second. Pure: no Svelte, no clock. Names, 干支 and numbers only (P2).
import type { BaziFlow, BaziFlowItem, BaziPillar, Element } from '@seshatlas/core';
import { COLUMNS_OF, type FlowColumn, type LayerId } from './layers.js';
import { pillarOf } from './picture.js';

export interface FactWords {
  zh: (s: string) => string;
  god: (s: string) => string;
  elem: (e: Element) => string;
}

export interface PillarFact {
  /** `year`, `month`, `day`, `hour` for a natal pillar; the column id for a flowing one. */
  id: string;
  ganzhi: string;
  god: string;
  hidden: { stem: string; god: string }[];
  elements: string;
  nayin: string;
  stage: string;
  /** Flowing pillars: the span `[from, to)` as the server wrote it. */
  from?: string;
  to?: string;
}

export interface CycleFact {
  index: number;
  ganzhi: string;
  god: string;
  ages: string;
  years: string;
  current: boolean;
}

export interface StackFacts {
  natal: PillarFact[];
  /** The natal hour pillar is not shown: no birth time. */
  hourMissing: boolean;
  /** Which natal pillars depend on the missing time (only without a birth time). */
  vary: string[];
  forward: boolean;
  startAge: number;
  start: BaziFlow['da_yun']['start'];
  startDate: string;
  approximate: boolean;
  cycles: CycleFact[];
  /** The span of the cycle holding the instant, or null before the first and after the last. */
  cycleSpan: { from: string | null; to: string | null } | null;
  /** The instant is before the first cycle or after the last. */
  phase: 'before_first' | 'after_last' | null;
  flow: PillarFact[];
}

export const NATAL = ['year', 'month', 'day', 'hour'] as const;

function fact(
  id: string,
  p: BaziPillar,
  w: FactWords,
  span?: { from: string; to: string },
): PillarFact {
  return {
    id,
    ganzhi: w.zh(p.ganzhi),
    god: w.god(p.ten_god_stem),
    hidden: p.hidden_stems.map((s, i) => ({
      stem: w.zh(s),
      god: w.god(p.ten_gods_hidden[i] ?? ''),
    })),
    elements: `${w.elem(p.stem_element)} / ${w.elem(p.branch_element)}`,
    nayin: p.nayin ? w.zh(p.nayin) : '',
    stage: p.twelve_stage ? w.zh(p.twelve_stage) : '',
    ...(span ? { from: span.from, to: span.to } : {}),
  };
}

export function stackFacts(
  head: BaziFlow,
  item: BaziFlowItem,
  layer: LayerId,
  w: FactWords,
): StackFacts {
  const hour = head.pillars.hour;
  const natal = NATAL.filter((k) => k !== 'hour' || hour).map((k) =>
    fact(k, head.pillars[k] as BaziPillar, w),
  );
  const flow = (COLUMNS_OF[layer] as readonly FlowColumn[]).flatMap((c) => {
    const p = pillarOf(item, c) as (BaziPillar & { from: string; to: string }) | null;
    return p ? [fact(c, p, w, { from: p.from, to: p.to })] : [];
  });
  const d = item.da_yun;
  return {
    natal,
    hourMissing: hour === null,
    vary: head.birth.pillars_vary_within_date ?? [],
    forward: head.da_yun.forward,
    startAge: head.da_yun.start_age,
    start: head.da_yun.start,
    startDate: head.da_yun.start_date,
    approximate: head.da_yun.approximate,
    cycles: head.da_yun.cycles.map((c, index) => ({
      index,
      ganzhi: w.zh(c.ganzhi),
      god: w.god(c.ten_god_stem),
      ages: `${c.start_age}–${c.end_age}`,
      years: `${c.start_year}–${c.end_year}`,
      current: d.index === index,
    })),
    cycleSpan: d.index === null ? null : { from: d.from, to: d.to },
    phase: d.index === null ? d.phase : null,
    flow,
  };
}

/** A span edge as the table writes it: the second, and the offset of the zone it was read on. */
export const edge = (rfc3339: string | undefined | null): string =>
  rfc3339 ? rfc3339.replace('T', ' ') : '';
