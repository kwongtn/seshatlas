import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError, appErrorFromZod, ERRORS, isAppError, Problem, problemType } from './errors.js';

describe('error registry', () => {
  it('uses UPPER_SNAKE codes with error statuses', () => {
    for (const [code, [status, title]] of Object.entries(ERRORS)) {
      expect(code).toMatch(/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/);
      expect(status).toBeGreaterThanOrEqual(400);
      expect(status).toBeLessThan(600);
      expect(title.length).toBeGreaterThan(0);
    }
  });
});

describe('AppError', () => {
  it('serialises to a valid RFC 9457 problem and back', () => {
    const errors = [
      { code: 'POSITION_KEY_REQUIRED', detail: 'x', pointer: '/body/placements/0/position_key' },
    ];
    const e = new AppError('READING_INVALID', { detail: 'Card not in deck', errors });
    const p = e.toProblem();
    expect(Problem.parse(p)).toEqual({
      type: problemType('READING_INVALID'),
      title: ERRORS.READING_INVALID[1],
      status: 422,
      code: 'READING_INVALID',
      detail: 'Card not in deck',
      errors,
    });
    const back = AppError.fromProblem(p);
    expect(isAppError(back)).toBe(true);
    expect([back.code, back.status, back.detail, back.errors]).toEqual([
      'READING_INVALID',
      422,
      'Card not in deck',
      errors,
    ]);
    expect(back.message).toBe('Card not in deck');
  });

  it('defaults the message to the title and omits empty members', () => {
    const p = new AppError('NOT_FOUND').toProblem();
    expect(p).toEqual({
      type: problemType('NOT_FOUND'),
      title: 'Not found.',
      status: 404,
      code: 'NOT_FOUND',
    });
    expect(problemType('AUTH_FAILED')).toBe('https://seshatlas.local/problems/auth-failed');
  });

  it('rejects a problem with an unknown code', () => {
    expect(Problem.safeParse({ type: 'x', title: 'x', status: 400, code: 'NOPE' }).success).toBe(
      false,
    );
  });
});

describe('appErrorFromZod', () => {
  const schema = z.strictObject({
    items: z.array(z.strictObject({ 'a/b': z.number() })),
    name: z.string().refine(() => false, { message: 'bad name', params: { code: 'NAME_TAKEN' } }),
  });

  it('maps issues to pointers and stable codes', () => {
    const r = schema.safeParse({ items: [{ 'a/b': 'x' }], name: 'n', extra: 1 });
    if (r.success) throw new Error('expected failure');
    const e = appErrorFromZod(r.error, 'body');
    expect(e.code).toBe('VALIDATION_FAILED');
    expect(e.status).toBe(422);
    expect(e.errors.map((x) => [x.code, x.pointer])).toEqual(
      expect.arrayContaining([
        ['INVALID_TYPE', '/body/items/0/a~1b'],
        ['UNRECOGNIZED_KEYS', '/body'],
        ['NAME_TAKEN', '/body/name'],
      ]),
    );
  });

  it('reports response mismatches as RESPONSE_INVALID', () => {
    const r = z.object({ id: z.string() }).safeParse({});
    if (r.success) throw new Error('expected failure');
    expect(appErrorFromZod(r.error, 'response').code).toBe('RESPONSE_INVALID');
  });
});
