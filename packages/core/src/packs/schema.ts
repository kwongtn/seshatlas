// JSON Schema validation (SPEC Appendix A) through the precompiled Ajv validators, with errors
// rewritten for a person editing YAML: what is wrong, where, and how to fix it.
import { issue, type PackIssue } from './issues.js';
import * as validators from './validators.generated.js';
import type { Locate } from './yaml.js';

export type SchemaName =
  | 'deck'
  | 'meanings'
  | 'overlay'
  | 'spread'
  | 'method'
  | 'prompts'
  | 'guide'
  | 'guideterms'
  | 'guidebackground'
  | 'orientationModel';

interface AjvError {
  instancePath: string;
  schemaPath: string;
  keyword: string;
  params: Record<string, unknown>;
  message?: string;
  data?: unknown;
  /** Set on errors about a mapping key (`propertyNames`). */
  propertyName?: string;
  parentSchema?: { properties?: Record<string, unknown> };
}
type ValidateFn = ((data: unknown) => boolean) & { errors?: AjvError[] | null };

const VALIDATORS = validators as unknown as Record<SchemaName, ValidateFn>;

/** Plain-language description of every `pattern` in the pack schemas (a test keeps this complete). */
export const PATTERN_DESCRIPTIONS: Record<string, string> = {
  '^([a-z0-9][a-z0-9-]{1,62}/)?[a-z0-9][a-z0-9-]{1,62}$':
    'a pack id: 2-63 lowercase letters, digits and `-`, optionally after a publisher and `/` (e.g. `rws-1909`, `kwongtn/rws-personal`)',
  '^[a-z0-9][a-z0-9-]{0,62}$':
    'a card key: lowercase letters, digits and `-`, starting with a letter or digit (e.g. `cups-03`, `"01"`)',
  '^[a-z0-9][a-z0-9_-]{0,62}$':
    'a position key: lowercase letters, digits, `-` and `_` (e.g. `outcome`, `r2c2`)',
  '^[a-z][a-z0-9_]*$':
    'lowercase letters, digits and `_`, starting with a letter (e.g. `right_tilt`)',
  '^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*(:[a-z0-9][a-z0-9-]*)*$':
    'a canonical key `<method>:<segment>[:<segment>]` in lowercase (e.g. `tarot:cups:03`)',
  '^(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(-[0-9A-Za-z.-]+)?(\\+[0-9A-Za-z.-]+)?$':
    'a semantic version (e.g. `1.0.0`)',
  '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$': 'a BCP 47 locale (e.g. `en`, `zh-CN`)',
  '^[a-z][a-z0-9-]*$':
    'a lowercase id: letters, digits and `-`, starting with a letter (a method id, guide scope or term namespace, e.g. `tarot`)',
  '^[a-z][a-z0-9-]*:[^\\s:/?#]{1,80}$':
    'a term id `<namespace>:<name>`, the name without spaces, `:`, `/`, `?` or `#` (e.g. `tarot:arcana`, `ziwei-star:紫微`)',
  '^https://[^\\s]+$': 'a web address that starts with `https://`',
  '^[^\\r\\n]+$': 'text on one line',
  '^(persona|method|context|question|output|guardrail)\\.[a-z0-9][a-z0-9-]*$':
    'a block id `<category>.<name>` (e.g. `persona.reflective-reader`)',
  '^tpl\\.[a-z0-9][a-z0-9-]*$': 'a template id `tpl.<name>` (e.g. `tpl.standard-tarot`)',
};

/** Validate `value` against a pack schema; issues carry file, JSON pointer and (with `locate`) line. */
export function schemaIssues(
  name: SchemaName,
  value: unknown,
  file?: string,
  locate?: Locate,
): PackIssue[] {
  const validate = VALIDATORS[name];
  if (validate(value)) return [];
  return humanise(validate.errors ?? []).map(({ pointer, message, hint }) =>
    issue('SCHEMA', message, { file, pointer, hint, ...locate?.(pointer) }),
  );
}

interface Humane {
  pointer: string;
  message: string;
  hint?: string | undefined;
}

function humanise(errors: AjvError[]): Humane[] {
  const kept = collapse(errors);
  const out: Humane[] = [];
  const seen = new Set<string>();
  for (const e of kept) {
    const h = describe(e);
    const id = `${h.pointer}\u0000${h.message}`;
    if (!seen.has(id)) {
      seen.add(id);
      out.push(h);
    }
  }
  return out;
}

