// Pack validation and loading (SPEC §6.1, §6.8): file checks, manifest discovery (incl. the
// `pack.yaml` wrapper), JSON Schema, per-kind semantics, cross-pack checks.
import satisfies from 'semver/functions/satisfies.js';
import validRange from 'semver/ranges/valid.js';
import { wellFormed } from '../search/well-formed.js';
import { checkDeck } from './check-deck.js';
import { checkGuide } from './check-guide.js';
import { checkMethod, checkPrompts } from './check-other.js';
import { checkOverlay, type Known } from './check-overlay.js';
import { checkSpread } from './check-spread.js';
import type { PackContext, PackManifest } from './context.js';
import {
  byteLength,
  DEFAULT_PACK_LIMITS,
  decodeText,
  dirname,
  imageFormatForPath,
  isIgnoredPackPath,
  normalizePackPath,
  type PackFiles,
  packFileKind,
  sniffImage,
} from './files.js';
import { type PackIssue, type PackValidationResult, splitIssues } from './issues.js';
import {
  checkSchema,
  type Doc,
  has,
  missingHint,
  type Run,
  readYaml,
  report,
  reportAt,
} from './run.js';
import type { SchemaName } from './schema.js';
import {
  type DeckManifest,
  type GuideManifest,
  type LoadedPack,
  type MethodManifest,
  type OverlayManifest,
  PACK_KINDS,
  type PackKind,
  type PromptsManifest,
  type SpreadManifest,
} from './types.js';

export type ParsePackResult =
  | { ok: true; packs: LoadedPack[]; warnings: PackIssue[] }
  | { ok: false; errors: PackIssue[]; warnings: PackIssue[] };

/** Validate a pack held in memory (path -> content). Same result in the browser and on the server. */
export function validatePack(files: PackFiles, ctx: PackContext = {}): PackValidationResult {
  return splitIssues(analyse(files, ctx).issues);
}

/** Validate and load a pack; `ok: false` when there is any error (errors block install). */
export function parsePack(files: PackFiles, ctx: PackContext = {}): ParsePackResult {
  const { issues, packs } = analyse(files, ctx);
  const { errors, warnings } = splitIssues(issues);
  return errors.length > 0 ? { ok: false, errors, warnings } : { ok: true, packs, warnings };
}

interface Entry {
  kind: PackKind;
  path: string;
  base: string;
}

const MANIFEST_NAMES = new Set([...PACK_KINDS.map((k) => `${k}.yaml`), 'pack.yaml']);
const WRAPPER_FIELDS = new Set([
  'schema',
  'id',
  'version',
  'name',
  'description',
  'license',
  'publisher',
  'authors',
  'homepage',
  'contents',
]);

function analyse(files: PackFiles, ctx: PackContext): { issues: PackIssue[]; packs: LoadedPack[] } {
  const run: Run = {
    files: new Map(),
    text: new Map(),
    lower: new Map(),
    used: new Set(),
    rejected: new Set(),
    issues: [],
    limits: { ...DEFAULT_PACK_LIMITS, ...ctx.limits },
    ctx,
  };
  checkFiles(run, files);
  const entries = discover(run);
  const docs: { entry: Entry; doc: Doc }[] = [];
  let failed = entries === undefined;
  for (const entry of entries ?? []) {
    const doc = readManifest(run, entry);
    if (doc) docs.push({ entry, doc });
    else failed = true;
  }

  const sameMap = docs.map((d) => d.doc.value as PackManifest);
  const installed = ctx.installed ?? [];
  const known: Known = {
    decks: [...sameMap, ...installed].filter((m) => m.schema === 'seshatlas/deck/v1'),
    spreads: [...sameMap, ...installed].filter((m) => m.schema === 'seshatlas/spread/v1'),
    methods: [...sameMap, ...installed].filter((m) => m.schema === 'seshatlas/method/v1'),
    guides: [...sameMap, ...installed].filter((m) => m.schema === 'seshatlas/guide/v1'),
    complete: ctx.installed !== undefined,
  };
  const packs: LoadedPack[] = [];
  const seen = new Map<string, string>();
  for (const { entry, doc } of docs) {
    const m = doc.value as PackManifest;
    const id = `${entry.kind} ${m.id}@${m.version}`;
    const first = seen.get(id);
    if (first)
      reportAt(run, doc, '/id', 'PACK_ID_DUPLICATE', `${id} is also defined in \`${first}\`.`);
    seen.set(id, entry.path);
    if ('requires' in m && m.requires)
      checkRequires(run, doc, m.requires, [...sameMap, ...installed], known.complete);
    packs.push(load(run, entry, doc, known));
  }

  if (!failed) unreferenced(run);
  return { issues: run.issues, packs };
}

