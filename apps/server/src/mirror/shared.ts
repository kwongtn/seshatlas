// Which installed packs the plain-file mirror may copy (SPEC 14.3 "Packs that are not shared", ADR-0135). Pure: no database, no files.
// A pack is not shared when it is a deck whose `export_policy.share_pack` is false, or a diagram pack (method pack, adapter
// `chart-diagram`) whose `share_pack` is false or any of whose credits has `use: personal`. Every other pack is shared, whatever its policy.
import type { LoadedPack } from '@seshatlas/core';
import {
  type Credit,
  type DiagramParseOptions,
  diagramShareable,
  parseChartDiagram,
} from '@seshatlas/core/chartviz';

/** The stub's name inside the pack's folder in the mirror. */
export const NOT_SHARED_FILE = 'NOT-SHARED.yaml';

/**
 * Why a pack is left out. `share_pack` and `personal_use` are SPEC 14.3's two. `unreadable` is ours: a diagram pack that no longer parses
 * clean has credits that cannot be read, so it fails closed (not shared) and the stub says that it could not be read.
 */
export type NotSharedReason = 'share_pack' | 'personal_use' | 'unreadable';

/** The document `NOT-SHARED.yaml` holds, and nothing else of the pack. */
export interface NotSharedStub {
  ref: string;
  kind: 'deck' | 'method';
  reason: NotSharedReason;
  /** A diagram pack's credits (empty when it was unreadable). */
  credits?: Credit[];
  /** A deck's manifest fields. */
  license?: unknown;
  publisher?: string;
  authors?: string[];
}

export type PackShare = { shared: true } | { shared: false; stub: NotSharedStub };

/** `export_policy.share_pack` is read from any manifest (the method schema has no such key today, so for a diagram pack it is unset). */
const sharePackOff = (manifest: unknown): boolean =>
  (manifest as { export_policy?: { share_pack?: unknown } }).export_policy?.share_pack === false;

/** `options` are the loader's (the server passes `outlineMissing`, as `diagrams/installed.ts` does, so a pack is judged the same way). */
export function packIsShared(
  ref: string,
  loaded: LoadedPack,
  options: DiagramParseOptions = {},
): PackShare {
  if (loaded.kind === 'deck') {
    if (!sharePackOff(loaded.manifest)) return { shared: true };
    const { license, publisher, authors } = loaded.manifest;
    return {
      shared: false,
      stub: {
        ref,
        kind: 'deck',
        reason: 'share_pack',
        license,
        ...(publisher !== undefined && { publisher }),
        ...(authors !== undefined && { authors }),
      },
    };
  }
  if (loaded.kind !== 'method' || loaded.manifest.adapter !== 'chart-diagram')
    return { shared: true };
  const { pack } = parseChartDiagram(loaded.data, { ...options, packId: loaded.manifest.id });
  const credits = pack?.credits ?? [];
  const reason: NotSharedReason | undefined = sharePackOff(loaded.manifest)
    ? 'share_pack'
    : !pack
      ? 'unreadable'
      : diagramShareable(credits)
        ? undefined
        : 'personal_use';
  return reason === undefined
    ? { shared: true }
    : { shared: false, stub: { ref, kind: 'method', reason, credits } };
}
