// `seshatctl pack validate`: read a pack (directory, .zip, or one manifest file), validate it, and
// report grouped by file. Exit codes follow SPEC §6.8: 0 ok, 1 warnings only, 2 errors.
import { readFile, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { styleText } from 'node:util';
import {
  type GuideDraft,
  guideDrafts,
  type PackIssue,
  PackReadError,
  parsePack,
} from '@seshatlas/core';
import { readPackDir, readPackZip } from '@seshatlas/core/node';

export const EXIT = { ok: 0, warnings: 1, errors: 2 } as const;

export interface ValidateReport {
  path: string;
  ok: boolean;
  errors: PackIssue[];
  warnings: PackIssue[];
  /** Guide packs: the terms and entries with `review.status: draft`, for the owner's sign-off. Never changes the exit code. */
  drafts?: { guide: string; files: GuideDraft[] }[];
}

const SCHEMA_LINE =
  /^schema:\s*["']?seshatlas\/(deck|overlay|spread|method|prompts|guide|pack)\/v\d+/m;

/** Validate the pack at `path`. Unreadable or refused input is reported as errors, not thrown. */
export async function validatePath(path: string): Promise<ValidateReport> {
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
  const out = report(parsed.ok ? [] : parsed.errors.map(fix), parsed.warnings.map(fix));
  if (!parsed.ok) return out;
  const drafts = parsed.packs.flatMap((p) =>
    p.kind === 'guide' && guideDrafts(p).length > 0
      ? [{ guide: `${p.manifest.id}@${p.manifest.version}`, files: guideDrafts(p) }]
      : [],
  );
  return drafts.length > 0 ? { ...out, drafts } : out;
}

export function exitCode(r: ValidateReport): number {
  return r.errors.length > 0 ? EXIT.errors : r.warnings.length > 0 ? EXIT.warnings : EXIT.ok;
}

/** Human-readable report, grouped by file, errors first within each file. */
export function formatReport(r: ValidateReport, color: boolean): string {
  const paint = (format: Parameters<typeof styleText>[0], text: string) =>
    color ? styleText(format, text, { validateStream: false }) : text;
  const all = [...r.errors, ...r.warnings];
  const byFile = new Map<string, PackIssue[]>();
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
  const summary = `${count(r.errors.length, 'error')}, ${count(r.warnings.length, 'warning')}`;
  lines.push(
    r.errors.length > 0
      ? paint('red', `✗ ${r.path}: ${summary}; the pack cannot be installed.`)
      : paint('green', `✓ ${r.path}: valid${r.warnings.length ? ` (${summary})` : ''}.`),
  );
  return `${lines.join('\n')}\n`;
}
