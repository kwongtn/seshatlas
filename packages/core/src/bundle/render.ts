// renderBundle: one reading plus context -> Markdown + JSON sidecar, byte-stable (SPEC §10.1).

import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { BundleRender } from '../api/views/llm.js';
import { BundleToggles, type BundleVariant, type RedactionProfile } from '../domain/export.js';
import type { Lenient, PromptBlock, PromptTemplate } from '../packs/types.js';
import { composePrompt } from '../prompts/compose.js';
import type { TemplateEntity, TemplateObject } from '../prompts/template.js';
import { resolveProfile, strictestProfile } from '../redaction/profile.js';
import { createRedactor, pseudonymOf, type Redactor } from '../redaction/redactor.js';
import type { ConsentRefusal, RedactableEntity } from '../redaction/types.js';
import { estimateTokens } from '../tokens.js';
import {
  AUTHORITY_CLAUSE,
  BUNDLE_RENDERER_VERSION,
  BUNDLE_SCHEMA_ID,
  DEFAULT_TOGGLES,
  DEFAULT_TOKEN_BUDGET,
  type EffectiveToggles,
  MAX_HISTORY,
  OFF_TOGGLES,
  TRAILER_REQUEST,
} from './constants.js';
import type { BundleInput, RenderOptions } from './input.js';
import { type MarkdownContext, renderMarkdown, type TrimState } from './markdown.js';
import { redactOwnWording } from './own-wording.js';
import { buildSidecar } from './sidecar-build.js';
import { noHeadings } from './text.js';
import { buildView, type View } from './view.js';

export type BundleResult =
  | {
      ok: true;
      render: BundleRender;
      /** Every entity whose data or name is in the bundle (`ExportRecord.entity_ids`), sorted. */
      entity_ids: string[];
    }
  | ConsentRefusal;

type Toggles = EffectiveToggles;
type ToggleKey = keyof Toggles;
const TOGGLE_KEYS = Object.keys(DEFAULT_TOGGLES) as ToggleKey[];

/**
 * Per toggle: the request, else the template default, else on (built-in default) when the template
 * has a context block bound to it, else off.
 */
export function effectiveToggles(
  template: Lenient<PromptTemplate>,
  blocks: readonly Lenient<PromptBlock>[],
  requested: Readonly<BundleToggles> = {},
): Toggles {
  const ids = new Set(template.blocks);
  const bound = new Set(blocks.filter((b) => ids.has(b.id) && b.toggle).map((b) => b.toggle));
  const defaults = template.defaults?.toggles ?? {};
  const out = { ...OFF_TOGGLES };
  for (const k of TOGGLE_KEYS) {
    const fromTemplate = BundleToggles.shape[k].safeParse(
      Object.hasOwn(defaults, k) ? defaults[k] : undefined,
    );
    const value = requested[k] ?? (fromTemplate.success ? fromTemplate.data : undefined);
    (out as Record<ToggleKey, boolean | number>)[k] =
      value ?? (bound.has(k) ? DEFAULT_TOGGLES[k] : OFF_TOGGLES[k]);
  }
  return out;
}

export function bundleHash(markdown: string): string {
  return `sha256:${bytesToHex(sha256(utf8ToBytes(markdown)))}`;
}

const REDACTION_NOTE: Readonly<Record<RedactionProfile, string>> = {
  none: '',
  pseudonymize:
    'Redaction: pseudonymize (names are pseudonyms; contact details and locations removed).',
  strip:
    'Redaction: strip (people appear as roles; entity details, contact details and locations removed).',
};

const TRIM_LABEL: Readonly<Record<string, string>> = {
  entity_stories: 'entity stories',
  card_general_text: 'card general text',
  spread_meanings: 'spread meanings',
  previous_interpretation: 'previous interpretation (summary only)',
};

function trimmedOf(s: TrimState, historyMax: number): string[] {
  return [
    ...(s.history < historyMax ? ['history'] : []),
    ...(s.stories ? [] : ['entity_stories']),
    ...(s.cardText ? [] : ['card_general_text']),
    ...(s.spreadMeanings ? [] : ['spread_meanings']),
    ...(s.previousFull ? [] : ['previous_interpretation']),
  ];
}

/**
 * Charts pin the birth date and time, and are read at the reading's own day. Only `none`, or `pseudonymize` with the
 * owner's `keep_birth_data` (and without `coarsen_dates`, which hides exact days) may carry them. `strip` never does:
 * its redactor drops birth data whatever the option says.
 */
