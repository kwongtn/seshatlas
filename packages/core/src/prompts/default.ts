// Which built-in template a reading starts from when nothing says otherwise (settings `bundle_defaults.template_id`
// and an explicit `template_id` win). Tarot keeps the original; each other method has one standard template built
// from a method-neutral persona and that method's own notes (default-prompts pack, ADR-0041).
export const DEFAULT_TEMPLATE_ID = 'tpl.standard-tarot';

const BY_METHOD: Readonly<Record<string, string>> = {
  tarot: DEFAULT_TEMPLATE_ID,
  lenormand: 'tpl.standard-lenormand',
  runes: 'tpl.standard-runes',
  'playing-cards': 'tpl.standard-playing-cards',
  oracle: 'tpl.standard-oracle',
  iching: 'tpl.standard-iching',
};

export function defaultTemplateFor(method: string | undefined): string {
  return (
    (method !== undefined && Object.hasOwn(BY_METHOD, method) ? BY_METHOD[method] : undefined) ??
    DEFAULT_TEMPLATE_ID
  );
}
