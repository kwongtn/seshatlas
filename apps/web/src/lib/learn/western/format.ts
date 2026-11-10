// Numbers of the readout: a longitude as sign, degrees, minutes and seconds, and a signed arc. Pure; no words (the catalog has them).
import { ZODIAC_SIGNS, type ZodiacSign } from '@seshatlas/core';

export interface Dms {
  sign: ZodiacSign;
  degrees: number;
  minutes: number;
  seconds: number;
}

/** A longitude [0, 360) as the sign it is in and the degrees, minutes and seconds into it. A second that rounds up to 60 carries. */
export function dms(longitude: number): Dms {
  const lon = ((longitude % 360) + 360) % 360;
  let total = Math.round(lon * 3600); // arc seconds
  if (total >= 360 * 3600) total -= 360 * 3600;
  const sign = ZODIAC_SIGNS[Math.floor(total / (30 * 3600))] as ZodiacSign;
  const within = total % (30 * 3600);
  return {
    sign,
    degrees: Math.floor(within / 3600),
    minutes: Math.floor((within % 3600) / 60),
    seconds: within % 60,
  };
}

/** The shortest signed arc from `from` to `to`, in (-180, 180]. */
export function arc(from: number, to: number): number {
  const d = ((((to - from) % 360) + 540) % 360) - 180;
  return d === -180 ? 180 : d;
}

export interface SignedArc {
  sign: -1 | 0 | 1;
  degrees: number;
  minutes: number;
  seconds: number;
}

/** A signed arc in degrees, as whole degrees, minutes and seconds of its size (a zero after rounding to the second has no sign). */
export function signedArc(deg: number): SignedArc {
  const total = Math.round(Math.abs(deg) * 3600);
  if (total === 0) return { sign: 0, degrees: 0, minutes: 0, seconds: 0 };
  return {
    sign: deg < 0 ? -1 : 1,
    degrees: Math.floor(total / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

/** `12° 34′ 56″`: the units are the same in every language. */
export const dmsText = (d: { degrees: number; minutes: number; seconds: number }): string =>
  `${d.degrees}° ${String(d.minutes).padStart(2, '0')}′ ${String(d.seconds).padStart(2, '0')}″`;

export const arcText = (a: SignedArc): string => `${a.sign < 0 ? '-' : '+'}${dmsText(a)}`;

/** Degrees per day as the readout writes it: a sign and three decimals. */
export const speedText = (perDay: number): string => {
  const v = Math.round(perDay * 1000) / 1000;
  return `${v < 0 ? '-' : '+'}${Math.abs(v).toFixed(3)}`;
};