function checkFiles(run: Run, files: PackFiles) {
  const { limits } = run;
  let total = 0;
  let count = 0;
  for (const [path, content] of files) {
    run.rejected.add(path);
    if (normalizePackPath(path) !== path) {
      report(run, 'PATH_INVALID', `\`${path}\` is not a safe relative pack path.`, {
        file: path,
        hint: 'Paths are relative, use `/`, and contain no `.`, `..` or empty segments.',
      });
      continue;
    }
    if (isIgnoredPackPath(path)) {
      run.rejected.delete(path);
      continue;
    }
    const kind = packFileKind(path);
    if (!kind) {
      report(run, 'FILE_TYPE_NOT_ALLOWED', `\`${path}\` is not an allowed pack file type.`, {
        file: path,
        hint: 'Packs hold .yaml, .json, .md, .txt, .hbs and .webp/.jpg/.png images only.',
      });
      continue;
    }
    const lower = path.toLowerCase();
    const clash = run.lower.get(lower);
    if (clash) {
      report(run, 'PATH_DUPLICATE', `\`${path}\` and \`${clash}\` differ only in letter case.`, {
        file: path,
        hint: 'Rename one; installs on case-insensitive disks would overwrite.',
      });
      continue;
    }
    const size = byteLength(content);
    const max = kind === 'image' ? limits.maxFileBytes : limits.maxTextFileBytes;
    if (size > max) {
      report(
        run,
        'FILE_TOO_LARGE',
        `\`${path}\` is ${mib(size)}; the limit for this file type is ${mib(max)}.`,
        { file: path },
      );
      continue;
    }
    total += size;
    count += 1;
    if (kind === 'image') {
      const format = typeof content === 'string' ? undefined : sniffImage(content);
      if (format !== imageFormatForPath(path)) {
        report(
          run,
          'IMAGE_TYPE_MISMATCH',
          `\`${path}\` is ${format ? `a ${format.toUpperCase()} image` : 'not a PNG, JPEG or WebP image'} despite its extension.`,
          { file: path, hint: 'Re-export the image, or rename it to match its real format.' },
        );
        continue;
      }
    } else {
      const text = decodeText(content);
      if (text === undefined) {
        report(run, 'FILE_ENCODING', `\`${path}\` is not valid UTF-8 text.`, {
          file: path,
          hint: 'Save the file as UTF-8.',
        });
        continue;
      }
      run.text.set(path, wellFormed(text)); // a raw NUL is valid UTF-8; the escapes are cleaned once parsed (run.ts)
    }
    run.lower.set(lower, path);
    run.files.set(path, content);
    run.rejected.delete(path);
  }
  if (count > limits.maxFiles)
    report(
      run,
      'PACK_TOO_MANY_FILES',
      `The pack has ${count} files; the limit is ${limits.maxFiles}.`,
    );
  if (total > limits.maxTotalBytes)
    report(
      run,
      'PACK_TOO_LARGE',
      `The pack holds ${mib(total)}; the limit is ${mib(limits.maxTotalBytes)}.`,
    );
}

const mib = (n: number) =>
  n < 1024
    ? `${n} bytes`
    : n < 1024 * 1024
      ? `${(n / 1024).toFixed(1)} KiB`
      : `${(n / 1024 / 1024).toFixed(1)} MiB`;

