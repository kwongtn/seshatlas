import { adapterIds } from '../methods/ids.js';
import type { PackLimits } from './files.js';
import type {
  DeckManifest,
  MethodManifest,
  OverlayManifest,
  PromptsManifest,
  SpreadManifest,
} from './types.js';

export type PackManifest =
  | DeckManifest
  | OverlayManifest
  | SpreadManifest
  | MethodManifest
  | PromptsManifest;

/** Method adapters with code in this build (SPEC §6.6). */
export const BUILTIN_ADAPTERS: readonly string[] = [
  ...adapterIds,
  'ziwei',
  'bazi',
  'western-astrology',
];

export interface PackContext {
  /**
   * Manifests of the installed packs. When given, `requires`, overlay targets and overlay card keys
   * are checked against them (plus the packs in the same file map). When omitted, only packs in
   * the same file map are known and checks that need the installation are skipped.
   */
  installed?: readonly PackManifest[];
  /** Registered method adapters (default BUILTIN_ADAPTERS). */
  adapters?: readonly string[];
  limits?: Partial<PackLimits>;
}
