import { adapterIds } from '../methods/ids.js';
import type { PackLimits } from './files.js';
import type {
  DeckManifest,
  GuideManifest,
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
  | PromptsManifest
  | GuideManifest;

/** Method adapters with code in this build (SPEC §6.6). */
export const BUILTIN_ADAPTERS: readonly string[] = [
  ...adapterIds,
  'ziwei',
  'bazi',
  'western-astrology',
  'mesoamerican',
  'hebrew',
  'human-design',
  'vedic',
  'feng-shui',
  'numerology',
  'gematria',
  'kp',
  // The look of chart pictures (ADR-0075): data only, no calculation.
  'chart-style',
  // Declarative diagram packs (CP, ADR-0134): a template over the closed scene model, art as path data, credits; data only.
  'chart-diagram',
  // Question banks and technique tables of the Reverse engineer section (MRE, ADR-0105): data only.
  'rectification',
  // A person's own declarative rules that flag readings (SPEC §6.6): data only, matched in the browser.
  'rules',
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
