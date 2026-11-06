// Mirror file format (SPEC §14.3, Appendix C, docs/adr/0009-mirror-format.md). Rendering and parsing
// of reading files live side by side so every field written is read back the same way.
import type { ContextSnapshot, ReadingFile } from '@seshatlas/core';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import type {
  attachments,
  exportRecords,
  followups,
  interpretations,
  predictions,
  revisions,
} from '../db/schema.js';

export const MIRROR_SCHEMA = 'seshatlas/mirror/v1';

export class MirrorError extends Error {
  override readonly name = 'MirrorError';
}

/** Byte-stable YAML: no folding, no anchors; key order is the object's. */
export const toYaml = (value: unknown): string =>
  stringifyYaml(value, { lineWidth: 0, aliasDuplicateObjects: false });

export function fromYaml(text: string, where: string): unknown {
  try {
    return parseYaml(text);
  } catch (e) {
    throw new MirrorError(`${where}: not valid YAML (${(e as Error).message})`);
  }
}

/** `<!` + backslashes + `-` gains one backslash, so only real markers contain `<!-`. Reversible. */
export const escapeText = (s: string): string => s.replace(/<!(\\*)-/g, '<!\\$1-');
export const unescapeText = (s: string): string => s.replace(/<!\\(\\*)-/g, '<!$1-');

const BARE = /^[A-Za-z0-9._:@+/-]+$/;

/** Bare token when safe, else a JSON string literal with `-` as - (no `--` inside a comment). */
export function attrValue(v: string): string {
  return BARE.test(v) && !v.includes('--') ? v : JSON.stringify(v).replaceAll('-', '\\u002d');
}

export type Attrs = Record<string, string | number | null | undefined>;

/** `<!-- type k=v ... -->`; null and undefined attributes are omitted (read back as null). */
export function marker(type: string, attrs: Attrs): string {
  let s = `<!-- ${type}`;
  for (const [k, v] of Object.entries(attrs))
    if (v !== null && v !== undefined) s += ` ${k}=${attrValue(String(v))}`;
  return `${s} -->`;
}

/** A fenced JSON block; `<!-` (only possible inside strings) is written as `<!-`. */
export function jsonFence(value: unknown): string {
  return `\`\`\`json\n${JSON.stringify(value, null, 2).replaceAll('<!-', '<!\\u002d')}\n\`\`\``;
}

function json(text: string, where: string): unknown {
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new MirrorError(`${where}: invalid JSON (${(e as Error).message})`);
  }
}

function parseFence(region: string, where: string): unknown {
  if (!region.startsWith('```json\n') || !region.endsWith('\n```'))
    throw new MirrorError(`${where}: expected a fenced json block`);
  return json(region.slice(8, -4), where);
}

export const block = (type: string, attrs: Attrs, region: string) =>
  `${marker(type, attrs)}\n${region}\n<!-- /${type} -->`;

const VALUE = '[A-Za-z0-9._:@+/-]+|"(?:[^"\\\\\\n]|\\\\.)*"';
const BLOCK = new RegExp(
  `^<!-- ([a-z]+)((?: [a-z_]+=(?:${VALUE}))*) -->\\n([\\s\\S]*?)\\n<!-- /\\1 -->$`,
  'gm',
);
const ATTR = new RegExp(` ([a-z_]+)=(${VALUE})`, 'y');

export interface Block {
  type: string;
  attrs: Record<string, string>;
  region: string;
  line: number;
}

function parseAttrs(text: string, where: string): Record<string, string> {
  const out: Record<string, string> = {};
  ATTR.lastIndex = 0;
  for (let m = ATTR.exec(text); m; m = ATTR.exec(text)) {
    const [, key = '', raw = ''] = m;
    if (key in out) throw new MirrorError(`${where}: attribute ${key} given twice`);
    out[key] = raw.startsWith('"') ? (json(raw, where) as string) : raw;
  }
  return out;
}

const lineAt = (text: string, index: number) => text.slice(0, index).split('\n').length;

/** Every marker block of a body; anything else that looks like a marker is an error. */
export function parseBlocks(body: string, where: string, lineOffset: number): Block[] {
  const out: Block[] = [];
  let rest = '';
  let last = 0;
  for (const m of body.matchAll(BLOCK)) {
    const line = lineOffset + lineAt(body, m.index);
    out.push({
      type: m[1] ?? '',
      attrs: parseAttrs(m[2] ?? '', `${where}:${line}`),
      region: m[3] ?? '',
      line,
    });
    rest += body.slice(last, m.index);
    last = m.index + m[0].length;
  }
  rest += body.slice(last);
  const stray = rest.indexOf('<!-');
  if (stray >= 0)
    throw new MirrorError(
      `${where}: malformed or unclosed marker near "${rest.slice(stray, stray + 40)}"`,
    );
  return out;
}

type InterpretationRow = typeof interpretations.$inferSelect;
type PredictionRow = typeof predictions.$inferSelect;
type FollowupRow = typeof followups.$inferSelect;
type RevisionRow = typeof revisions.$inferSelect;
type ExportRow = typeof exportRecords.$inferSelect;
type AttachmentRow = typeof attachments.$inferSelect;

