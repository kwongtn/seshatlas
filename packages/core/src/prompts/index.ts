// Prompt templates: the restricted variable renderer and block composition (SPEC §6.7, §10.3).
// Owner: LLM-core.

export {
  type ComposedPrompt,
  type ComposeInput,
  composePrompt,
  missingBlockMarker,
  PROMPT_CATEGORIES,
} from './compose.js';
export { DEFAULT_TEMPLATE_ID, defaultTemplateFor } from './default.js';
export { PersonalLimits, TemplateDraft, VariableName } from './draft.js';
export {
  PERSONAL_PROMPTS_PACK_ID,
  PERSONAL_PROMPTS_PACK_REF,
  PERSONAL_PROMPTS_PACK_VERSION,
  PersonalBlock,
  PersonalBlockInput,
  PersonalDeleteState,
  PersonalKind,
  PersonalPrompts,
  PersonalTemplate,
  PersonalTemplateInput,
} from './personal.js';
export {
  MAX_OUTPUT_CHARS,
  MAX_TEMPLATE_CHARS,
  missingMarker,
  type RenderedTemplate,
  renderTemplate,
  type TemplateContext,
  type TemplateEntity,
  type TemplateObject,
  type TemplateValue,
} from './template.js';
