import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deckYaml, meaningsZh } from './deck';
import { promptsYaml } from './prompts';
import { SPREADS, spreadYaml } from './spreads';

// The committed YAML must be exactly what the generator writes: no hand edits, no drift. (Images and
// the English meanings need the download cache and are covered by packages/packs/packs.test.ts.)
const packs = join(__dirname, '..', '..', 'packages', 'packs');
const committed = (rel: string): string => readFileSync(join(packs, rel), 'utf8');

describe('generated packs are up to date', () => {
  it('deck.yaml', () => expect(committed('decks/rws-1909/deck.yaml')).toBe(deckYaml()));
  it('zh-CN meanings', () =>
    expect(committed('decks/rws-1909/meanings/zh-CN.yaml')).toBe(meaningsZh()));
  it('prompts.yaml', () =>
    expect(committed('prompts/default-prompts/prompts.yaml')).toBe(promptsYaml()));
  for (const spread of SPREADS) {
    it(`spread ${spread.id}`, () =>
      expect(committed(`spreads/${spread.id}/spread.yaml`)).toBe(spreadYaml(spread)));
  }
});
