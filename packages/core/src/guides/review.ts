// What a guide says about its own review state (SPEC §6.10, "Review"): counts for the Packs list and the drafts
// that `seshatctl pack validate` lists for the owner's sign-off. Pure.
import type { LoadedGuide } from '../packs/types.js';

export interface ReviewCounts {
  /** Terms and entries (every locale file) with `review.status: draft`. */
  draft: number;
  reviewed: number;
  /** No `review` at all: shown without a badge. */
  unmarked: number;
}

export interface GuideDraft {
  /** Path inside the guide's directory, e.g. `terms/en.yaml`. */
  file: string;
  kind: 'term' | 'entry';
  /** Term ids or entry ids with status `draft` in that file. */
  ids: string[];
}

type Content = Pick<LoadedGuide, 'terms' | 'background'>;

const items = (g: Content) => [
  ...g.terms.map((f) => ({
    file: `terms/${f.locale}.yaml`,
    kind: 'term' as const,
    list: Object.entries(f.terms).map(([id, t]) => ({ id, review: t.review })),
  })),
  ...g.background.map((f) => ({
    file: `background/${f.locale}.yaml`,
    kind: 'entry' as const,
    list: f.entries.map((e) => ({ id: e.id, review: e.review })),
  })),
];

export function guideReviewCounts(g: Content): ReviewCounts {
  const out: ReviewCounts = { draft: 0, reviewed: 0, unmarked: 0 };
  for (const { list } of items(g))
    for (const { review } of list) out[review ? review.status : 'unmarked'] += 1;
  return out;
}

export function guideDrafts(g: Content): GuideDraft[] {
  return items(g)
    .map(({ file, kind, list }) => ({
      file,
      kind,
      ids: list.filter((x) => x.review?.status === 'draft').map((x) => x.id),
    }))
    .filter((d) => d.ids.length > 0);
}
