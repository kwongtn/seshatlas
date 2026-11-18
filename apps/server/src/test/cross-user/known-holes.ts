// Known holes: the routes whose matrix recipe is EXPECTED to fail today, and why. The matrix test fails when an entry stops failing
// (so the entry must be removed the day the fix lands) and when it fails in another way than the entry says (a seed bug, a 500).
// Each recipes-<area>.ts file holds its own entries, next to the recipes (disjoint paths for parallel writers).
//   MU.1 to MU.5: docs/handoffs/mu-contracts.md section 2 names the single-user assumption that slice removes.
//   hole:         exploitable by an ordinary second account and NOT explained by section 2: MU.0a must fix it.
import type { RouteKey } from '@seshatlas/core';
import type { FailureKind, Recipes } from './engine.js';

export type Slice = 'MU.1' | 'MU.2' | 'MU.3' | 'MU.4' | 'MU.5' | 'hole';

export interface KnownHole {
  slice: Slice;
  /** Every kind the recipe is expected to fail with (all must occur, and no other). */
  kinds: FailureKind[];
  /** The attacks of the recipe (by index) that are expected to fail; the others must hold. Default: any. */
  attacks?: number[];
  reason: string;
}

export type Holes = Partial<Record<RouteKey, KnownHole>>;

/** What one recipes-<area>.ts file exports. */
export interface Area {
  recipes: Recipes;
  holes: Holes;
}
