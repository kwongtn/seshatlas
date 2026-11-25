// The declination arithmetic (SPEC §12.4, MM.4b) against the library's own equatorial position, in core: astronomy-engine's apparent position
// rotated to the true equator of date (GeoVector with aberration, then Rotation_EQJ_EQD). SPEC states the agreement as 0.01 degree; the mean
// obliquity leaves out nutation, so the measured gap is a few arcseconds. These are comparisons of two computations, not published values.
import { GeoVector, RotateVector, Rotation_EQJ_EQD, SphereFromVector } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { astronomyEngineBackend, ENGINE_BODY, julianDay } from './ephemeris-astronomy.js';
import { declinationOf, meanObliquity } from './western-declination.js';

const BODIES = Object.keys(ENGINE_BODY) as (keyof typeof ENGINE_BODY)[];
const DATES = [
  '1100-04-01T00:00:00Z',
  '1900-01-01T00:00:00Z',
  '1950-06-15T12:00:00Z',
  '2000-01-01T12:00:00Z',
  '2026-11-24T12:00:00Z',
  '2100-03-21T00:00:00Z',
  '2500-07-01T06:00:00Z',
];

describe('declination from the ecliptic of date and the mean obliquity', () => {
  it("agrees with the library's equatorial declination within 0.01 degree for ten bodies on seven dates (tropical)", () => {
    let worst = 0;
    for (const iso of DATES) {
      const at = new Date(iso);
      const jd = julianDay(at.getTime());
      const eps = meanObliquity(jd);
      for (const body of BODIES) {
        const r = astronomyEngineBackend.body({ body, jd, ayanamsa: null });
        if (!r.ok) throw new Error('engine');
        const eq = SphereFromVector(
          RotateVector(Rotation_EQJ_EQD(at), GeoVector(ENGINE_BODY[body], at, true)),
        );
        const gap = Math.abs(declinationOf(r.lon, r.lat, eps) - eq.lat);
        worst = Math.max(worst, gap);
        expect(gap, `${body} ${iso}`).toBeLessThan(0.01);
      }
    }
    // The measured worst case is the nutation in obliquity left out of the mean obliquity: 9 arcseconds at most.
    expect(worst).toBeLessThan(0.0035);
  });

  it('is the same in a sidereal zodiac once the ayanamsa is added back to the longitude', () => {
    const jd = julianDay(Date.UTC(2026, 10, 24, 12));
    const eps = meanObliquity(jd);
    const r = astronomyEngineBackend.body({ body: 'mars', jd, ayanamsa: null });
    if (!r.ok) throw new Error('engine');
    const sidereal = (r.lon - 24.1234 + 360) % 360;
    expect(declinationOf(sidereal + 24.1234, r.lat, eps)).toBeCloseTo(
      declinationOf(r.lon, r.lat, eps),
      9,
    );
  });

  it("the south node is the north node turned half a circle with the latitude negated: its declination is the other one's, reversed", () => {
    const eps = 23.4393;
    for (const lon of [0, 33, 90, 137, 270, 301])
      expect(declinationOf(lon + 180, -0, eps)).toBeCloseTo(-declinationOf(lon, 0, eps), 9);
  });

  it('is exact where it can be checked by hand: the equinoxes, the solstices and the poles of the ecliptic', () => {
    const eps = 23.4393;
    expect(declinationOf(0, 0, eps)).toBeCloseTo(0, 12);
    expect(declinationOf(90, 0, eps)).toBeCloseTo(eps, 12);
    expect(declinationOf(270, 0, eps)).toBeCloseTo(-eps, 12);
    expect(declinationOf(10, 90, eps)).toBeCloseTo(90 - eps, 12); // the north pole of the ecliptic
    expect(declinationOf(123, 40, 0)).toBeCloseTo(40, 12); // no obliquity: the ecliptic is the equator
  });
});

describe('the mean obliquity of date (IAU 2006)', () => {
  it('is 84381.406 arcseconds at J2000 and falls 46.84 arcseconds a century (ERFA eraObl06; Hilton et al. 2006)', () => {
    expect(meanObliquity(2451545)).toBeCloseTo(84381.406 / 3600, 12);
    expect(meanObliquity(2451545 + 36525) - meanObliquity(2451545)).toBeCloseTo(-46.8368 / 3600, 5);
  });
  it('is 23.43578 on 2026-11-24 (the value of the status file, COMPUTED) and 23.569 in the year 1000, 23.310 in 3000 (the span of the provider)', () => {
    expect(meanObliquity(julianDay(Date.UTC(2026, 10, 24, 12)))).toBeCloseTo(23.43578, 4);
    expect(meanObliquity(julianDay(Date.UTC(1000, 0, 1)))).toBeCloseTo(23.569, 2);
    expect(meanObliquity(julianDay(Date.UTC(3000, 0, 1)))).toBeCloseTo(23.31, 2);
  });
});
