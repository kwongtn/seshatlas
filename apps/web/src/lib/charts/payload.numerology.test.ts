// `numerologyPayload` and `gematriaPayload` (MM.3c): a stored chart is data, so the shapes the providers write are checked before the tabs
// read them.
import { describe, expect, it } from 'vitest';
import { gematriaPayload, numerologyPayload } from './payload.js';
import {
  gematriaPayloadFixture,
  numerologyBirthOnlyPayloadFixture,
  numerologyChaldeanPayloadFixture,
  numerologyDebtPayloadFixture,
  numerologyPayloadFixture,
  numerologySpellingOnlyPayloadFixture,
} from './test-fixtures.js';

const base = () =>
  JSON.parse(JSON.stringify(numerologyPayloadFixture())) as Record<string, unknown>;
const set = (k: string, v: unknown) => ({ ...base(), [k]: v });
const options = (over: Record<string, unknown>) =>
  set('options', { ...(base().options as object), ...over });
const unavailable = (reason: string) => ({ status: 'unavailable', reason });

describe('numerologyPayload', () => {
  it('reads the payloads the provider writes (computed, not a published value), also as JSON', () => {
    for (const p of [
      numerologyPayloadFixture(),
      numerologyDebtPayloadFixture(),
      numerologyBirthOnlyPayloadFixture(),
      numerologySpellingOnlyPayloadFixture(),
      numerologyChaldeanPayloadFixture(),
    ]) {
      expect(numerologyPayload(p)).toEqual(p);
      expect(numerologyPayload(JSON.parse(JSON.stringify(p)))).toEqual(p);
    }
  });

  it('reads a part that is unavailable for any reason, and a payload with no labels', () => {
    expect(
      numerologyPayload({
        ...base(),
        life_path: unavailable('a_reason_of_a_later_version'),
        karmic_debt: unavailable('spelling_required'),
        pinnacles: unavailable('birth_required'),
        labels: undefined,
      }),
    ).not.toBeNull();
  });

  it.each([
    ['null', null],
    ['a number', 5],
    ['an empty object', {}],
    ['no life path', set('life_path', undefined)],
    ['a life path whose number is a string', set('life_path', { number: '7', compound: 34 })],
    ['a life path with no compound', set('life_path', { number: 7 })],
    [
      'an expression that is unavailable with no reason',
      set('expression', { status: 'unavailable' }),
    ],
    ['a karmic debt that is not a list', set('karmic_debt', 'none')],
    ['a karmic debt row with no number', set('karmic_debt', [{ from: 'birthday' }])],
    ['lessons that are strings', set('karmic_lessons', ['7'])],
    ['pinnacles with a missing age', set('pinnacles', [{ number: 3, compound: 12, first_age: 0 }])],
    [
      'pinnacles with a last age that is a string',
      set('pinnacles', [{ number: 3, compound: 12, first_age: 0, last_age: '29' }]),
    ],
    ['challenges that are not numbers', set('challenges', [1, 'x'])],
    ['bridges that are not rows', set('bridges', [1])],
    ['a bridge between three', set('bridges', [{ between: ['a', 'b', 'c'], number: 1 }])],
    [
      'a bridge with neither a number nor a reason',
      set('bridges', [{ between: ['life_path', 'expression'] }]),
    ],
    ['no options', set('options', undefined)],
    ['a y rule this version does not know', options({ y_rule: 'both' })],
    ['a life path method this version does not know', options({ life_path_method: 'guess' })],
    ['no master list', options({ master_list: undefined })],
    ['no list of the numbers the cycles keep', options({ cycle_master_list: undefined })],
    ['no pack', set('pack', undefined)],
    ['a pack with no hash', set('pack', { pack: null, school: 'pythagorean' })],
    ['no library', set('library', undefined)],
  ] as const)('refuses %s', (_name, bad) => {
    expect(numerologyPayload(bad)).toBeNull();
  });
});

describe('gematriaPayload', () => {
  const g = () => JSON.parse(JSON.stringify(gematriaPayloadFixture())) as Record<string, unknown>;

  it('reads the payload the provider writes (computed, not a published value), also as JSON, and one with no labels', () => {
    expect(gematriaPayload(gematriaPayloadFixture())).toEqual(gematriaPayloadFixture());
    expect(gematriaPayload(JSON.parse(JSON.stringify(gematriaPayloadFixture())))).not.toBeNull();
    expect(gematriaPayload({ ...g(), labels: undefined })).not.toBeNull();
  });

  it.each([
    ['null', null],
    ['no values', { ...g(), values: undefined }],
    ['a value that is a string', { ...g(), values: { standard: '376' } }],
    ['no options', { ...g(), options: undefined }],
    ['no pack', { ...g(), pack: undefined }],
    ['no library', { ...g(), library: undefined }],
  ] as const)('refuses %s', (_name, bad) => {
    expect(gematriaPayload(bad)).toBeNull();
  });
});
