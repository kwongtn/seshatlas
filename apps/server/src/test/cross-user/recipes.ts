// All recipes and all known holes, merged from the per-area files. A route key may appear in one area only.
import type { Recipes } from './engine.js';
import type { Area, Holes } from './known-holes.js';
import { area as account } from './recipes-account.js';
import { area as entities } from './recipes-entities.js';
import { area as mcp } from './recipes-mcp.js';
import { area as me } from './recipes-me-export.js';
import { area as people } from './recipes-people.js';
import { area as professional } from './recipes-professional.js';
import { area as readings } from './recipes-readings.js';
import { area as rectify } from './recipes-rectify.js';
import { area as settings } from './recipes-settings.js';
import { area as transfer } from './recipes-transfer.js';
import { area as transferImport } from './recipes-transfer-import.js';

const areas: Record<string, Area> = {
  readings,
  settings,
  entities,
  professional,
  rectify,
  mcp,
  people,
  account,
  me,
  transfer,
  transferImport,
};

function merge<T extends Recipes | Holes>(pick: (a: Area) => T): T {
  const out: Record<string, unknown> = {};
  for (const [name, a] of Object.entries(areas))
    for (const [k, v] of Object.entries(pick(a))) {
      if (k in out) throw new Error(`${k} is in two recipe files (second: ${name})`);
      out[k] = v;
    }
  return out as T;
}

export const recipes = merge((a) => a.recipes);
export const KNOWN_HOLES = merge((a) => a.holes);