/** Manifests to load, or undefined when the root has none or an ambiguous set. */
function discover(run: Run): Entry[] | undefined {
  const root = [...run.files.keys()].filter((p) => MANIFEST_NAMES.has(p)).sort();
  if (root.includes('pack.yaml')) return wrapper(run, root);
  if (root.length === 1 && root[0]) {
    const path = root[0];
    return [{ kind: path.slice(0, -'.yaml'.length) as PackKind, path, base: '' }];
  }
  if (root.length > 1) {
    report(
      run,
      'MANIFEST_MULTIPLE',
      `The pack root has ${root.map((p) => `\`${p}\``).join(' and ')}.`,
      {
        hint: 'A pack has one manifest; list several in a `pack.yaml` (`contents: [{ kind, path }]`).',
      },
    );
    return undefined;
  }
  const yml = [...run.lower.keys()].find((p) =>
    /^(?:deck|overlay|spread|method|prompts|guide|pack)\.yml$/.test(p),
  );
  const nested = [...run.files.keys()].find((p) =>
    MANIFEST_NAMES.has(p.slice(p.lastIndexOf('/') + 1)),
  );
  report(
    run,
    'MANIFEST_MISSING',
    'No manifest at the pack root (`deck.yaml`, `overlay.yaml`, `spread.yaml`, `method.yaml`, `prompts.yaml`, `guide.yaml` or `pack.yaml`).',
    {
      hint: yml
        ? `Rename \`${yml}\` to \`${yml.replace(/\.yml$/, '.yaml')}\`.`
        : nested
          ? `Found \`${nested}\`: validate the folder that contains it.`
          : undefined,
    },
  );
  return undefined;
}

function wrapper(run: Run, root: string[]): Entry[] | undefined {
  const doc = readYaml(run, 'pack.yaml');
  if (!doc) return undefined;
  const bad = (pointer: string, message: string, hint?: string) => {
    reportAt(run, doc, pointer, 'PACK_CONTENTS_INVALID', message, hint);
    return undefined;
  };
  const v = doc.value;
  if (!v || typeof v !== 'object' || Array.isArray(v))
    return bad('', '`pack.yaml` must be a mapping with `contents`.');
  const fields = v as Record<string, unknown>;
  for (const key of Object.keys(fields)) {
    if (!WRAPPER_FIELDS.has(key))
      return bad(
        `/${key}`,
        `Unknown field \`${key}\` in \`pack.yaml\`.`,
        `Allowed: ${[...WRAPPER_FIELDS].join(', ')}.`,
      );
  }
  if (fields.schema !== undefined && fields.schema !== 'seshatlas/pack/v1') {
    return bad(
      '/schema',
      `\`schema\` must be \`seshatlas/pack/v1\` when present, found \`${String(fields.schema)}\`.`,
    );
  }
  const contents = fields.contents;
  if (!Array.isArray(contents) || contents.length === 0) {
    return bad(
      '/contents',
      '`contents` must be a non-empty list of `{ kind, path }`.',
      'e.g. `contents: [{ kind: deck, path: decks/my-deck }]`.',
    );
  }
  const entries: Entry[] = [];
  for (const [i, c] of contents.entries()) {
    const kind = (c as { kind?: unknown })?.kind;
    const ref = (c as { path?: unknown })?.path;
    const keys = c && typeof c === 'object' ? Object.keys(c) : [];
    if (
      !PACK_KINDS.includes(kind as PackKind) ||
      typeof ref !== 'string' ||
      keys.some((k) => k !== 'kind' && k !== 'path')
    ) {
      return bad(
        `/contents/${i}`,
        `Entry ${i} must be \`{ kind, path }\` with kind one of ${PACK_KINDS.join(', ')}.`,
      );
    }
    const path = normalizePackPath(
      ref.endsWith('.yaml') ? ref : `${ref.replace(/\/+$/, '')}/${kind}.yaml`,
    );
    if (path === undefined || path === 'pack.yaml')
      return bad(`/contents/${i}/path`, `\`${ref}\` is not a safe relative path inside the pack.`);
    if (!has(run, path)) {
      reportAt(
        run,
        doc,
        `/contents/${i}/path`,
        'FILE_MISSING',
        `\`${path}\` does not exist.`,
        missingHint(run, path),
      );
      continue;
    }
    if (entries.some((e) => e.path === path))
      return bad(`/contents/${i}/path`, `\`${path}\` is listed twice.`);
    entries.push({ kind: kind as PackKind, path, base: dirname(path) });
  }
  for (const p of root) {
    if (p !== 'pack.yaml' && !entries.some((e) => e.path === p)) {
      report(
        run,
        'MANIFEST_MULTIPLE',
        `\`${p}\` sits next to \`pack.yaml\` but is not in its \`contents\`.`,
        {
          file: p,
          hint: `Add \`{ kind: ${p.slice(0, -5)}, path: ${p} }\` to \`contents\`, or remove the file.`,
        },
      );
    }
  }
  return entries;
}

