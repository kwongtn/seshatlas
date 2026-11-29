// `seshatctl pack validate`: read a pack (directory, .zip, or one manifest file), validate it, and
// report grouped by file. Exit codes follow SPEC §6.8: 0 ok, 1 warnings only, 2 errors.
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { styleText } from 'node:util';
import {
  type GuideDraft,
  guideDrafts,
  type LoadedMethod,
  type PackIssue,
  PackReadError,
  parsePack,
} from '@seshatlas/core';
import { buildDiagramScene, parseChartDiagram, sceneToSvg } from '@seshatlas/core/chartviz';
import { readPackDir, readPackZip } from '@seshatlas/core/node';

export const EXIT = { ok: 0, warnings: 1, errors: 2 } as const;

/** A comparison of a diagram pack's drawing with its golden SVG (`--golden`). Not a pack issue: the pack itself may be valid. */
export interface GoldenFinding {
  severity: 'error' | 'warning';
  /** The golden file (or the golden folder). */
  file: string;
  message: string;
}

export interface ValidateReport {
  path: string;
  ok: boolean;
  errors: PackIssue[];
  warnings: PackIssue[];
  /** Diagram packs with `--golden`: what the comparison with the golden SVGs found. Errors count like pack errors in the exit code. */
  golden?: GoldenFinding[];
  /** Guide packs: the terms and entries with `review.status: draft`, for the owner's sign-off. Never changes the exit code. */
  drafts?: { guide: string; files: GuideDraft[] }[];
}