/** Drop the noise of combinators: failed `oneOf` branches that do not apply, `if` wrappers, and the
 * outer `propertyNames` error (its inner error names the key). */
function collapse(errors: AjvError[]): AjvError[] {
  const drop = new Set<AjvError>();
  for (const e of errors) {
    if (e.keyword === 'if' || e.keyword === 'propertyNames') drop.add(e);
    // The items that failed a `contains` are noise next to "none of them matched".
    if (e.keyword === 'contains')
      for (const c of errors) if (c.schemaPath.startsWith(`${e.schemaPath}/`)) drop.add(c);
    if (e.keyword !== 'oneOf' && e.keyword !== 'anyOf') continue;
    const prefix = `${e.schemaPath}/`;
    const children = errors.filter(
      (c) =>
        c !== e && c.schemaPath.startsWith(prefix) && c.instancePath.startsWith(e.instancePath),
    );
    const typeMismatch = (c: AjvError) => c.keyword === 'type' && c.instancePath === e.instancePath;
    const relevant = children.filter((c) => !typeMismatch(c));
    for (const c of children) if (typeMismatch(c)) drop.add(c);
    if (relevant.length > 0 && !relevant.every((c) => c.keyword === 'required')) drop.add(e);
    else {
      for (const c of relevant) drop.add(c);
      e.params = {
        ...e.params,
        alternatives: relevant.map((c) => String(c.params.missingProperty)),
      };
    }
  }
  return errors.filter((e) => !drop.has(e));
}

function field(pointer: string): string {
  if (pointer === '') return 'The document';
  const path = pointer
    .slice(1)
    .split('/')
    .map((s) => s.replaceAll('~1', '/').replaceAll('~0', '~'))
    .reduce((acc, s) => (/^\d+$/.test(s) ? `${acc}[${s}]` : acc ? `${acc}.${s}` : s), '');
  return `\`${path}\``;
}

function show(value: unknown): string {
  if (typeof value === 'string')
    return `"${value.length > 60 ? `${value.slice(0, 57)}...` : value}"`;
  if (value === null) return 'null (empty)';
  if (Array.isArray(value)) return 'a list';
  if (typeof value === 'object') return 'a mapping';
  return String(value);
}

function kindOf(value: unknown): string {
  if (value === null) return 'nothing (an empty value)';
  if (Array.isArray(value)) return 'a list';
  if (typeof value === 'object') return 'a mapping';
  if (typeof value === 'string') return `text (${show(value)})`;
  return `${typeof value} ${String(value)}`;
}

const TYPE_WORDS: Record<string, string> = {
  string: 'text',
  number: 'a number',
  integer: 'a whole number',
  boolean: '`true` or `false`',
  object: 'a mapping (`key: value` lines)',
  array: 'a list',
};