export const chartsMayLeave = (
  profile: string,
  options: { keep_birth_data?: boolean | undefined } | undefined,
  coarsenDates: boolean,
) =>
  profile === 'none' || (profile !== 'strip' && options?.keep_birth_data === true && !coarsenDates);

/**
 * The Ascendant and Midheaven (with the time) give the latitude and longitude of the birth place to within a kilometre,
 * so houses and angles leave only where the place may: `none`, or the owner's `keep_locations` (M6.1 review N1). A chart
 * that passes `chartsMayLeave` but not this one is computed with `withhold_place` (planets only).
 */
export const chartPlaceMayLeave = (
  profile: string,
  options: { keep_locations?: boolean | undefined } | undefined,
) => profile === 'none' || options?.keep_locations === true;

function templateValues(input: BundleInput, v: View, R: Redactor): TemplateObject {
  const own = R.profile === 'none';
  const q = input.reading?.querent;
  return {
    ...(input.variables ?? {}),
    reading: v.reading
      ? {
          question: v.reading.question,
          category: v.reading.question_category,
          tags: v.reading.tags,
          occurred_at: v.reading.occurred_at,
          tz: v.reading.tz,
          method: v.reading.method,
          kind: v.reading.kind,
        }
      : null,
    querent: {
      type: q?.type ?? 'self',
      // The owner is not an entity, so redaction cannot catch their name: keep it home unless `none`.
      name:
        q?.type === 'entity' && input.querent
          ? R.entityName(input.querent)
          : q?.type === 'anonymous'
            ? (v.reading?.querent.label ?? null)
            : own
              ? input.user.name
              : 'the querent',
      relationship: v.querent?.entity?.relationship ?? null,
      summary: v.querent?.entity?.summary ?? null,
    },
    user: { name: own ? input.user.name : 'the user', locale: input.user.locale },
    now: R.date(input.now),
    deck: v.deck ? { name: v.deck.name, ref: v.deck.ref } : null,
    spread: v.spread ? { name: v.spread.name, ref: v.spread.ref } : null,
  };
}

function templateEntities(es: readonly RedactableEntity[], R: Redactor): TemplateEntity[] {
  return es.map((e) => ({
    names: [e.name, ...(e.aliases ?? [])],
    fields:
      R.profile === 'strip'
        ? { name: R.entityName(e), type: e.type }
        : {
            name: R.entityName(e),
            type: e.type,
            relationship: e.relationship ? R.text(e.relationship) : null,
            summary: e.summary ? R.text(e.summary) : null,
            pseudonym: pseudonymOf(e),
          },
  }));
}

/**
 * Renders a bundle. Redaction is resolved first (a consent refusal returns before anything is
 * rendered); every record string is redacted before hashing. Same input and options give the same
 * bytes. `bundle_hash = sha256(markdown)`.
 */
