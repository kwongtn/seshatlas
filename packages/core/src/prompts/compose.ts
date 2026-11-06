// Template resolution (SPEC §6.7, §10.3): which blocks of a prompt template render, in what order,
// in which locale, with which variables.
import type { BundleToggles } from '../domain/export.js';
import { resolveI18nDisplay } from '../i18n/i18n.js';
import type { Lenient, PromptBlock, PromptTemplate } from '../packs/types.js';
import {
  MAX_OUTPUT_CHARS,
  renderTemplate,
  type TemplateContext,
  type TemplateObject,
} from './template.js';

export const PROMPT_CATEGORIES = [
  'persona',
  'method',
  'context',
  'question',
  'output',
  'guardrail',
] as const;
export type PromptCategory = (typeof PROMPT_CATEGORIES)[number];

export interface ComposeInput {
  template: Lenient<PromptTemplate>;
  /** Every block available (the template's pack first); the first block with an id wins. */
  blocks: readonly Lenient<PromptBlock>[];
  /** Effective toggles; a context block with `toggle: k` renders its body only while `k` is on. */
  toggles: Readonly<BundleToggles>;
  localeChain: readonly string[];
  /** The reading's method; blocks with `methods` not listing it are skipped. */
  method?: string | undefined;
  /** System variables; the template's `variables` fill in names these do not define. */
  context: TemplateContext;
}

export interface ComposedPrompt {
  /** Rendered bodies for `## Instructions`: every category except `output`, in render order. */
  instructions: string[];
  /** Rendered `output` bodies, for `## Output format` (before the trailer request, Appendix B). */
  output: string[];
  /** Blocks that resolved and apply to the method, in render order (`prompt_ref.blocks`). */
  block_ids: string[];
  /** Template entries no block matched; each renders as `⟨missing block: id⟩`. */
  missing_blocks: string[];
  /** Variables that rendered as `⟨missing: name⟩`. */
  missing_variables: string[];
  /** Every variable the rendered blocks used (blocks switched off by a toggle are not rendered), in order. */
  variables: string[];
}

export const missingBlockMarker = (id: string) => `⟨missing block: ${id}⟩`;

const rank = (id: string) => {
  const i = PROMPT_CATEGORIES.indexOf(id.slice(0, id.indexOf('.')) as PromptCategory);
  return i < 0 ? PROMPT_CATEGORIES.length : i;
};

const on = (v: boolean | number | undefined) => v === true || (typeof v === 'number' && v > 0);

/**
 * Category order `persona → method → context → question → output → guardrail` (stable within a
 * category) unless `order_mode: manual`; a missing block keeps the category of its id prefix.
 */
export function composePrompt(input: ComposeInput): ComposedPrompt {
  const { template, toggles } = input;
  const byId = new Map<string, Lenient<PromptBlock>>();
  for (const b of input.blocks) if (!byId.has(b.id)) byId.set(b.id, b);
  const ids = [...new Set(template.blocks)];
  const ordered =
    template.order_mode === 'manual'
      ? ids
      : ids
          .map((id, i) => ({ id, i }))
          .sort((a, b) => rank(a.id) - rank(b.id) || a.i - b.i)
          .map((x) => x.id);
  const values: TemplateObject = { ...(template.variables ?? {}), ...input.context.values };
  const ctx: TemplateContext = { ...input.context, values };
  const out: ComposedPrompt = {
    instructions: [],
    output: [],
    block_ids: [],
    missing_blocks: [],
    missing_variables: [],
    variables: [],
  };
  const missingVars = new Set<string>();
  const usedVars = new Set<string>();
  let total = 0;
  for (const id of ordered) {
    const block = byId.get(id);
    const target = id.startsWith('output.') ? out.output : out.instructions;
    if (!block) {
      out.missing_blocks.push(id);
      target.push(missingBlockMarker(id));
      continue;
    }
    if (block.methods?.length && !(input.method && block.methods.includes(input.method))) continue;
    out.block_ids.push(id);
    const toggle = block.toggle as keyof BundleToggles | undefined;
    if (toggle !== undefined && !on(toggles[toggle])) continue;
    const body = resolveI18nDisplay(block.body, input.localeChain)?.trimEnd();
    if (!body) continue;
    const r = renderTemplate(body, ctx);
    for (const m of r.missing) missingVars.add(m);
    for (const u of r.used) usedVars.add(u);
    (block.category === 'output' ? out.output : out.instructions).push(r.text);
    // One block may fill MAX_OUTPUT_CHARS; a hundred of them must not (the rest is left out, and says so).
    total += r.text.length;
    if (total > MAX_OUTPUT_CHARS) {
      missingVars.add('output too large');
      break;
    }
  }
  out.missing_variables.push(...missingVars);
  out.variables.push(...usedVars);
  return out;
}