/** Everything of one reading besides its front matter. Rows without `user_id` (single user). */
export interface ReadingParts {
  interpretations: Omit<InterpretationRow, 'author_type' | 'provider'>[];
  predictions: Omit<PredictionRow, 'check_in_ms'>[];
  followups: Omit<FollowupRow, 'recorded_ms'>[];
  revisions: RevisionRow[];
  exports: Omit<ExportRow, 'user_id'>[];
  attachments: Omit<AttachmentRow, 'user_id'>[];
  /** Derived context rows (ADR-0018), carried so ids and `created_at` survive the round trip. */
  snapshots: ContextSnapshot[];
}

function interpretationBlock(i: ReadingParts['interpretations'][number]): string {
  const a = i.author;
  const p = i.prompt_ref;
  const llm = a.type === 'llm' ? a : null;
  const attrs: Attrs = {
    id: i.id,
    revision: i.reading_revision,
    channel: i.channel,
    status: i.status,
    status_changed: i.status_changed_at,
    author: a.type,
    name: a.name,
    provider: llm?.provider,
    model: llm?.model,
    client: llm?.client_id,
    language: i.language,
    rating: i.rating,
    template: p ? `${p.template_id}@${p.template_version}` : null,
    blocks: p?.blocks.join(','),
    toggles: p ? JSON.stringify(p.toggles) : null,
    redaction: p?.redaction_profile,
    bundle: p?.bundle_hash,
    variant: p?.bundle_variant,
    export: i.export_record_id,
    trailer_error: i.trailer_error,
    trailer: i.structured ? 'json' : null,
    created: i.created_at,
    updated: i.updated_at,
    deleted: i.deleted_at,
  };
  const trailer = i.structured ? `\n\n${jsonFence(i.structured)}` : '';
  return block('interpretation', attrs, `${escapeText(i.body_markdown)}${trailer}`);
}

function predictionBlock(p: ReadingParts['predictions'][number]): string {
  const h = p.horizon;
  return block(
    'prediction',
    {
      id: p.id,
      interpretation: p.interpretation_id,
      status: p.status,
      horizon: h.kind,
      from: h.from,
      to: h.to,
      relative: h.relative,
      confidence: p.confidence,
      check_in: p.check_in_at,
      created: p.created_at,
      updated: p.updated_at,
      deleted: p.deleted_at,
    },
    escapeText(p.text),
  );
}

function followupBlock(f: ReadingParts['followups'][number]): string {
  return block(
    'followup',
    {
      id: f.id,
      prediction: f.prediction_id,
      recorded: f.recorded_at,
      outcome: f.outcome,
      rating: f.rating,
      created: f.created_at,
      updated: f.updated_at,
      deleted: f.deleted_at,
    },
    escapeText(f.text),
  );
}

const section = (title: string, parts: string[]) =>
  `## ${title}\n\n${parts
    .filter((p) => p !== '')
    .map((p) => `${p}\n\n`)
    .join('')}`;

/**
 * The whole reading file: front matter, the `Querent: … · Mentions: …` line (wikilinks, ignored by
 * the importer: ids are in the front matter), fixed Markdown sections, marker blocks (ADR-0009).
 */
export function renderReadingFile(
  front: ReadingFile,
  title: string,
  parts: ReadingParts,
  refs: string,
): string {
  const out = [
    `---\n${toYaml(front)}---\n\n# ${escapeText(title)}\n\n${escapeText(refs)}\n\n`,
    section('Question', [escapeText(front.question ?? '')]),
    section('Notes', [escapeText(front.context_notes ?? '')]),
    section('Interpretations', parts.interpretations.map(interpretationBlock)),
    section('Follow-ups', parts.followups.map(followupBlock)),
    section('Predictions', parts.predictions.map(predictionBlock)),
    section(
      'Revisions',
      parts.revisions.map((r) =>
        block(
          'revision',
          { id: r.id, revision: r.revision, created: r.created_at, reason: r.reason },
          jsonFence(r.snapshot),
        ),
      ),
    ),
    section(
      'Exports',
      parts.exports.map((e) => block('export', { id: e.id }, jsonFence(e))),
    ),
    section(
      'Attachments',
      parts.attachments.map((a) => block('attachment', { id: a.id }, jsonFence(a))),
    ),
    section(
      'Context',
      parts.snapshots.map((x) => block('snapshot', { id: x.id }, jsonFence(x))),
    ),
  ].join('');
  return `${out.trimEnd()}\n`;
}

/** Parsed reading file: raw (unvalidated) front matter and row-shaped parts with `reading_id`. */
export interface ParsedReadingFile {
  front: unknown;
  /** Raw records as written; the importer validates them against the core schemas. */
  parts: {
    interpretations: Record<string, unknown>[];
    predictions: Record<string, unknown>[];
    followups: Record<string, unknown>[];
    revisions: Record<string, unknown>[];
    exports: Record<string, unknown>[];
    attachments: Record<string, unknown>[];
    snapshots: Record<string, unknown>[];
  };
}

