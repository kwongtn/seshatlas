// The review of a diagram pack before it is installed (CP-3, ADR-0134 item 6) and the gate the import goes through. One function builds
// the review (`reviewLoaded`) for the validate route and for the import, so what the administrator is shown is what the server checks
// again: nothing the client says is believed. A finding carries a code, a file and a fixed sentence, never a payload.
import {
  AppError,
  type DiagramImportReview,
  type LoadedMethod,
  type LoadedPack,
  type PackIssue,
  parsePack,
} from '@seshatlas/core';
import {
  type Credit,
  DIAGRAM_RESPONSIBILITY_KEY,
  diagramImportReview,
} from '@seshatlas/core/chartviz';
import type { AppContext } from '../context.js';
import { diagramHasGuide, diagramOutlineMissing } from './installed.js';

export const isDiagramPack = (p: LoadedPack): p is LoadedMethod =>
  p.kind === 'method' && p.manifest.adapter === 'chart-diagram';

const problemOf = (i: Pick<PackIssue, 'file' | 'message'>) => ({
  code: 'SCHEMA' as const,
  file: (i.file ?? '').slice(0, 300),
  message: i.message.slice(0, 600),
});

/** Whether a `method.yaml` of the zip names the adapter `chart-diagram`: a choice of screen only (the gate of the import does not use it). */
const namesDiagramAdapter = (files: Map<string, Uint8Array>): boolean => {
  for (const [name, bytes] of files)
    if (/(?:^|\/)method\.ya?ml$/.test(name) && bytes.length < 64 * 1024)
      if (/^adapter:\s*["']?chart-diagram["']?\s*(?:#.*)?$/m.test(new TextDecoder().decode(bytes)))
        return true;
  return false;
};

/** A pack that is refused: its findings and nothing else of it. */
export function refusedReview(
  problems: readonly Pick<PackIssue, 'file' | 'message'>[],
  id = 'unnamed',
  diagram = true,
): DiagramImportReview {
  return {
    ok: false,
    id,
    diagram,
    problems: problems.slice(0, 200).map(problemOf),
    warnings: [],
    summary: null,
    responsibility: DIAGRAM_RESPONSIBILITY_KEY,
    needs_ack: true,
  };
}

/** The review of one parsed diagram pack: the loader's check again, the summary, and the P2 lint of its strings as warnings. */
export function reviewLoaded(app: AppContext, p: LoadedMethod): DiagramImportReview {
  return diagramImportReview(p.data, {
    packId: p.manifest.id,
    version: p.manifest.version,
    hasGuide: diagramHasGuide(app, p.manifest.id),
    outlineMissing: diagramOutlineMissing(),
  });
}

/** The review of a pack zip's files: the pack reader's checks, then the diagram loader's. Writes nothing; a refused zip is a review. */
export function reviewFiles(app: AppContext, files: Map<string, Uint8Array>): DiagramImportReview {
  const parsed = parsePack(files, { installed: app.packs.manifests() });
  // A zip that does not read is a diagram pack's problem only when its manifest says so: otherwise the ordinary import flow shows its report.
  if (!parsed.ok) return refusedReview(parsed.errors, 'unnamed', namesDiagramAdapter(files));
  const [only] = parsed.packs;
  if (parsed.packs.length !== 1 || !only || !isDiagramPack(only))
    return refusedReview(
      [{ message: 'The zip is not one diagram pack (a method pack with adapter chart-diagram).' }],
      'unnamed',
      false,
    );
  return reviewLoaded(app, only);
}

/**
 * The gate of `POST /api/packs/import` for the diagram packs of a zip: the acknowledgement is required, a rename is refused (the kind id
 * carries the pack id), and the review is built again here and must be clean. Returns the credits of each pack, for the audit event.
 */
export function diagramGate(
  app: AppContext,
  packs: readonly LoadedMethod[],
  opts: { ack: boolean | undefined; rename: boolean },
): Map<string, readonly Credit[]> {
  if (packs.length === 0) return new Map();
  if (!opts.ack)
    throw new AppError('DIAGRAM_ACK_REQUIRED', {
      errors: [
        {
          code: 'DIAGRAM_ACK_REQUIRED',
          detail: DIAGRAM_RESPONSIBILITY_KEY,
          pointer: '/body/ack',
        },
      ],
    });
  const credits = new Map<string, readonly Credit[]>();
  for (const p of packs) {
    const id = p.manifest.id;
    if (opts.rename && app.packs.all().some((r) => r.pack_id === id))
      throw new AppError('VALIDATION_FAILED', {
        errors: [
          {
            code: 'DIAGRAM_PACK_RENAME',
            detail:
              'A diagram pack cannot be imported under another id: the id is part of the kind id of its pictures.',
            pointer: '/body/on_conflict',
          },
        ],
      });
    const review = reviewLoaded(app, p);
    if (!review.ok || !review.summary)
      throw new AppError('PACK_INVALID', {
        errors: review.problems.map((q) => ({ code: q.code, detail: q.message, file: q.file })),
      });
    credits.set(id, review.summary.credits);
  }
  return credits;
}
