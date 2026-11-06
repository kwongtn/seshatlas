import { describe, expect, it } from 'vitest';
import {
  activeMethodPack,
  defaultMethodPack,
  type MethodPackChoice,
  resolveMethodPack,
} from './pack-choice.js';

const p = (
  id: string,
  version = '1.0.0',
  adapter = 'iching',
  enabled = true,
): MethodPackChoice => ({
  id,
  version,
  adapter,
  enabled,
});
// Registry order: id ascending, newest version first within an id.
const packs = [p('aaa/early'), p('iching', '1.1.0'), p('iching', '1.0.0'), p('kwongtn/wilhelm')];

describe('defaultMethodPack', () => {
  it('prefers the pack whose id is the adapter, newest version, even when others sort first', () => {
    expect(defaultMethodPack(packs, 'iching')).toBe(packs[1]);
  });
  it('falls back to the first pack of the adapter, and to nothing', () => {
    expect(defaultMethodPack([p('kwongtn/wilhelm'), p('zzz/other')], 'iching')?.id).toBe(
      'kwongtn/wilhelm',
    );
    expect(defaultMethodPack(packs, 'lenormand')).toBeUndefined();
    expect(defaultMethodPack([p('iching', '1.0.0', 'iching', false)], 'iching')).toBeUndefined();
  });
});

describe('activeMethodPack', () => {
  it('follows the setting per adapter, newest version of that id', () => {
    expect(activeMethodPack(packs, 'iching', { iching: 'kwongtn/wilhelm' })?.id).toBe(
      'kwongtn/wilhelm',
    );
    expect(activeMethodPack(packs, 'iching', { iching: 'iching' })).toBe(packs[1]);
  });
  it('ignores a choice that is not installed, is for another adapter or is disabled', () => {
    expect(activeMethodPack(packs, 'iching', { iching: 'gone/pack' })).toBe(packs[1]);
    expect(
      activeMethodPack([p('x/lenormand-data', '1.0.0', 'lenormand'), ...packs], 'iching', {
        iching: 'x/lenormand-data',
      }),
    ).toBe(packs[1]);
    expect(
      activeMethodPack([p('x/off', '1.0.0', 'iching', false), ...packs], 'iching', {
        iching: 'x/off',
      }),
    ).toBe(packs[1]);
    expect(activeMethodPack(packs, 'iching', null)).toBe(packs[1]);
  });
});

describe('resolveMethodPack', () => {
  const active = { iching: 'kwongtn/wilhelm' };

  it('uses the exact recorded pack whatever is active (switching never changes an old reading)', () => {
    const r = resolveMethodPack(packs, 'iching', { recorded: 'iching@1.0.0', active });
    expect(r).toEqual({ pack: packs[2], recorded: 'iching@1.0.0', substituted: false });
    expect(resolveMethodPack(packs, 'iching', { recorded: 'kwongtn/wilhelm@1.0.0' }).pack).toBe(
      packs[3],
    );
  });

  it('shows a reading with nothing recorded with the default, not the active pack, and no note', () => {
    expect(resolveMethodPack(packs, 'iching', { recorded: null, active })).toEqual({
      pack: packs[1],
      recorded: null,
      substituted: false,
    });
    expect(resolveMethodPack(packs, 'iching').substituted).toBe(false);
  });

  it('a recorded pack that is gone: another version of the same id, else the active pack, with the note', () => {
    const sameId = resolveMethodPack(packs, 'iching', {
      recorded: 'kwongtn/wilhelm@0.9.0',
      active,
    });
    expect(sameId.pack).toBe(packs[3]);
    expect(sameId.substituted).toBe(true);
    const other = resolveMethodPack(packs, 'iching', { recorded: 'gone/pack@1.0.0', active });
    expect(other).toEqual({ pack: packs[3], recorded: 'gone/pack@1.0.0', substituted: true });
    expect(resolveMethodPack(packs, 'iching', { recorded: 'gone/pack@1.0.0' }).pack).toBe(packs[1]);
  });

  it('a pack recorded for another adapter is not exact; with no pack at all the answer is none', () => {
    const lenormand = [p('x/data', '1.0.0', 'lenormand')];
    expect(resolveMethodPack(lenormand, 'iching', { recorded: 'x/data@1.0.0' })).toEqual({
      pack: undefined,
      recorded: 'x/data@1.0.0',
      substituted: true,
    });
  });
});