const child = (pointer: string, key: string) =>
  `${pointer}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;

function describe(e: AjvError): Humane {
  const p = e.params;
  const at = field(e.instancePath);
  switch (e.keyword) {
    case 'required': {
      const name = String(p.missingProperty);
      return {
        pointer: e.instancePath,
        message: `${at} is missing the required field \`${name}\`.`,
        hint: REQUIRED_HINTS[name],
      };
    }
    case 'additionalProperties': {
      const name = String(p.additionalProperty);
      const allowed = Object.keys(e.parentSchema?.properties ?? {});
      const close = closest(name, allowed);
      return {
        pointer: child(e.instancePath, name),
        message: `Unknown field \`${name}\` in ${at === 'The document' ? 'the document' : at}.`,
        hint: close
          ? `Did you mean \`${close}\`?`
          : allowed.length
            ? `Allowed here: ${allowed.map((a) => `\`${a}\``).join(', ')}.`
            : undefined,
      };
    }
    case 'type': {
      const want = String(p.type)
        .split(',')
        .map((t) => TYPE_WORDS[t] ?? t)
        .join(' or ');
      return {
        pointer: e.instancePath,
        message: `${at} must be ${want}, found ${kindOf(e.data)}.`,
      };
    }
    case 'enum': {
      const allowed = (p.allowedValues as unknown[]).map((v) => `\`${String(v)}\``).join(', ');
      return {
        pointer: e.instancePath,
        message: `${at} must be one of ${allowed}, found ${show(e.data)}.`,
      };
    }
    case 'const':
      return {
        pointer: e.instancePath,
        message: `${at} must be \`${String(p.allowedValue)}\`, found ${show(e.data)}.`,
      };
    case 'pattern': {
      const what = PATTERN_DESCRIPTIONS[String(p.pattern)] ?? `text matching ${String(p.pattern)}`;
      if (e.propertyName !== undefined) {
        const key = e.propertyName;
        return {
          pointer: child(e.instancePath, key),
          message: `The key \`${key}\` in ${at === 'The document' ? 'the document' : at} must be ${what}.`,
        };
      }
      return { pointer: e.instancePath, message: `${at} must be ${what}, found ${show(e.data)}.` };
    }
    case 'minimum':
    case 'maximum':
    case 'exclusiveMinimum':
    case 'exclusiveMaximum': {
      const op = { minimum: '>=', maximum: '<=', exclusiveMinimum: '>', exclusiveMaximum: '<' }[
        e.keyword
      ];
      const degrees = e.keyword === 'exclusiveMaximum' && p.limit === 360;
      return {
        pointer: e.instancePath,
        message: `${at} must be ${op} ${String(p.limit)}, found ${show(e.data)}.`,
        hint: degrees
          ? 'Degrees run from 0 up to, but not including, 360: write 0 instead of 360.'
          : undefined,
      };
    }
    case 'minItems':
      return {
        pointer: e.instancePath,
        message: `${at} needs at least ${String(p.limit)} entr${p.limit === 1 ? 'y' : 'ies'}.`,
      };
    case 'minProperties':
      return { pointer: e.instancePath, message: `${at} must not be empty.` };
    case 'format':
      return {
        pointer: e.instancePath,
        message:
          p.format === 'date'
            ? `${at} must be a date written \`"YYYY-MM-DD"\`, found ${show(e.data)}.`
            : `${at} must be a URL such as \`https://example.org\`, found ${show(e.data)}.`,
      };
    case 'maxLength':
    case 'minLength':
      return {
        pointer: e.instancePath,
        message: `${at} must be ${e.keyword === 'maxLength' ? 'at most' : 'at least'} ${String(p.limit)} characters, found ${[...String(e.data)].length}.`,
      };
    case 'maxItems':
      return {
        pointer: e.instancePath,
        message: `${at} may have at most ${String(p.limit)} entries.`,
      };
    case 'uniqueItems':
      return { pointer: e.instancePath, message: `${at} lists the same value twice.` };
    case 'dependentRequired':
      return {
        pointer: e.instancePath,
        message: `${at} has \`${String(p.property)}\`, which needs \`${String(p.missingProperty)}\` too.`,
      };
    case 'contains':
      return {
        pointer: e.instancePath,
        message: `${at} needs at least one source with \`reports_dispute: true\`: a disputed entry names who disagrees.`,
      };
    case 'oneOf':
    case 'anyOf': {
      const alternatives = (p.alternatives as string[] | undefined) ?? [];
      if (alternatives.length > 0) {
        const list = alternatives.map((a) => `\`${a}\``).join(' or ');
        return { pointer: e.instancePath, message: `${at} needs ${list}.` };
      }
      // The only oneOf in the pack schemas is common.v1.json#/$defs/i18n.
      return {
        pointer: e.instancePath,
        message: `${at} must be text or a mapping of locale to text (e.g. \`{ en: "...", zh-CN: "..." }\`), found ${kindOf(e.data)}.`,
      };
    }
    default:
      return { pointer: e.instancePath, message: `${at} ${e.message ?? 'is invalid'}.` };
  }
}

const REQUIRED_HINTS: Record<string, string> = {
  schema: 'Start the file with `schema: seshatlas/<kind>/v1`.',
  license: 'Add e.g. `license: { spdx: "UNLICENSED" }` for personal content (SPEC §6.9).',
  version: 'Add a semantic version, e.g. `version: 0.1.0`.',
  name: 'Add a display name, e.g. `name: { en: "My deck" }`.',
};

/** The allowed name within edit distance 2 of `name`, if exactly one is that close. */
function closest(name: string, allowed: string[]): string | undefined {
  const near = allowed.filter((a) => distance(name, a) <= 2);
  return near.length === 1 ? near[0] : undefined;
}

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    prev = cur;
  }
  return prev[b.length] ?? 0;
}
