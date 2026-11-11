import type { EntityBirth, Place } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { adoptPlan, placeLine } from './adopt.js';

const WINDOW = { start: Date.UTC(1982, 0, 1, 1, 0), end: Date.UTC(1982, 0, 1, 3, 0) };
const AT = Date.UTC(1982, 0, 1, 2, 0);
const KL: Place = {
  id: 'p1',
  name: 'Kuala Lumpur',
  lat: 3.139,
  lon: 101.6869,
  tz: 'Asia/Kuala_Lumpur',
};
const base = {
  caseId: 'c1',
  window: WINDOW,
  at: AT,
  previous: null,
  place: KL,
  writeTz: false,
  writeLocation: false,
  ownerTz: 'Asia/Shanghai',
  date: '2026-11-12',
};
const prior: EntityBirth = {
  datetime: '1982-01-01T09:30:00+08:00',
  tz: 'Asia/Singapore',
  time_known: 'approximate',
  calendar: 'solar',
  location: { name: 'Singapore', lat: 1.35, lon: 103.82 },
};

describe('adoptPlan', () => {
  it('uses the owner’s zone when the person has no birth data and no zone is ticked', () => {
    const p = adoptPlan(base);
    expect(p).toMatchObject({
      tz: 'Asia/Shanghai',
      tzFrom: 'owner',
      location: null,
      locationFrom: 'none',
      datetime: '1982-01-01T10:00:00+08:00',
    });
  });

  it('keeps the person’s zone and place unless they are ticked', () => {
    const p = adoptPlan({ ...base, previous: prior });
    expect(p).toMatchObject({ tz: 'Asia/Singapore', tzFrom: 'kept', locationFrom: 'kept' });
    expect(p.location).toEqual(prior.location);
  });

  it('writes the zone and the place of the case only when ticked', () => {
    const p = adoptPlan({ ...base, previous: prior, writeTz: true, writeLocation: true });
    expect(p).toMatchObject({ tz: 'Asia/Kuala_Lumpur', tzFrom: 'place', locationFrom: 'place' });
    expect(p.location).toEqual({ name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 });
    expect(p.datetime).toBe('1982-01-01T10:00:00+08:00');
  });

  it('leaves out a name the place does not have, and ignores a tick without a place', () => {
    const unnamed: Place = { id: 'p2', lat: 1, lon: 2, tz: 'UTC' };
    expect(adoptPlan({ ...base, place: unnamed, writeLocation: true }).location).toEqual({
      lat: 1,
      lon: 2,
    });
    expect(adoptPlan({ ...base, place: null, writeTz: true, writeLocation: true })).toMatchObject({
      tz: 'Asia/Shanghai',
      locationFrom: 'none',
    });
  });

  it('has no instant until the time is complete and the zone is known', () => {
    expect(adoptPlan({ ...base, at: null }).datetime).toBeNull();
    expect(adoptPlan({ ...base, ownerTz: null }).tz).toBeNull();
    expect(adoptPlan({ ...base, ownerTz: null }).datetime).toBeNull();
  });

  it('names the case, the window in epoch ms and the date in the source', () => {
    expect(adoptPlan(base).source).toBe(
      `rectified (MRE case c1, window ${WINDOW.start}-${WINDOW.end}, 2026-11-12)`,
    );
  });

  it('writes a place as its name and coordinates, else the coordinates', () => {
    expect(placeLine(KL)).toBe('Kuala Lumpur (3.139, 101.6869)');
    expect(placeLine({ lat: 1, lon: 2 })).toBe('1, 2');
    expect(placeLine({ name: 'Home' })).toBe('Home');
  });
});
