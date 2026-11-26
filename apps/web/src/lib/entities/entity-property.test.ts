// MM.7.1: the property facts in the form drafts and bodies (SPEC 5.9): no default, no prefill, the findings by pointer.
import { AppError } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { changedFields, entityBody, entityDraft, serverFindings } from './entity.js';
import { entityView, TZ } from './test-fixtures.js';

const house = (property: { facing_degrees?: number; period?: number } | null) =>
  entityView({ type: 'property', birth: null, birth_lunar: null, property });

describe('the property draft', () => {
  it('starts empty: nothing is suggested or filled in', () => {
    const d = entityDraft(null, TZ);
    expect([d.facing, d.period]).toEqual([null, '']);
    expect(entityDraft(house(null), TZ)).toMatchObject({ facing: null, period: '' });
  });

  it('shows what is stored', () => {
    expect(entityDraft(house({ facing_degrees: 123.456, period: 8 }), TZ)).toMatchObject({
      facing: 123.456,
      period: '8',
    });
    expect(entityDraft(house({ period: 9 }), TZ)).toMatchObject({ facing: null, period: '9' });
  });
});

describe('the property body', () => {
  const body = (e = house(null), edit: (d: ReturnType<typeof entityDraft>) => void = () => {}) => {
    const d = entityDraft(e, TZ);
    edit(d);
    return entityBody(d, true);
  };

  it('sends the facts typed, only the keys that are set, and null for none', () => {
    expect(body(house(null), (d) => (d.facing = 0)).body.property).toEqual({ facing_degrees: 0 });
    expect(body(house(null), (d) => (d.period = '4')).body.property).toEqual({ period: 4 });
    expect(
      body(house(null), (d) => {
        d.facing = 359.5;
        d.period = '1';
      }).body.property,
    ).toEqual({ facing_degrees: 359.5, period: 1 });
    expect(body().body.property).toBeNull();
  });

  it('refuses a facing outside 0 up to but not including 360, before it is sent', () => {
    for (const bad of [360, 400, -1]) {
      const r = body(house(null), (d) => (d.facing = bad));
      expect(r.errors.get('property/facing_degrees'), String(bad)).toBe(
        'entities.form.facingInvalid',
      );
    }
    expect(body(house(null), (d) => (d.facing = 0)).errors.has('property/facing_degrees')).toBe(
      false,
    );
  });

  it('leaves the key out for another type, so an old body is unchanged', () => {
    expect(entityBody(entityDraft(null, TZ), false).body).not.toHaveProperty('property');
  });

  it('clears the stored facts, in the same patch, when the type moves away from property', () => {
    const e = house({ facing_degrees: 90, period: 7 });
    const before = entityBody(entityDraft(e, TZ), true).body;
    const d = entityDraft(e, TZ);
    d.type = 'project';
    expect(changedFields(entityBody(d, true).body, before)).toEqual({
      type: 'project',
      property: null,
    });
    // a stored property entity that is not touched sends nothing
    expect(changedFields(entityBody(entityDraft(e, TZ), true).body, before)).toEqual({});
  });
});

describe('the server findings', () => {
  const found = (code: string, pointer: string) =>
    serverFindings(new AppError('VALIDATION_FAILED', { errors: [{ code, detail: 'x', pointer }] }));

  it('puts FACING_INVALID and PERIOD_INVALID at their fields, in the UI’s words', () => {
    expect(
      found('FACING_INVALID', '/body/property/facing_degrees').get('property/facing_degrees'),
    ).toBe('Use a number from 0 up to but not including 360.');
    expect(found('PERIOD_INVALID', '/body/property/period').get('property/period')).toBe(
      'Use a whole number from 1 to 9.',
    );
  });

  it('says PROPERTY_NOT_ALLOWED at the type', () => {
    expect(serverFindings(new AppError('PROPERTY_NOT_ALLOWED')).get('type')).toMatch(
      /type Property/,
    );
  });
});
