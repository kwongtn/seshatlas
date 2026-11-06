import { Location } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import {
  coordText,
  describeLocation,
  fieldsOf,
  type LocationFields,
  parseDegrees,
  parseLocation,
} from './location.js';

const f = (name = '', lat = '', lon = ''): LocationFields => ({ name, lat, lon });

describe('parseDegrees', () => {
  it.each([
    ['3.139', 3.139],
    ['-12.5', -12.5],
    ['+101.6869', 101.6869],
    [' 3 ', 3],
    ['3,139', 3.139],
    ['.5', 0.5],
    ['0', 0],
    ['-0.0001', -0.0001],
    ['', null],
    ['   ', null],
  ])('%j -> %j', (text, out) => {
    expect(parseDegrees(text)).toBe(out);
  });
  it.each(['abc', '3.1.4', '1e3', '12 N', "3°8'", '3,139.5', '--1', '+', '.', '0x10', '१२'])(
    '%j is not decimal degrees',
    (text) => {
      expect(parseDegrees(text)).toBeNaN();
    },
  );
});

describe('parseLocation', () => {
  it.each([
    ['name only', f('Home'), { name: 'Home' }],
    ['name is trimmed', f('  Kuala Lumpur '), { name: 'Kuala Lumpur' }],
    ['coordinates only', f('', '3.139', '101.6869'), { lat: 3.139, lon: 101.6869 }],
    ['both', f('KL', '3.139', '101.6869'), { name: 'KL', lat: 3.139, lon: 101.6869 }],
    ['the poles and the date line are in range', f('', '-90', '180'), { lat: -90, lon: 180 }],
    ['zero is a coordinate', f('', '0', '0'), { lat: 0, lon: 0 }],
  ])('%s', (_n, fields, location) => {
    const r = parseLocation(fields);
    expect(r.problems).toEqual({});
    expect(r.location).toEqual(location);
    expect(Location.safeParse(r.location).success).toBe(true); // what the server accepts
  });

  it.each([
    ['nothing', f(), { name: 'empty' }],
    ['not a number', f('', 'north', '101'), { lat: 'number' }],
    ['latitude out of range', f('', '90.5', '10'), { lat: 'latRange' }],
    ['longitude out of range', f('', '10', '-180.1'), { lon: 'lonRange' }],
    ['latitude without longitude', f('', '3.1', ''), { lon: 'pair' }],
    ['longitude without latitude', f('KL', '', '101.6'), { lat: 'pair' }],
    ['name too long', f('x'.repeat(201)), { name: 'nameLong' }],
    ['both coordinates wrong', f('', '95', '200'), { lat: 'latRange', lon: 'lonRange' }],
  ])('%s', (_n, fields, problems) => {
    const r = parseLocation(fields);
    expect(r.problems).toEqual(problems);
    expect(r.location).toBeNull();
  });
});

describe('helpers', () => {
  it('fieldsOf round-trips', () => {
    const l = { name: 'KL', lat: 3.139, lon: 101.6869 };
    expect(parseLocation(fieldsOf(l)).location).toEqual(l);
    expect(fieldsOf(null)).toEqual(f());
    expect(fieldsOf({ name: 'Home' })).toEqual(f('Home'));
  });
  it('coordText keeps four decimals without trailing zeros', () => {
    expect(coordText(3.13912345)).toBe('3.1391');
    expect(coordText(-101.5)).toBe('-101.5');
    expect(coordText(2)).toBe('2');
  });
  it('describeLocation', () => {
    expect(describeLocation({ name: 'KL', lat: 3.139, lon: 101.6869 })).toBe(
      'KL (3.139°, 101.6869°)',
    );
    expect(describeLocation({ name: 'Home' })).toBe('Home');
    expect(describeLocation({ lat: 3, lon: 4 })).toBe('3°, 4°');
  });
});
