// Test helpers for the diagram packs (not exported): load an example folder the way the installer does, and draw it.
import { join } from 'node:path';
import { readPackDir } from '../../node.js';
import { parsePack } from '../../packs/pack.js';
import type { LoadedMethod } from '../../packs/types.js';
import type { Scene } from '../scene.js';
import { sceneToSvg } from '../svg.js';
import type { Theme } from '../tones.js';
import { type ParseResult, parseChartDiagram } from './load.js';
import type { DiagramPack } from './types.js';

export const EXAMPLES = join(import.meta.dirname, '../../../../packs/examples/diagram');
export const GOLDEN = join(import.meta.dirname, 'golden');
export const EXAMPLE_NAMES = [
  'maya-numerals',
  'feng-shui-compass',
  'human-design-centres',
] as const;

/** The loaded method pack of an example folder, read through the real pack reader and `parsePack` (so `checkMethod` ran on it). */
export async function loadExampleMethod(name: string): Promise<LoadedMethod> {
  return (await loadExampleResult(name)).method;
}

export async function loadExampleResult(
  name: string,
): Promise<{ method: LoadedMethod; warnings: string[] }> {
  const result = parsePack(await readPackDir(join(EXAMPLES, name)));
  if (!result.ok)
    throw new Error(`refused: ${result.errors.map((e) => `${e.code} ${e.message}`).join('; ')}`);
  const m = result.packs.find((p): p is LoadedMethod => p.kind === 'method');
  if (!m) throw new Error('no method pack');
  return { method: m, warnings: result.warnings.map((w) => `${w.code} ${w.message}`) };
}

export async function loadExample(
  name: string,
): Promise<{ method: LoadedMethod; pack: DiagramPack }> {
  const method = await loadExampleMethod(name);
  const r: ParseResult = parseChartDiagram(method.data);
  if (!r.pack) throw new Error(`refused: ${r.problems.map((p) => p.message).join('; ')}`);
  return { method, pack: r.pack };
}

export const svgOf = (scene: Scene, theme: Theme = 'light'): string =>
  sceneToSvg(scene, { mode: 'file', theme });

/** A pack file map in the form the loader takes, from a diagram document and optional art and samples. */
export function filesOf(
  diagram: unknown,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return { './diagram.yaml': diagram, ...extra };
}
