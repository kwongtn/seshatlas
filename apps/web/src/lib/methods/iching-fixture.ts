// The real I Ching tables of the built-in pack, for component tests (like test/fixtures.ts does for decks).
import { mergeMethodData, parseSafeYaml } from '@seshatlas/core';
import hexagramsYaml from '../../../../../packages/packs/methods/iching/hexagrams.yaml?raw';
import trigramsYaml from '../../../../../packages/packs/methods/iching/trigrams.yaml?raw';

function load(text: string, file: string): unknown {
  const r = parseSafeYaml(text, file);
  if (!r.ok) throw new Error(`${file}: ${r.issues.map((i) => i.message).join('; ')}`);
  return r.value;
}

/** What `GET /api/methods/iching/data` returns as `data`. */
export const ichingData: Record<string, unknown> = {
  ...mergeMethodData({
    './hexagrams.yaml': load(hexagramsYaml, 'hexagrams.yaml'),
    './trigrams.yaml': load(trigramsYaml, 'trigrams.yaml'),
  }),
};
