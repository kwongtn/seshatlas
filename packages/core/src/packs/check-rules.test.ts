// The `rules` adapter (SPEC §6.6): data only, registered like `chart-diagram`; a bad pack is refused with its own findings.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readPackDir } from '../node.js';
import { rulesOf } from '../rules/index.js';
import { BUILTIN_ADAPTERS } from './context.js';
import { parsePack, validatePack } from './pack.js';

const fixtures = join(import.meta.dirname, '../../../../fixtures/packs');
const load = (dir: string) => readPackDir(join(fixtures, dir));
const messages = async (dir: string) => validatePack(await load(dir)).errors.map((e) => e.message);

describe('the rules adapter', () => {
  it('is registered once', () => {
    expect(BUILTIN_ADAPTERS.filter((a) => a === 'rules')).toHaveLength(1);
  });
  it('parses the example pack and reads its rules back', async () => {
    const r = parsePack(await load('valid/rules-example'));
    expect(r.ok && r.warnings).toEqual([]);
    const pack = r.ok ? r.packs[0] : undefined;
    expect(pack?.kind === 'method' && rulesOf(pack.data).map((x) => x.id)).toEqual([
      'career-nuclear-64-line-3',
      'example-two',
      'example-three',
      'example-four',
    ]);
  });
  it('refuses another input_kind, an empty rules list and a pack with no rules file', async () => {
    const files = await load('valid/rules-example');
    const manifest = new TextDecoder().decode(files.get('method.yaml'));
    files.set(
      'method.yaml',
      new TextEncoder().encode(manifest.replace('input_kind: none', 'input_kind: questionnaire')),
    );
    expect(validatePack(files).errors.map((e) => e.message)).toEqual([
      'A rules pack has `input_kind: none`.',
    ]);
    expect(await messages('invalid/rules-empty')).toEqual([
      'A rules file needs at least one rule.',
    ]);
    expect(await messages('invalid/rules-no-file')).toEqual([
      'A rules pack needs a data file with `method: rules`.',
    ]);
  });
  it('refuses an unknown key and names it', async () => {
    const files = await load('valid/rules-example');
    const text = new TextDecoder().decode(files.get('rules.yaml'));
    files.set('rules.yaml', new TextEncoder().encode(text.replace('nuclear: 64', 'nuclaer: 64')));
    const errors = validatePack(files).errors;
    expect(errors.map((e) => e.code)).toEqual(['SCHEMA']);
    expect(errors[0]?.message).toContain('nuclaer');
  });
});
