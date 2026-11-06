// Markdown rendering of a prepared bundle (SPEC §10.1 section order, Appendix B layout).
import type { BundleVariant } from '../domain/export.js';
import { type EffectiveToggles, HEADINGS } from './constants.js';
import type { ContextText } from './input.js';
import { cell, degrees, quote } from './text.js';
import { type EntityView, type PlacementView, relatedLine, type View } from './view.js';

/** What the budget has trimmed so far (SPEC §10.1 trimming order). */
export interface TrimState {
  history: number;
  stories: boolean;
  cardText: boolean;
  spreadMeanings: boolean;
  previousFull: boolean;
}

export interface MarkdownContext {
  variant: BundleVariant;
  toggles: EffectiveToggles;
  /** Rendered blocks plus the authority clause. */
  instructions: string;
  /** Rendered output blocks plus the trailer request. */
  output: string;
  /** Lines under the title (redaction profile, trimming). */
  header: string[];
  followup: string | null;
  /** Charts carry birth data; they go out only with `none` or `keep_birth_data`. */
  chartsAllowed: boolean;
  entitiesAllowed: boolean;
  calendarAllowed: boolean;
}

const section = (heading: string, body: string | null | undefined) =>
  body ? `${heading}\n\n${body}` : null;

function question(v: View): string {
  const r = v.reading;
  if (!r) return '';
  const meta = [
    ...(r.question_category ? [`Category: ${r.question_category}.`] : []),
    ...(r.tags.length ? [`Tags: ${r.tags.join(', ')}.`] : []),
  ];
  return [
    r.question.trim() || '(no question)',
    ...(meta.length ? [meta.join(' ')] : []),
    ...(r.context_notes.trim() ? [`Context notes: ${r.context_notes.trim()}`] : []),
  ].join('\n');
}

const rotation = (p: PlacementView) => (p.shows_rotation ? degrees(p.rotation_deg) : '—');

function extraLine(p: PlacementView): string {
  const parts = [p.card_cell];
  if (p.orientation_cell !== '—') parts.push(p.orientation_cell);
  if (p.shows_rotation) parts.push(degrees(p.rotation_deg));
  parts.push(`seq ${p.sequence}`);
  if (p.face_down) parts.push('face down');
  if (p.deck_override) parts.push(`from ${p.deck_override}`);
  return `- ${p.role_title}: ${parts.join(', ')}.`;
}

function draw(v: View): string {
  const deck = v.deck
    ? [`Deck: ${v.deck.name}`, `orientation: ${v.deck.orientation}`]
    : ['Deck: none'];
  const out = [[...deck, `spread: ${v.spread?.name ?? 'none'}`].join(' · ')];
  const all = [...v.positions, ...v.extras];
  const rot = all.some((p) => p.shows_rotation);
  if (v.positions.length) {
    const head = rot
      ? '| # | Position | Card | Orientation | Rotation | Seq |'
      : '| # | Position | Card | Orientation | Seq |';
    const rows = v.positions.map((p) =>
      [
        p.position_order ?? '—',
        cell(p.position_cell),
        cell(p.card_cell) + (p.face_down ? ' (face down)' : ''),
        cell(p.orientation_cell),
        ...(rot ? [rotation(p)] : []),
        p.sequence,
      ].join(' | '),
    );
    out.push([head, `|${'---|'.repeat(rot ? 6 : 5)}`, ...rows.map((r) => `| ${r} |`)].join('\n'));
  }
  if (v.extras.length) out.push(['Extras:', ...v.extras.map(extraLine)].join('\n'));
  if (!all.length) out.push('No cards recorded.');
  const notes = all.filter((p) => p.note);
  if (notes.length)
    out.push(
      [
        'Card notes:',
        ...notes.map(
          (p) => `- ${p.role === 'position' ? p.position_cell : p.role_title}: ${p.note}`,
        ),
      ].join('\n'),
    );
  return out.join('\n\n');
}

function spread(v: View, t: TrimState): string | null {
  if (!v.spread?.positions.length) return null;
  return v.spread.positions
    .map((p) => `- ${p.label}${t.spreadMeanings && p.meaning ? `: ${p.meaning}` : ''}`)
    .join('\n');
}