const SCHEMA_LINE = /^seshatlas\/([a-z-]+)\/v(\d+)$/;

function readManifest(run: Run, entry: Entry): Doc | undefined {
  const doc = readYaml(run, entry.path);
  if (!doc) return undefined;
  const schema = (doc.value as { schema?: unknown } | null)?.schema;
  const m = typeof schema === 'string' ? SCHEMA_LINE.exec(schema) : null;
  if (m) {
    const [, kind, version] = m;
    if (kind !== entry.kind) {
      reportAt(
        run,
        doc,
        '/schema',
        'MANIFEST_KIND_MISMATCH',
        `\`${entry.path}\` is loaded as a ${entry.kind} manifest but says \`schema: ${schema}\`.`,
        `Use \`schema: seshatlas/${entry.kind}/v1\`, or move the file.`,
      );
      return undefined;
    }
    if (version !== '1') {
      reportAt(
        run,
        doc,
        '/schema',
        'SCHEMA_VERSION_UNSUPPORTED',
        `\`schema: ${schema}\` is not supported by this version of Seshatlas.`,
        `This build reads \`seshatlas/${entry.kind}/v1\`.`,
      );
      return undefined;
    }
  }
  return checkSchema(run, entry.kind as SchemaName, doc) ? doc : undefined;
}

function load(run: Run, entry: Entry, doc: Doc, known: Known): LoadedPack {
  switch (entry.kind) {
    // readManifest validated `doc` against the schema of `entry.kind`.
    case 'deck':
      return checkDeck(run, doc as Doc<DeckManifest>, entry.base, known.decks);
    case 'overlay':
      return checkOverlay(run, doc as Doc<OverlayManifest>, entry.base, known);
    case 'spread':
      return checkSpread(run, doc as Doc<SpreadManifest>, entry.base);
    case 'prompts':
      return checkPrompts(run, doc as Doc<PromptsManifest>, entry.base);
    case 'method':
      return checkMethod(run, doc as Doc<MethodManifest>, entry.base);
    case 'guide':
      return checkGuide(run, doc as Doc<GuideManifest>, entry.base, known);
  }
}

function checkRequires(
  run: Run,
  doc: Doc,
  requires: { id: string; range: string }[],
  available: PackManifest[],
  complete: boolean,
) {
  requires.forEach((r, i) => {
    if (validRange(r.range) === null) {
      reportAt(
        run,
        doc,
        `/requires/${i}/range`,
        'RANGE_INVALID',
        `\`${r.range}\` is not a semver range.`,
        'e.g. `"^1.0.0"` or `">=1.2.0 <2.0.0"`.',
      );
      return;
    }
    const sameId = available.filter((m) => m.id === r.id);
    if (sameId.some((m) => satisfies(m.version, r.range))) return;
    if (sameId.length === 0 && !complete) return; // unknown without the installation; checked at install
    const have = sameId.length ? ` (have ${sameId.map((m) => m.version).join(', ')})` : '';
    reportAt(
      run,
      doc,
      `/requires/${i}`,
      'REQUIRES_UNSATISFIED',
      `Requires \`${r.id}\` \`${r.range}\`, which is not installed${have}.`,
      'Install a matching version first, or include it in the same `pack.yaml`.',
    );
  });
}

function unreferenced(run: Run) {
  for (const path of run.files.keys()) {
    const kind = packFileKind(path);
    if (run.used.has(path) || kind === 'text' || MANIFEST_NAMES.has(path)) continue;
    report(run, 'FILE_UNREFERENCED', `\`${path}\` is not used by any manifest.`, {
      file: path,
      hint: 'Check the file name (meanings live in `meanings/<locale>.yaml`) or remove it.',
    });
  }
}
