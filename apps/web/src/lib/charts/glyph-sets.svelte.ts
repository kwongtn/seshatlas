// The glyph sets of the Mesoamerican tab (the pictures beside the Maya day signs): which set the setting
// `charts.mesoamerican.glyph_set` chooses, where its picture of a glyph key lives, and the one list of the person's own sets
// (`GET /api/glyph-sets`, read once per page and shared). A picture is decoration beside the sign's name (P2: no text says what it
// means). The built-in set is a static file of this web build and has no route; a person's own set comes from the server.
import {
  BUILTIN_GLYPH_SET_ID,
  GLYPH_SET_ID_RE,
  GLYPH_SET_NONE,
  type GlyphSetView,
} from '@seshatlas/core';
import { apiUrl, call } from '../api/client.svelte.js';
import { settings } from '../settings.svelte.js';

/**
 * What the page says about the built-in set. `apps/web/static/glyphs/mesoamerican-daysign/set.yaml` is the source of these
 * strings; `glyph-sets.test.ts` holds the two equal, so the credit line cannot drift from the manifest that ships with the files.
 */
export const BUILTIN_GLYPH_SET = Object.freeze({
  id: BUILTIN_GLYPH_SET_ID,
  name: 'Maya day signs (Wikimedia Commons, public domain)',
  licence: 'Public domain',
  attribution: 'Drawings by Ekwoman on Wikimedia Commons.',
  monochrome: true,
});

/** One chosen set, ready to draw: its credit, whether the art is one colour (so dark mode may invert it) and the address of a key's picture. */
export interface GlyphChoice {
  id: string;
  name: string;
  licence: string;
  attribution: string | null;
  monochrome: boolean;
  /** The address of the picture of a glyph key, or null for a key that is not a plain key (a pack's label is untrusted text). */
  src(key: string): string | null;
}

/**
 * The set a stored setting chooses. `null` or absent: the built-in set; `none`: no pictures; any other value: the id of a set the
 * server lists. An id the list does not hold (removed, invalid, or not read yet) chooses nothing, silently.
 */
export function glyphChoice(
  setting: string | null | undefined,
  list: readonly GlyphSetView[] | null,
): GlyphChoice | null {
  if (setting === GLYPH_SET_NONE) return null;
  if (setting == null) {
    const b = BUILTIN_GLYPH_SET;
    return {
      ...b,
      src: (key) => (GLYPH_SET_ID_RE.test(key) ? `/glyphs/${b.id}/${key}.svg` : null),
    };
  }
  const own = list?.find((s) => s.id === setting);
  if (!own) return null;
  return {
    id: own.id,
    name: own.name,
    licence: own.licence,
    attribution: own.attribution,
    monochrome: own.monochrome,
    src: (key) =>
      GLYPH_SET_ID_RE.test(key)
        ? apiUrl('GET /api/glyph-sets/:set/:key', { params: { set: own.id, key } })
        : null,
  };
}

/** The raw setting: a set id, `none`, or nothing. */
const setting = (): string | null | undefined => settings.current?.charts?.mesoamerican?.glyph_set;

/**
 * The set the person's settings choose now, or null. Until the settings are read it is null too: a set drawn first and then
 * taken away (or swapped) would flash the wrong pictures.
 */
export function activeGlyphChoice(): GlyphChoice | null {
  return settings.current ? glyphChoice(setting(), glyphSets.items) : null;
}

/** True while the setting names one of the person's own sets and the list that proves it exists has not been read. */
export function glyphListWanted(): boolean {
  const s = setting();
  return typeof s === 'string' && s !== GLYPH_SET_NONE && glyphSets.items === null;
}

let items = $state.raw<readonly GlyphSetView[] | null>(null);
let pending: Promise<readonly GlyphSetView[]> | null = null;

/** The person's own sets (not the built-in one), read once and shared by the tab and the settings form. */
export const glyphSets = {
  /** Null until a read succeeds; a failed read is not remembered. */
  get items(): readonly GlyphSetView[] | null {
    return items;
  },
  /** Reads the list once; `force` asks again (the settings form does, since a set may have been added to the folder meanwhile). */
  load(force = false): Promise<readonly GlyphSetView[]> {
    if (items && !force) return Promise.resolve(items);
    pending ??= call('GET /api/glyph-sets')
      .then((r) => {
        items = r.items;
        return r.items;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  },
  /** Tests (and a change of account): forget what was read. */
  reset() {
    items = null;
    pending = null;
  },
};