function meanings(v: View, t: TrimState, hints: boolean): string | null {
  if (!v.meanings.length) return null;
  if (!v.meanings_allowed)
    return "Not included: the deck's export policy keeps its meanings out of bundles.";
  return v.meanings
    .map((m) => {
      const lines = m.lines.filter((l) => t.cardText || !l.general).map((l) => l.text);
      if (hints && m.hint_line) lines.push(m.hint_line);
      return `${m.heading}\n\n${(lines.length ? lines : ['- (no meaning text)']).join('\n')}`;
    })
    .join('\n\n');
}

function entity(e: EntityView, stories: boolean): string {
  const lines = [
    ...(e.summary ? [e.summary] : []),
    ...(e.birth ? [e.birth] : []),
    ...(stories ? e.stories.map((s) => `- ${s.date}: ${s.text}`) : []),
  ];
  const head = `### ${e.name} (${e.type}${e.relationship ? `, ${e.relationship}` : ''})`;
  return `${head}\n\n${lines.length ? lines.join('\n') : '(no details)'}`;
}

function provenance(list: readonly ContextText[]): string {
  const names = [
    ...new Set(
      list.map(
        (c) =>
          `${c.provider_id} ${c.provider_version.startsWith('v') ? '' : 'v'}${c.provider_version}`,
      ),
    ),
  ];
  const joined =
    names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
  return `Computed by ${joined}. This is a calculation, not an interpretation.`;
}

/** One line joined by ` · ` when every text is one line (Appendix B), else one paragraph each. */
function context(list: readonly ContextText[]): string | null {
  const texts = list.map((c) => c.text.trim()).filter(Boolean);
  if (!texts.length) return null;
  const multi = texts.some((t) => t.includes('\n'));
  return `${texts.join(multi ? '\n\n' : ' · ')}\n${provenance(list)}`;
}

export function renderMarkdown(v: View, c: MarkdownContext, t: TrimState): string {
  const head = [v.title, ...(c.header.length ? [c.header.join('\n')] : [])];
  const instructions = section(HEADINGS.instructions, c.instructions);
  const output = section(HEADINGS.output, c.output);
  const related = v.related.slice(0, t.history).map(relatedLine).join('\n');
  let body: (string | null)[];
  if (c.variant === 'history') body = [section(HEADINGS.related, related || 'No readings match.')];
  else if (c.variant === 'minimal')
    body = [
      instructions,
      section(HEADINGS.question, question(v)),
      section(HEADINGS.draw, draw(v)),
      output,
    ];
  else if (c.variant === 'continue') {
    const p = v.previous;
    const text = p && (t.previousFull || !p.summary ? p.body : `Summary: ${p.summary}`);
    body = [
      instructions,
      section(HEADINGS.question, question(v)),
      section(HEADINGS.draw, draw(v)),
      section(
        HEADINGS.previous,
        p ? `By ${p.author}, ${p.date}.\n\n${quote(text ?? '')}` : 'None recorded.',
      ),
      section(HEADINGS.followup, c.followup),
      output,
    ];
  } else {
    const q = v.querent;
    const tg = c.toggles;
    body = [
      instructions,
      section(HEADINGS.question, question(v)),
      section(HEADINGS.draw, draw(v)),
      tg.spread_meanings ? section(HEADINGS.spread, spread(v, t)) : null,
      tg.deck_meanings ? section(HEADINGS.meanings, meanings(v, t, tg.orientation_hints)) : null,
      v.facts ? section(HEADINGS.facts, v.facts.text) : null,
      tg.querent && q
        ? section(HEADINGS.querent, q.entity ? entity(q.entity, t.stories) : q.text)
        : null,
      tg.entities && c.entitiesAllowed && v.entities.length
        ? section(HEADINGS.entities, v.entities.map((e) => entity(e, t.stories)).join('\n\n'))
        : null,
      tg.history > 0 ? section(HEADINGS.related, related) : null,
      c.calendarAllowed
        ? section(HEADINGS.calendar, context([...v.calendar, ...(tg.astro ? v.astro : [])]))
        : null,
      tg.charts && c.chartsAllowed ? section(HEADINGS.charts, context(v.charts)) : null,
      section(
        HEADINGS.attachments,
        v.attachments.map((a) => `- ${a.name}${a.caption ? ` — ${a.caption}` : ''}`).join('\n'),
      ),
      output,
    ];
  }
  return `${[...head, ...body].filter(Boolean).join('\n\n')}\n`;
}
