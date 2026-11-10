// Tests only: real windows recorded from a real server (Swiss Ephemeris with the bundled data files) by asking `POST /api/learn/sky-window`
// with the request stored beside each answer. The sandbox place is Sampleton (49 N, 12 E); the polar one is 67 N; the southern one is at 41.3 S.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SkyWindow, SkyWindowRequest } from '@seshatlas/core';
import { WindowSky } from './sky.js';

export type FixtureName =
  | 'sandbox-time'
  | 'sandbox-exact'
  | 'sandbox-date'
  | 'sandbox-latitude'
  | 'polar-time'
  | 'southern-time'
  | 'old-time';

export function fixture(name: FixtureName): { request: SkyWindowRequest; window: SkyWindow } {
  return JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', `${name}.json`), 'utf8'));
}

/** A recorded window as the lab holds it. */
export function sky(name: FixtureName): WindowSky {
  const { request, window } = fixture(name);
  return new WindowSky(request, window, Date.parse(request.from));
}

/** An instant of the recorded windows, epoch ms. */
export const at = (iso: string): number => Date.parse(iso);
