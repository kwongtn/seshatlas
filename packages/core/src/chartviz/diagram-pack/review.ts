// The import review of a diagram pack (CP phase 3, ADR-0134 item 6): what the importer sees BEFORE anything is stored. Pure: it runs the
// loader's own check (`chartDiagramProblems`), builds the summary the picker shows, and lints every string the pack carries with the P2
// lint of the guides (names and numbers only, no good or bad words) as WARNINGS, never a refusal. The result holds no payload and, for a
// warning, the place and the word found, not the string. Browser-safe.
import type {
  DiagramAck,
  DiagramImportReview,
  DiagramPackSummary,
  DiagramWarning,
} from '../../api/views/diagram.js';
import { P2_CATEGORY_TEXT, p2Findings } from '../../guides/p2.js';
import { type PackKindRow, packKindRow } from '../kinds.js';
import { diagramShareable } from './credits.js';
import { type ParseOptions, parseChartDiagram } from './load.js';
import {
  type Credit,
  DIAGRAM_DENSITIES,
  DIAGRAM_RESPONSIBILITY_KEY,
  type DiagramPack,
} from './types.js';

/** Most warnings a review lists (a pack of 2000 entries could make a page of them). */
export const REVIEW_MAX_WARNINGS = 100;
const REVIEW_MAX_PROBLEMS = 200;

/** Keys whose strings are identifiers, pointers or addresses, not words a person reads (a key `you.will` is not second person). */
const NOT_PROSE = new Set([
  'schema',
  'kind',
  'provider',
  'requires',
  'reads',
  'family',
  'canvas',
  'options',
  'key',
  'term',
  'layer',
  'type',
  'role',
  'tone',
  'fill',
  'halo',
  'anchor',
  'weight',
  'cap',
  'ptr',
  'var',
  'v',
  'fn',
  'for',
  'art',
  'licence',
  'source',
]);
const pointerSeg = (seg: string) => seg.replaceAll('~', '~0').replaceAll('/', '~1');

/** The P2 lint over every prose string of a diagram document, in document order: names, descriptions, texts, labels, table words, credits. */
function lintStrings(file: string, doc: unknown): DiagramWarning[] {
  const out: DiagramWarning[] = [];
  const walk = (v: unknown, pointer: string): void => {
    if (out.length >= REVIEW_MAX_WARNINGS) return;
    if (typeof v === 'string') {
      // Both word lists on every string: a Chinese text has no English word and the other way round.
      for (const f of [...p2Findings(v, 'en'), ...p2Findings(v, 'zh')])
        if (out.length < REVIEW_MAX_WARNINGS)
          out.push({
            code: 'DIAGRAM_P2_LINT',
            file,
            pointer,
            category: f.category,
            word: f.word.slice(0, 80),
            text: `${pointer} ${P2_CATEGORY_TEXT[f.category]}: "${f.word.slice(0, 80)}".`.slice(
              0,
              300,
            ),
          });
    } else if (Array.isArray(v)) for (const [i, x] of v.entries()) walk(x, `${pointer}/${i}`);
    else if (v !== null && typeof v === 'object')
      for (const [k, x] of Object.entries(v))
        if (!NOT_PROSE.has(k)) walk(x, `${pointer}/${pointerSeg(k)}`);
  };
  walk(doc, '');
  return out;
}

/**
 * The summary of a compiled pack: what the picker and the import review show. `meta` is what the method pack and the install give
 * (`installed_at` and `enabled` are null and false for a pack under review).
 */
export function diagramPackSummary(
  pack: DiagramPack,
  meta: {
    id: string;
    version: string;
    installedAt?: string | null;
    enabled?: boolean;
    hasGuide?: boolean;
  },
): DiagramPackSummary {
  const row: PackKindRow | null = packKindRow(meta.id, pack);
  const shareable = diagramShareable(pack.credits);
  return {
    id: meta.id,
    version: meta.version,
    name: pack.name,
    provider: pack.provider,
    kinds: row
      ? [
          {
            kind: row.id,
            label: pack.name,
            options: Object.entries(row.optionDecls).map(([name, o]) => ({
              name,
              values: [...o.values],
              default: o.default,
            })),
            densities: [...DIAGRAM_DENSITIES],
          },
        ]
      : [],
    credits: pack.credits.map((c) => ({ ...c })),
    shareable,
    use: shareable ? 'shared' : 'personal',
    reads_place: pack.readsPlace,
    installed_at: meta.installedAt ?? null,
    enabled: meta.enabled ?? false,
    has_guide: meta.hasGuide ?? false,
  };
}

export type ReviewOptions = Pick<ParseOptions, 'outlineMissing'> & {
  /** The method pack's id and version (`method.yaml`). The server always passes both; the defaults are for a test or a bare check. */
  packId?: string;
  version?: string;
  hasGuide?: boolean;
};

/**
 * The review of a diagram pack's files (the parsed `data:` files of the method pack, keyed by path). A refused pack gives `problems`, no
 * `summary` and no warnings. An accepted one gives the summary and the P2 warnings of its strings. Either way `needs_ack` is true: nothing
 * is imported without the acknowledgement of the sentence `responsibility` names.
 */
export function diagramImportReview(
  files: Readonly<Record<string, unknown>>,
  opts: ReviewOptions = {},
): DiagramImportReview {
  const id = opts.packId ?? 'unnamed';
  const base = {
    id,
    diagram: true,
    responsibility: DIAGRAM_RESPONSIBILITY_KEY,
    needs_ack: true,
  } as const;
  const r = parseChartDiagram(files, {
    packId: id,
    ...(opts.outlineMissing && { outlineMissing: opts.outlineMissing }),
  });
  if (!r.pack)
    return {
      ...base,
      ok: false,
      problems: r.problems.slice(0, REVIEW_MAX_PROBLEMS).map((p) => ({
        code: 'SCHEMA',
        file: p.file.slice(0, 300),
        message: p.message.slice(0, 600),
      })),
      warnings: [],
      summary: null,
    };
  const prose = Object.keys(files)
    .filter((f) => /(?:^|\/)diagram\.(?:ya?ml|json)$/.test(f))
    .flatMap((f) => lintStrings(f, files[f]))
    .slice(0, REVIEW_MAX_WARNINGS);
  return {
    ...base,
    ok: true,
    problems: [],
    warnings: prose,
    summary: diagramPackSummary(r.pack, {
      id,
      version: opts.version ?? '0.0.0',
      hasGuide: opts.hasGuide ?? false,
    }),
  };
}

/** The audit detail of an import: the pack, its checksum, what the credits said about licence and use, and the acknowledgement. */
export function diagramAck(
  meta: { id: string; version: string; hash: string },
  credits: readonly Credit[],
): DiagramAck {
  return {
    id: meta.id,
    version: meta.version,
    hash: meta.hash,
    credits: credits.map((c) => ({ what: c.what, licence: c.licence, use: c.use })),
    acknowledged: true,
  };
}
