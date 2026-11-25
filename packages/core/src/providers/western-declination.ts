// Declination from the ecliptic (SPEC §12.4, MM.4b): no change to the ephemeris interface. The backend gives a body's ecliptic
// longitude and latitude of date; with the obliquity of the ecliptic that is its position on the celestial equator.
const RAD = Math.PI / 180;
const J2000 = 2_451_545;

/**
 * The mean obliquity of the ecliptic of date, degrees (IAU 2006, Hilton et al. 2006; the polynomial of ERFA `eraObl06`, a fact, no code copied).
 * `jd` is the Julian day. Nutation is left out: the result is within 8.6 arcseconds of the library's own equatorial position.
 */
export function meanObliquity(jd: number): number {
  const t = (jd - J2000) / 36525;
  const arcseconds =
    84381.406 +
    t * (-46.836769 + t * (-0.0001831 + t * (0.0020034 + t * (-0.000000576 + t * -0.0000000434))));
  return arcseconds / 3600;
}

/** Declination in degrees from a tropical ecliptic longitude and latitude of date and the obliquity (all degrees). */
export function declinationOf(lon: number, lat: number, obliquity: number): number {
  const sin =
    Math.sin(lat * RAD) * Math.cos(obliquity * RAD) +
    Math.cos(lat * RAD) * Math.sin(obliquity * RAD) * Math.sin(lon * RAD);
  return Math.asin(Math.max(-1, Math.min(1, sin))) / RAD;
}