const SCHEMA_LINE =
  /^schema:\s*["']?seshatlas\/(deck|overlay|spread|method|prompts|guide|pack)\/v\d+/m;

const THEMES = ['light', 'dark', 'print'] as const;
/** `<sample>.svg` is the light drawing with the default options; `<sample>.dark.svg` and `<sample>.print.svg` are the other themes. */
const goldenName = (sample: string, theme: (typeof THEMES)[number]) =>
  theme === 'light' ? `${sample}.svg` : `${sample}.${theme}.svg`;

/**
 * Draw every sample of the pack's `chart-diagram` method with the default options and compare the SVG with the golden of the same
 * name in `dir`, byte for byte. A golden lives OUTSIDE the pack: the pack reader refuses SVG (ADR-0134 decision 9). A sample without a
 * golden, or a golden without a sample, is a warning; a difference is an error. Never prints a drawing or a payload.
 */
async function compareGoldens(dir: string, methods: LoadedMethod[]): Promise<GoldenFinding[]> {
  let names: Set<string>;
  try {
    names = new Set((await readdir(dir)).filter((n) => n.endsWith('.svg')));
  } catch {
    return [{ severity: 'error', file: dir, message: 'The golden folder cannot be read.' }];
  }
  const diagrams = methods.filter((m) => m.manifest.adapter === 'chart-diagram');
  if (diagrams.length === 0)
    return [
      { severity: 'error', file: dir, message: 'The pack has no chart-diagram pack to compare.' },
    ];
  const out: GoldenFinding[] = [];
  const used = new Set<string>();
  for (const m of diagrams) {
    const { pack } = parseChartDiagram(m.data, { packId: m.manifest.id });
    if (!pack) continue; // the pack check has already said why
    for (const sample of Object.keys(pack.samples)) {
      if (!names.has(goldenName(sample, 'light')))
        out.push({
          severity: 'warning',
          file: `samples/${sample}.json`,
          message: `No golden: expected ${goldenName(sample, 'light')} in the golden folder.`,
        });
      for (const theme of THEMES) {
        const name = goldenName(sample, theme);
        if (!names.has(name)) continue;
        used.add(name);
        try {
          const drawn = sceneToSvg(buildDiagramScene(pack, pack.samples[sample]), {
            mode: 'file',
            theme,
          });
          const golden = await readFile(join(dir, name), 'utf8');
          if (drawn !== golden) {
            let at = 0;
            while (at < drawn.length && drawn[at] === golden[at]) at++;
            out.push({
              severity: 'error',
              file: name,
              message: `The ${theme} drawing of samples/${sample}.json differs from the golden: first difference at character ${at} (drawn ${drawn.length} characters, golden ${golden.length}).`,
            });
          }
        } catch (e) {
          out.push({
            severity: 'error',
            file: name,
            message: `samples/${sample}.json cannot be drawn: ${e instanceof Error && 'code' in e ? String((e as { code: unknown }).code) : 'error'}.`,
          });
        }
      }
    }
  }
  for (const n of [...names].sort())
    if (!used.has(n))
      out.push({ severity: 'warning', file: n, message: 'This golden matches no sample.' });
  return out;
}

/**
 * Validate the pack at `path`. Unreadable or refused input is reported as errors, not thrown. With `golden`, a diagram pack's samples are
 * also drawn and compared with the golden SVGs of that folder.
 */
export async function validatePath(
  path: string,
  options: { golden?: string } = {},
): Promise<ValidateReport> {
  const report = (errors: PackIssue[], warnings: PackIssue[] = []) => ({
    path,
    ok: errors.length === 0,
    errors,
    warnings,
  });
  let files: Map<string, Uint8Array>;
  let rename: [string, string] | undefined;
  try {
    const info = await stat(path);
    if (info.isDirectory()) files = await readPackDir(path);
    else {
      const bytes = new Uint8Array(await readFile(path));
      if (bytes[0] === 0x50 && bytes[1] === 0x4b) files = readPackZip(bytes);
      else {
        // A single manifest such as packs/spreads/three-card.yaml: name it by its kind.
        const kind =
          SCHEMA_LINE.exec(new TextDecoder().decode(bytes.subarray(0, 4096)))?.[1] ?? 'pack';
        rename = [`${kind}.yaml`, basename(path)];
        files = new Map([[rename[0], bytes]]);
      }
    }
  } catch (e) {
    if (e instanceof PackReadError) return report(e.issues);
    const reason =
      (e as NodeJS.ErrnoException).code === 'ENOENT'
        ? 'does not exist'
        : `cannot be read (${(e as Error).message})`;
    return report([{ code: 'FILE_MISSING', severity: 'error', message: `\`${path}\` ${reason}.` }]);
  }
  const parsed = parsePack(files);
  const fix = (i: PackIssue) => (rename && i.file === rename[0] ? { ...i, file: rename[1] } : i);
  const out: ValidateReport = report(
    parsed.ok ? [] : parsed.errors.map(fix),
    parsed.warnings.map(fix),
  );
  if (!parsed.ok) return out;
  if (options.golden !== undefined) {
    const golden = await compareGoldens(
      options.golden,
      parsed.packs.filter((p): p is LoadedMethod => p.kind === 'method'),
    );
    if (golden.length > 0) {
      out.golden = golden;
      out.ok = !golden.some((g) => g.severity === 'error');
    }
  }
  const drafts = parsed.packs.flatMap((p) =>
    p.kind === 'guide' && guideDrafts(p).length > 0
      ? [{ guide: `${p.manifest.id}@${p.manifest.version}`, files: guideDrafts(p) }]
      : [],
  );
  return drafts.length > 0 ? { ...out, drafts } : out;
}

const goldens = (r: ValidateReport, severity: GoldenFinding['severity']) =>
  (r.golden ?? []).filter((g) => g.severity === severity).length;

export function exitCode(r: ValidateReport): number {
  const errors = r.errors.length + goldens(r, 'error');
  const warnings = r.warnings.length + goldens(r, 'warning');
  return errors > 0 ? EXIT.errors : warnings > 0 ? EXIT.warnings : EXIT.ok;
}

/** Human-readable report, grouped by file, errors first within each file. */
export function formatReport(r: ValidateReport, color: boolean): string {
  const paint = (format: Parameters<typeof styleText>[0], text: string) =>
    color ? styleText(format, text, { validateStream: false }) : text;
  const found = (r.golden ?? []).map((g) => ({ ...g, code: 'GOLDEN' }));
  const all: (Omit<PackIssue, 'code'> & { code: string })[] = [
    ...r.errors,
    ...found.filter((g) => g.severity === 'error'),
    ...r.warnings,
    ...found.filter((g) => g.severity === 'warning'),
  ];
  const nErrors = r.errors.length + goldens(r, 'error');
  const nWarnings = r.warnings.length + goldens(r, 'warning');
  const byFile = new Map<string, typeof all>();
  for (const i of all)
    byFile.set(i.file ?? '(pack)', [...(byFile.get(i.file ?? '(pack)') ?? []), i]);
  const lines: string[] = [];
  for (const [file, issues] of [...byFile].sort(([a], [b]) => (a < b ? -1 : 1))) {
    lines.push(paint('bold', file));
    issues.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
    for (const i of issues) {
      const where = i.line ? `${i.line}:${i.column ?? 1}` : '';
      const sev = i.severity === 'error' ? paint('red', 'error  ') : paint('yellow', 'warning');
      lines.push(`  ${where.padEnd(7)} ${sev} ${paint('dim', i.code)}  ${i.message}`);
      if (i.pointer) lines.push(`${' '.repeat(18)}${paint('dim', `at ${i.pointer}`)}`);
      if (i.hint) lines.push(`${' '.repeat(18)}${paint('cyan', `hint: ${i.hint}`)}`);
    }
    lines.push('');
  }
  for (const d of r.drafts ?? []) {
    lines.push(paint('bold', `Drafts in ${d.guide} (review.status: draft, not yet signed off)`));
    for (const f of d.files)
      lines.push(
        `  ${f.file.padEnd(24)} ${f.ids.length} ${f.kind}${f.ids.length === 1 ? '' : 's'}: ${f.ids.join(', ')}`,
      );
    lines.push('');
  }
  const count = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const summary = `${count(nErrors, 'error')}, ${count(nWarnings, 'warning')}`;
  lines.push(
    nErrors > 0
      ? paint(
          'red',
          `✗ ${r.path}: ${summary}${r.errors.length > 0 ? '; the pack cannot be installed' : ''}.`,
        )
      : paint('green', `✓ ${r.path}: valid${nWarnings ? ` (${summary})` : ''}.`),
  );
  return `${lines.join('\n')}\n`;
}
