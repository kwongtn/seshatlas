// Restricted template variables for prompt blocks (SPEC §6.7, §10.3). Not Handlebars: the only forms
// are `{{a.b.c}}` and `{{entity "Name".field}}`; no helpers, partials, blocks or HTML escaping.
// Lookups read own data properties only, so prototype paths and getters are never reached.

export type TemplateValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly TemplateValue[]
  | TemplateObject;
export interface TemplateObject {
  readonly [key: string]: TemplateValue;
}

/** An entity `{{entity "Name".field}}` can name: by its name or any alias, case-insensitively. */
export interface TemplateEntity {
  names: readonly string[];
  fields: TemplateObject;
}

export interface TemplateContext {
  values: TemplateObject;
  entities?: readonly TemplateEntity[];
}

export interface RenderedTemplate {
  text: string;
  /** Expressions that rendered as `⟨missing: …⟩`, unique, in order of appearance. */
  missing: string[];
  /** Every expression the text used, unique, in order of appearance (missing ones included). */
  used: string[];
}

export const MAX_TEMPLATE_CHARS = 100_000;
export const MAX_OUTPUT_CHARS = 1_000_000;
const MAX_EXPRESSION_CHARS = 256;
const SEGMENT = '[A-Za-z_][A-Za-z0-9_-]*';
const PATH = new RegExp(`^${SEGMENT}(?:\\.${SEGMENT})*$`);
const ENTITY = new RegExp(`^entity\\s+"((?:[^"\\\\]|\\\\.)*)"\\.(${SEGMENT}(?:\\.${SEGMENT})*)$`);
const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor']);

export const missingMarker = (name: string) => `⟨missing: ${name}⟩`;

function isPlain(v: unknown): v is TemplateObject {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function get(obj: TemplateValue, path: readonly string[]): TemplateValue {
  let cur: TemplateValue = obj;
  for (const seg of path) {
    if (FORBIDDEN.has(seg) || !isPlain(cur)) return undefined;
    const d = Object.getOwnPropertyDescriptor(cur, seg);
    if (!d || !('value' in d)) return undefined;
    cur = d.value as TemplateValue;
  }
  return cur;
}

function show(v: TemplateValue): string | undefined {
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : undefined;
  if (typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) {
    const parts = v.map(show);
    return parts.every((p) => p !== undefined) ? parts.join(', ') : undefined;
  }
  return undefined;
}

const key = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

// Name -> first entity that has it, built once per entity list (a scan per tag is quadratic in a big template).
const byName = new WeakMap<readonly TemplateEntity[], Map<string, TemplateEntity>>();
function entityNamed(list: readonly TemplateEntity[], name: string): TemplateEntity | undefined {
  let index = byName.get(list);
  if (!index) {
    index = new Map();
    for (const e of list) for (const n of e.names) if (!index.has(key(n))) index.set(key(n), e);
    byName.set(list, index);
  }
  return index.get(name);
}

function evaluate(expr: string, ctx: TemplateContext): string | undefined {
  if (PATH.test(expr)) return show(get(ctx.values, expr.split('.')));
  const m = ENTITY.exec(expr);
  if (!m) return undefined;
  const name = key((m[1] ?? '').replace(/\\(.)/g, '$1'));
  const entity = ctx.entities ? entityNamed(ctx.entities, name) : undefined;
  return entity ? show(get(entity.fields, (m[2] ?? '').split('.'))) : undefined;
}

/**
 * Renders `{{…}}` tags. `\{{` is a literal `{{`. An unclosed or nested `{{` is literal text. Anything
 * that is not a known value (unknown path, object, helper syntax like `{{#if}}`) renders as
 * `⟨missing: expr⟩` and is listed in `missing`. Output is never escaped or re-scanned, so values
 * cannot inject tags.
 */
export function renderTemplate(template: string, ctx: TemplateContext): RenderedTemplate {
  if (template.length > MAX_TEMPLATE_CHARS)
    return {
      text: missingMarker('template too large'),
      missing: ['template too large'],
      used: ['template too large'],
    };
  // Sets keep a template of 20 000 different names linear (an `includes` scan per tag is quadratic).
  const missing = new Set<string>();
  const used = new Set<string>();
  let out = '';
  let i = 0;
  while (i < template.length) {
    const open = template.indexOf('{{', i);
    if (open < 0) break;
    if (open > 0 && template[open - 1] === '\\') {
      out += `${template.slice(i, open - 1)}{{`;
      i = open + 2;
      continue;
    }
    const close = template.indexOf('}}', open + 2);
    const inner = close < 0 ? '' : template.slice(open + 2, close);
    if (close < 0 || inner.length > MAX_EXPRESSION_CHARS || inner.includes('{{')) {
      out += template.slice(i, open + 2);
      i = open + 2;
      continue;
    }
    const expr = inner.trim().replace(/\s+/g, ' ');
    const value = evaluate(expr, ctx);
    used.add(expr);
    if (value === undefined) missing.add(expr);
    out += template.slice(i, open) + (value ?? missingMarker(expr));
    i = close + 2;
    if (out.length > MAX_OUTPUT_CHARS) {
      missing.add('output too large');
      return {
        text: out.slice(0, MAX_OUTPUT_CHARS) + missingMarker('output too large'),
        missing: [...missing],
        used: [...used],
      };
    }
  }
  return { text: out + template.slice(i), missing: [...missing], used: [...used] };
}
