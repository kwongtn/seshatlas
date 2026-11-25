# Attribution: Western astrology chart-data pack

Pack `western-astrology`, version 1.0.0, licence `CC0-1.0`. Data only: the chart is a calculation from an ephemeris in `@seshatlas/core`.
Aspect angles, conventional orb sizes, body names, rulership assignments and year lengths are facts and common knowledge, and the YAML text of
every file is original. Nothing here interprets a chart. Where a source is named it is cited in the `source` note of the table or row.
**No passage, table or figure of any source is copied.**

All files are hand-written; none is generated.

- `aspects.yaml`, `orbs.yaml`, `bodies.yaml`: the aspect angles, the three orb presets (the traditional one follows the orbs William Lilly,
  *Christian Astrology*, 1647, lists, after Skyscript's table) and the set of bodies. Every number is yours to change.
- `lots.yaml`, `patterns.yaml`: the lots (formulas only) and the aspect patterns and parallels of the extra natal blocks (MM.4b); each row's
  `source` note says where it comes from.
- `rulerships.yaml`: The assignment of the planets to the signs is a long-standing convention (facts only). The traditional set follows
  Claudius Ptolemy, *Tetrabiblos*, translated by J. M. Ashmand (London: W. Foulsham, new edition; first published 1822; translated from the
  Greek paraphrase of Proclus), Book I chapter XX "Houses of the Planets", Ashmand's numbering,
  [Internet Archive scan](https://archive.org/details/ptolemystetrabib00ptol), public domain; Saturn, Jupiter and Mars are also checked in
  William Lilly, *Christian Astrology* (1647). The modern set gives Uranus, Neptune and Pluto the signs of Saturn, Jupiter and Mars as in
  20th-century Western practice; its origin was not traced. Nothing here interprets.
- `year-lengths.yaml`: the tropical year (365.2422 days, the value the rectification code already uses; NASA NSSDC Earth fact sheet gives
  365.242) and the Julian year (365.25 days). Numbers only.

## Code and documents (not part of the pack)

Progressions and the solar arc follow Alan Leo, *The Progressed Horoscope* (London: Fowler, 1906) for the day for a year and the Naibod rate;
Valentin Naboth, *Enarratio elementorum astrologiae* (1560) is named, not read. Equinox and solstice times used as test values: US Naval
Observatory, Astronomical Applications Department. Positions: Swiss Ephemeris, (c) Astrodienst AG (AGPL option); astronomy-engine (MIT).

## Sources

| Work | Used for | Terms |
|---|---|---|
| Ptolemy, *Tetrabiblos*, tr. J. M. Ashmand (1822; Foulsham new edition scan) | the traditional rulers | public domain; facts only, no quote |
| Lilly, *Christian Astrology* (1647) | second source for Saturn, Jupiter and Mars; the traditional orbs | public domain |
| Leo, *The Progressed Horoscope* (1906) | the day for a year, the Naibod rate | text public domain (author died 1917); the scan carries a usage notice, a request not a copyright; facts only |
| NASA NSSDC planetary fact sheets | the length of the tropical year | US government pages with no licence line; numbers are facts |
| US Naval Observatory, seasons data | equinox and solstice times as test values | US government data; facts only |
| English Wikipedia ("Astrological sign", "Valentin Naboth", "Astrological progression") | pointers for the modern set and the Naibod rate | CC BY-SA 4.0 text; nothing is copied into the pack |
