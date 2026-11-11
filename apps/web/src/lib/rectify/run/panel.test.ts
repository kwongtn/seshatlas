import type { Unavailable } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { browserCouldTry, failureKey, leftIn, mergeUnavailable } from './panel.js';

describe('leftIn', () => {
  it('counts whole seconds up to 90 s, minutes up to 90 min, then hours, and never less than 1', () => {
    expect(leftIn(0)).toEqual({ unit: 'seconds', n: 1 });
    expect(leftIn(1)).toEqual({ unit: 'seconds', n: 1 });
    expect(leftIn(1001)).toEqual({ unit: 'seconds', n: 2 });
    expect(leftIn(89_999)).toEqual({ unit: 'seconds', n: 90 });
    expect(leftIn(90_000)).toEqual({ unit: 'minutes', n: 2 });
    expect(leftIn(30 * 60_000)).toEqual({ unit: 'minutes', n: 30 });
    expect(leftIn(90 * 60_000)).toEqual({ unit: 'hours', n: 2 });
  });
});

describe('failureKey', () => {
  it('words each runner code and each finding the server gives', () => {
    expect(failureKey({ code: 'WORKER_LOST' })).toBe('rectify.run.fail.WORKER_LOST');
    expect(failureKey({ code: 'TIME_BUDGET' })).toBe('rectify.run.fail.TIME_BUDGET');
    expect(failureKey({ code: 'MEMORY' })).toBe('rectify.run.fail.MEMORY');
    expect(failureKey({ code: 'COMPUTE_TOO_LARGE' })).toBe('rectify.run.fail.COMPUTE_TOO_LARGE');
    expect(failureKey({ code: 'COMPUTE_DISABLED', detail: 'OPERATOR_DISABLED' })).toBe(
      'rectify.run.fail.disabledOperator',
    );
    expect(failureKey({ code: 'COMPUTE_DISABLED', detail: 'PERSON_DISABLED' })).toBe(
      'rectify.run.fail.disabledPerson',
    );
    expect(failureKey({ code: 'COMPUTE_BUSY', detail: 'PER_USER_CONCURRENT' })).toBe(
      'rectify.run.fail.busyConcurrent',
    );
    expect(failureKey({ code: 'COMPUTE_BUSY', detail: 'JOBS_PER_DAY' })).toBe(
      'rectify.run.fail.busyDaily',
    );
    expect(failureKey({ code: 'COMPUTE_BUSY' })).toBe('rectify.run.fail.COMPUTE_BUSY');
  });

  it('a code it does not know reads as an internal failure, never as nothing', () => {
    expect(failureKey({ code: 'SOMETHING_NEW' })).toBe('rectify.run.fail.INTERNAL');
    expect(failureKey({ code: 'CANCELLED' })).toBe('rectify.run.fail.INTERNAL');
  });

  it('only a failure on the server offers the browser', () => {
    expect(browserCouldTry({ runner: 'server' })).toBe(true);
    expect(browserCouldTry({ runner: 'browser-worker' })).toBe(false);
  });
});

describe('mergeUnavailable', () => {
  const swiss: Unavailable = {
    what: 'technique',
    id: 't1',
    requires: 'ephemeris.swiss',
    reason: 'server_disabled_by_operator',
  };
  const generic: Unavailable = { ...swiss, reason: 'no_runner_provides' };
  const other: Unavailable = {
    what: 'question',
    id: 'q1',
    requires: 'kernel.sun',
    reason: 'no_runner_provides',
  };

  it('prefers the chooser’s plain reason to the engine’s generic one for the same part', () => {
    expect(mergeUnavailable([swiss], [generic])).toEqual([swiss]);
  });

  it('keeps an engine row the chooser did not list, after the chooser’s rows', () => {
    expect(mergeUnavailable([swiss], [generic, other])).toEqual([swiss, other]);
    expect(mergeUnavailable([], [other])).toEqual([other]);
    expect(mergeUnavailable([], [])).toEqual([]);
  });

  it('a question and a technique with the same id are two parts', () => {
    const q: Unavailable = { ...swiss, what: 'question' };
    expect(mergeUnavailable([swiss], [q])).toEqual([swiss, q]);
  });
});
