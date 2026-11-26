// Which method pack serves a method (ADR-0045). Several packs can share one adapter (the built-in
// `iching` and an imported variant); the person picks the active one per adapter, and a reading
// remembers the pack (id@version) it was saved with. This is the ONE place that decides; the
// server, the bundle, the search text, the mirror and the web all ask it. Pure: no I/O.

/** What the choice needs to know about an installed method pack. */
export interface MethodPackChoice {
  id: string;
  version: string;
  adapter: string;
  enabled: boolean;
}

export interface MethodPackWish {
  /** The `id@version` the reading was saved with; null for a reading saved before packs were recorded. */
  recorded?: string | null | undefined;
  /** The setting `method_packs.active`: adapter -> pack id. */
  active?: Readonly<Record<string, string>> | null | undefined;
}

export interface MethodPackResolution<T> {
  /** The pack whose data to use; undefined when the adapter has no pack installed. */
  pack: T | undefined;
  /** What the reading recorded (null: nothing recorded). */
  recorded: string | null;
  /** The recorded pack is not installed, so `pack` stands in: say so, never relabel silently. */
  substituted: boolean;
}

export const methodPackRef = (p: Pick<MethodPackChoice, 'id' | 'version'>) =>
  `${p.id}@${p.version}`;

const idOfRef = (ref: string) => ref.slice(0, ref.lastIndexOf('@'));

/**
 * The id the built-in pack of an adapter carries when it differs from the adapter (the chart adapters, ADR-0054):
 * an imported pack with an earlier id must never become the default.
 */
export const BUILTIN_PACK_ID: Readonly<Record<string, string>> = {
  ziwei: 'ziwei-default',
  bazi: 'bazi-default',
  mesoamerican: 'mesoamerican-default',
  hebrew: 'hebrew-default',
  'human-design': 'human-design-default',
  vedic: 'vedic-default',
  'feng-shui': 'feng-shui-default',
  numerology: 'numerology-default',
  gematria: 'gematria-default',
  kp: 'kp-default',
  rectification: 'rectification-default',
};

/**
 * The built-in's place: the enabled pack whose id is the adapter (`iching`, `western-astrology`; a replacement of
 * the built-in installs under that id; `BUILTIN_PACK_ID` for the others), else the first enabled pack of the
 * adapter. `packs` come in registry order: id ascending, newest version first within an id.
 */
export function defaultMethodPack<T extends MethodPackChoice>(
  packs: readonly T[],
  adapter: string,
): T | undefined {
  const mine = packs.filter((p) => p.enabled && p.adapter === adapter);
  return mine.find((p) => p.id === (BUILTIN_PACK_ID[adapter] ?? adapter)) ?? mine[0];
}

/** The pack new readings use: the person's choice for the adapter if installed, else the default. */
export function activeMethodPack<T extends MethodPackChoice>(
  packs: readonly T[],
  adapter: string,
  active?: MethodPackWish['active'],
): T | undefined {
  const id = active?.[adapter];
  return (
    (id ? packs.find((p) => p.enabled && p.adapter === adapter && p.id === id) : undefined) ??
    defaultMethodPack(packs, adapter)
  );
}

/**
 * The pack to show a reading with. Recorded and installed: that exact pack. Nothing recorded
 * (saved before packs were recorded): the default, which is what showed it then. Recorded but not
 * installed: the same pack id at another version, else the active pack, with `substituted` set.
 */
export function resolveMethodPack<T extends MethodPackChoice>(
  packs: readonly T[],
  adapter: string,
  wish: MethodPackWish = {},
): MethodPackResolution<T> {
  const recorded = wish.recorded ?? null;
  if (recorded === null)
    return { pack: defaultMethodPack(packs, adapter), recorded, substituted: false };
  const exact = packs.find((p) => p.adapter === adapter && methodPackRef(p) === recorded);
  if (exact) return { pack: exact, recorded, substituted: false };
  const sameId = packs.find(
    (p) => p.enabled && p.adapter === adapter && p.id === idOfRef(recorded),
  );
  return {
    pack: sameId ?? activeMethodPack(packs, adapter, wish.active),
    recorded,
    substituted: true,
  };
}
