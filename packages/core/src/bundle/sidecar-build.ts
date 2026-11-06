// Builds the sidecar from the same prepared view as the Markdown, so the two always agree.
import type { PromptRef } from '../domain/export.js';
import type { ContextText } from './input.js';
import type { MarkdownContext, TrimState } from './markdown.js';
import type { BundleSidecar } from './sidecar.js';
import type { EntityView, View } from './view.js';

interface Meta {
  schema: BundleSidecar['schema'];
  renderer_version: string;
  prompt_ref: PromptRef;
  token_estimate: number;
  token_budget: number;
  trimmed: string[];
  warnings: string[];
}

const byProvider = (list: readonly ContextText[]) =>
  Object.fromEntries(
    list.map((c) => [c.provider_id, { provider_version: c.provider_version, text: c.text }]),
  );

const entity = (e: EntityView, stories: boolean) => ({ ...e, stories: stories ? e.stories : [] });

export function buildSidecar(v: View, c: MarkdownContext, t: TrimState, meta: Meta): BundleSidecar {
  const full = c.variant === 'full';
  const history = c.variant === 'history';
  const tg = c.toggles;
  const q = v.querent;
  const p = v.previous;
  const spreadMeanings = full && tg.spread_meanings && t.spreadMeanings;
  return {
    schema: meta.schema,
    renderer_version: meta.renderer_version,
    variant: c.variant,
    reading: history ? null : v.reading,
    deck: history ? null : v.deck,
    spread:
      history || !v.spread
        ? null
        : {
            ref: v.spread.ref,
            name: v.spread.name,
            positions: v.spread.positions.map((x) => ({
              ...x,
              meaning: spreadMeanings ? x.meaning : null,
            })),
          },
    placements: history
      ? []
      : [...v.positions, ...v.extras].map((x) => ({
          placement_id: x.placement_id,
          role: x.role,
          sequence: x.sequence,
          position_key: x.position_key,
          position_label: x.position_label,
          card_ref: x.card_ref,
          card_name: x.card_name,
          card_name_en: x.card_name_en,
          canonical: x.canonical,
          orientation_key: x.orientation_key,
          orientation_label: x.orientation_label,
          rotation_deg: x.rotation_deg,
          face_down: x.face_down,
          deck_override: x.deck_override,
          clarifies: x.clarifies,
          note: x.note,
        })),
    meanings:
      full && tg.deck_meanings && v.meanings_allowed
        ? Object.fromEntries(
            v.meanings.map((m) => [
              String(m.sequence),
              {
                card_ref: m.card_ref,
                keywords: m.keywords,
                text: t.cardText ? m.text : null,
                orientation_text: m.orientation_text,
                orientation_text_key: m.orientation_text_key,
                position_text: m.position_text,
                hint: tg.orientation_hints ? m.hint : null,
                notes: m.notes,
                sources: m.sources,
              },
            ]),
          )
        : {},
    facts: full ? (v.facts?.sidecar ?? null) : null,
    querent:
      full && tg.querent && q && v.reading
        ? {
            type: v.reading.querent.type,
            label: v.reading.querent.label,
            entity: q.entity ? entity(q.entity, t.stories) : null,
          }
        : null,
    entities:
      full && tg.entities && c.entitiesAllowed ? v.entities.map((e) => entity(e, t.stories)) : [],
    history: (full && tg.history > 0) || history ? v.related.slice(0, t.history) : [],
    calendar:
      full && c.calendarAllowed ? byProvider([...v.calendar, ...(tg.astro ? v.astro : [])]) : {},
    charts: full && tg.charts && c.chartsAllowed ? byProvider(v.charts) : {},
    attachments: full ? v.attachments : [],
    previous:
      c.variant === 'continue' && p
        ? {
            id: p.id,
            date: p.date,
            author: p.author,
            body: t.previousFull || !p.summary ? p.body : p.summary,
            summary_only: !(t.previousFull || !p.summary),
          }
        : null,
    followup_question: c.variant === 'continue' ? c.followup : null,
    instructions: history ? [] : meta.prompt_ref.blocks,
    template: { id: meta.prompt_ref.template_id, version: meta.prompt_ref.template_version },
    toggles: meta.prompt_ref.toggles,
    redaction_profile: meta.prompt_ref.redaction_profile,
    token_estimate: meta.token_estimate,
    token_budget: meta.token_budget,
    trimmed: meta.trimmed,
    warnings: meta.warnings,
    bundle_hash: meta.prompt_ref.bundle_hash,
  };
}
