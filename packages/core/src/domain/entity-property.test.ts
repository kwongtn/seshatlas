// MM.7.1: the `property` facts of an entity (SPEC 5.9, A.10) in the write forms and the stored form.
import { describe, expect, it } from 'vitest';
import type { ZodType } from 'zod';
import { appErrorFromZod } from '../errors.js';
import { CreateEntity, Entity, EntityProperty, PatchEntity } from './entity.js';

const codes = (schema: ZodType, v: unknown) => {
  const r = schema.safeParse(v);
  return r.success ? [] : appErrorFromZod(r.error, 'body').errors.map((e) => e.code);
};

describe('EntityProperty', () => {
  it('takes a facing in [0, 360) and a period 1..9, each optional', () => {
    for (const v of [
      {},
      { facing_degrees: 0 },
      { facing_degrees: 359.99 },
      { period: 1 },
      { period: 9 },
    ])
      expect(EntityProperty.safeParse(v).success).toBe(true);
  });

  it.each([360, 361, -0.001, -1, Number.POSITIVE_INFINITY, Number.NaN, '90', null, true])(
    'refuses a facing of %s with FACING_INVALID',
    (facing) => {
      expect(codes(EntityProperty, { facing_degrees: facing })).toEqual(['FACING_INVALID']);
    },
  );

  it.each([0, 10, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY, '5', null])(
    'refuses a period of %s with PERIOD_INVALID',
    (period) => {
      expect(codes(EntityProperty, { period })).toEqual(['PERIOD_INVALID']);
    },
  );

  it('reports both findings at their own pointers and refuses unknown keys', () => {
    const r = EntityProperty.safeParse({ facing_degrees: 400, period: 12 });
    expect(r.success).toBe(false);
    expect(codes(EntityProperty, { facing_degrees: 400, period: 12 })).toEqual([
      'FACING_INVALID',
      'PERIOD_INVALID',
    ]);
    expect(EntityProperty.safeParse({ floor: 3 }).success).toBe(false);
  });
});

describe('the write forms', () => {
  const base = { type: 'property', name: 'The flat' } as const;

  it('CreateEntity defaults property to null and takes the facts', () => {
    expect(CreateEntity.parse(base).property).toBeNull();
    expect(
      CreateEntity.parse({ ...base, property: { facing_degrees: 123.456, period: 8 } }).property,
    ).toEqual({ facing_degrees: 123.456, period: 8 });
  });

  it('CreateEntity and PatchEntity refuse a bad facing and a bad period with their codes', () => {
    expect(codes(CreateEntity, { ...base, property: { facing_degrees: 360 } })).toEqual([
      'FACING_INVALID',
    ]);
    expect(codes(PatchEntity, { property: { period: 0 } })).toEqual(['PERIOD_INVALID']);
  });

  it('PatchEntity takes property: null (clear) and refuses an unknown key (strict)', () => {
    expect(PatchEntity.parse({ property: null })).toEqual({ property: null });
    expect(PatchEntity.safeParse({ property: { facing_degrees: 90 }, floor: 2 }).success).toBe(
      false,
    );
  });
});

describe('the stored form', () => {
  const entity = {
    schema: 'seshatlas/entity/v1',
    id: '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b',
    name: 'The flat',
  };

  it('keeps the facts on a property entity', () => {
    const e = Entity.parse({
      ...entity,
      type: 'property',
      property: { facing_degrees: 90, period: 9 },
    });
    expect(e.property).toEqual({ facing_degrees: 90, period: 9 });
  });

  it('refuses the facts on any other type with PROPERTY_NOT_ALLOWED, but takes null', () => {
    expect(codes(Entity, { ...entity, type: 'person', property: { period: 9 } })).toEqual([
      'PROPERTY_NOT_ALLOWED',
    ]);
    expect(Entity.safeParse({ ...entity, type: 'person', property: null }).success).toBe(true);
  });
});