const str = (a: Record<string, string>, k: string): string | null => a[k] ?? null;
const num = (a: Record<string, string>, k: string): number | null =>
  a[k] === undefined ? null : Number(a[k]);

export function parseReadingFile(text: string, where: string): ParsedReadingFile {
  if (!text.startsWith('---\n')) throw new MirrorError(`${where}: missing YAML front matter`);
  const end = text.indexOf('\n---\n', 3);
  if (end < 0) throw new MirrorError(`${where}: unterminated YAML front matter`);
  const front = fromYaml(text.slice(4, end + 1), where);
  const id = (front as { id?: unknown } | null)?.id ?? null;
  const body = text.slice(end + 5);
  const parts: ParsedReadingFile['parts'] = {
    interpretations: [],
    predictions: [],
    followups: [],
    revisions: [],
    exports: [],
    attachments: [],
    snapshots: [],
  };
  for (const b of parseBlocks(body, where, lineAt(text, end + 5) - 1)) {
    const a = b.attrs;
    const at = `${where}:${b.line}`;
    switch (b.type) {
      case 'interpretation': {
        let bodyText = b.region;
        let structured: unknown = null;
        if (a.trailer === 'json') {
          const i = b.region.lastIndexOf('\n\n```json\n');
          if (i < 0) throw new MirrorError(`${at}: trailer block missing`);
          bodyText = b.region.slice(0, i);
          structured = parseFence(b.region.slice(i + 2), at);
        } else if (a.trailer !== undefined)
          throw new MirrorError(`${at}: unknown trailer=${a.trailer}`);
        const template = str(a, 'template');
        const at_ = template?.lastIndexOf('@') ?? -1;
        const blocks = str(a, 'blocks');
        parts.interpretations.push({
          id: str(a, 'id'),
          reading_id: id,
          reading_revision: num(a, 'revision'),
          author:
            a.author === 'llm'
              ? {
                  type: 'llm',
                  name: str(a, 'name'),
                  provider: str(a, 'provider'),
                  model: str(a, 'model'),
                  client_id: str(a, 'client'),
                }
              : { type: str(a, 'author'), name: str(a, 'name') },
          channel: str(a, 'channel'),
          status: str(a, 'status'),
          status_changed_at: str(a, 'status_changed'),
          body_markdown: unescapeText(bodyText),
          structured,
          trailer_error: str(a, 'trailer_error'),
          prompt_ref:
            template === null
              ? null
              : {
                  template_id: template.slice(0, at_),
                  template_version: Number(template.slice(at_ + 1)),
                  blocks: blocks ? blocks.split(',') : [],
                  toggles: json(str(a, 'toggles') ?? 'null', at),
                  redaction_profile: str(a, 'redaction'),
                  bundle_hash: str(a, 'bundle'),
                  bundle_variant: str(a, 'variant'),
                },
          export_record_id: str(a, 'export'),
          language: str(a, 'language'),
          rating: num(a, 'rating'),
          created_at: str(a, 'created'),
          updated_at: str(a, 'updated'),
          deleted_at: str(a, 'deleted'),
        });
        break;
      }
      case 'prediction':
        parts.predictions.push({
          id: str(a, 'id'),
          interpretation_id: str(a, 'interpretation'),
          reading_id: id,
          text: unescapeText(b.region),
          horizon: {
            kind: str(a, 'horizon'),
            from: str(a, 'from'),
            to: str(a, 'to'),
            relative: str(a, 'relative'),
          },
          confidence: num(a, 'confidence'),
          check_in_at: str(a, 'check_in'),
          status: str(a, 'status'),
          created_at: str(a, 'created'),
          updated_at: str(a, 'updated'),
          deleted_at: str(a, 'deleted'),
        });
        break;
      case 'followup':
        parts.followups.push({
          id: str(a, 'id'),
          reading_id: id,
          prediction_id: str(a, 'prediction'),
          recorded_at: str(a, 'recorded'),
          outcome: str(a, 'outcome'),
          text: unescapeText(b.region),
          rating: num(a, 'rating'),
          created_at: str(a, 'created'),
          updated_at: str(a, 'updated'),
          deleted_at: str(a, 'deleted'),
        });
        break;
      case 'revision':
        parts.revisions.push({
          id: str(a, 'id'),
          reading_id: id,
          revision: num(a, 'revision'),
          snapshot: parseFence(b.region, at),
          reason: str(a, 'reason'),
          created_at: str(a, 'created'),
        });
        break;
      case 'export':
      case 'attachment':
      case 'snapshot': {
        const row = parseFence(b.region, at) as Record<string, unknown> | null;
        if (!row || typeof row !== 'object' || row.id !== a.id)
          throw new MirrorError(`${at}: the ${b.type} block does not match its marker id`);
        (b.type === 'export'
          ? parts.exports
          : b.type === 'attachment'
            ? parts.attachments
            : parts.snapshots
        ).push(row);
        break;
      }
      default:
        throw new MirrorError(`${at}: unknown marker ${b.type}`);
    }
  }
  return { front, parts };
}