export function renderBundle(input: BundleInput, options: RenderOptions = {}): BundleResult {
  const { template, blocks } = input.prompt;
  const variant: BundleVariant = options.variant ?? template.defaults?.variant ?? 'full';
  const included = [input.querent, ...input.entities, ...input.related_entities].filter(
    (e): e is RedactableEntity => e !== null,
  );
  const resolution = resolveProfile(
    input.redaction.destination_default,
    options.redaction_profile,
    included,
  );
  if (!resolution.ok) return resolution;
  const profile = resolution.profile;
  const R = createRedactor(profile, included, input.redaction.options);
  const toggles = effectiveToggles(template, blocks, options.toggles);
  const view = buildView(redactOwnWording(input, R), R);
  const composed = composePrompt({
    template,
    blocks,
    toggles,
    localeChain: input.locale_chain,
    method: input.reading?.method,
    context: {
      values: templateValues(input, view, R),
      entities: templateEntities(
        [input.querent, ...input.entities].filter((e) => e !== null),
        R,
      ),
    },
  });
  const blockText = (s: string) => noHeadings(R.text(s));
  const budget = options.max_tokens ?? DEFAULT_TOKEN_BUDGET;
  const full = variant === 'full';
  const ctx: MarkdownContext = {
    variant,
    toggles,
    instructions: [...composed.instructions.map(blockText), AUTHORITY_CLAUSE].join('\n'),
    output: [...composed.output.map(blockText), TRAILER_REQUEST].join('\n'),
    header: [],
    followup: options.question?.trim() ? blockText(options.question.trim()) : null,
    chartsAllowed: chartsMayLeave(profile, input.redaction.options, R.coarsenDates),
    entitiesAllowed: profile !== 'strip',
    calendarAllowed: !R.coarsenDates,
  };
  const historyMax =
    variant === 'history' || full
      ? Math.min(
          view.related.length,
          MAX_HISTORY,
          variant === 'history' ? MAX_HISTORY : toggles.history,
        )
      : 0;
  const state: TrimState = {
    history: historyMax,
    stories: true,
    cardText: true,
    spreadMeanings: true,
    previousFull: true,
  };
  const header = (over: boolean) => {
    const trimmed = trimmedOf(state, historyMax);
    const parts = trimmed.map((t) =>
      t === 'history' ? `related readings ${historyMax} → ${state.history}` : TRIM_LABEL[t],
    );
    return [
      ...(profile === 'none'
        ? []
        : [REDACTION_NOTE[profile] + (R.coarsenDates ? ' Dates are shown by month.' : '')]),
      ...(parts.length ? [`Trimmed to fit the ${budget}-token budget: ${parts.join(', ')}.`] : []),
      ...(over ? [`Still over the ${budget}-token budget after trimming.`] : []),
    ];
  };
  const render = (over = false) => renderMarkdown(view, { ...ctx, header: header(over) }, state);
  let markdown = render();
  const fits = () => estimateTokens(markdown) <= budget;
  while (!fits() && state.history > 0) {
    state.history--;
    markdown = render();
  }
  const shows = {
    stories:
      full &&
      ((toggles.querent && !!view.querent?.entity?.stories.length) ||
        (toggles.entities && ctx.entitiesAllowed && view.entities.some((e) => e.stories.length))),
    cardText:
      full &&
      toggles.deck_meanings &&
      view.meanings_allowed &&
      view.meanings.some((m) => m.lines.some((l) => l.general)),
    spreadMeanings:
      full && toggles.spread_meanings && !!view.spread?.positions.some((p) => p.meaning),
    previousFull: variant === 'continue' && !!view.previous?.summary,
  };
  for (const step of ['stories', 'cardText', 'spreadMeanings', 'previousFull'] as const) {
    if (fits() || !shows[step]) continue;
    state[step] = false;
    markdown = render();
  }
  if (!fits()) markdown = render(true);
  const token_estimate = estimateTokens(markdown);
  const bundle_hash = bundleHash(markdown);
  const trimmed = trimmedOf(state, historyMax);
  const warnings = [
    ...composed.missing_blocks.map((id) => `Missing block: ${id}`),
    ...composed.missing_variables.map((name) => `Missing variable: ${name}`),
    ...(token_estimate > budget ? [`Over the ${budget}-token budget after trimming`] : []),
    ...(profile !== strictestProfile(input.redaction.destination_default, options.redaction_profile)
      ? [`Redaction raised to ${profile} by an entity's consent`]
      : []),
  ];
  const prompt_ref = {
    template_id: template.id,
    template_version: template.version,
    blocks: composed.block_ids,
    toggles,
    redaction_profile: profile,
    bundle_hash,
    bundle_variant: variant,
  };
  const json = buildSidecar(view, ctx, state, {
    schema: BUNDLE_SCHEMA_ID,
    renderer_version: BUNDLE_RENDERER_VERSION,
    prompt_ref,
    token_estimate,
    token_budget: budget,
    trimmed,
    warnings,
  });
  return {
    ok: true,
    render: {
      markdown,
      json,
      bundle_hash,
      token_estimate,
      token_budget: budget,
      trimmed,
      warnings,
      redaction_profile: profile,
      prompt_ref,
      variables: composed.variables.map((name) => ({
        name,
        missing: composed.missing_variables.includes(name),
      })),
    },
    entity_ids: [...new Set(included.map((e) => e.id))].sort(),
  };
}

export type ExportFormat = 'markdown' | 'markdown_json' | 'json';

/** Exactly the text a copy or download carries (`ExportBody.format`). */
export function exportContent(
  render: Pick<BundleRender, 'markdown' | 'json'>,
  format: ExportFormat,
) {
  const json = `${JSON.stringify(render.json, null, 2)}\n`;
  if (format === 'json')
    return { content: json, content_type: 'application/json' as const, extension: 'json' as const };
  const content =
    format === 'markdown' ? render.markdown : `${render.markdown}\n\`\`\`json\n${json}\`\`\`\n`;
  return { content, content_type: 'text/markdown' as const, extension: 'md' as const };
}
