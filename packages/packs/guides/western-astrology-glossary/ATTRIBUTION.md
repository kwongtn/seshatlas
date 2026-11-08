# Attribution: Western astrology glossary (guide pack `western-astrology-glossary`)

Built-in guide pack, version 1.0.0, scope `western-astrology`: 73 terms in `en` and `zh-CN`, no background entries yet. Pack licence: `CC0-1.0`.
The wording is the pack author's own. It was drafted by an AI assistant on 2026-11-08 from the sources below, and **every term is a draft**
(`review.status: draft`, `drafted_by: agent`) until a person signs it off. Nothing here says what a planet, sign, house or aspect means
(SPEC 6.10, P2): a term says what a word names and how it is calculated or counted.

The namespaces are the eight that the Western chart marks carry (`docs/CHART-TERMS.md`: `planet point asteroid angle sign aspect house-system motion`)
and the scope's own `western-astrology`, for the words of Settings, Charts that no mark carries (zodiac, ayanamsa, orb, ...).

## How the sources are used

Every claim in a term rests on a source that the drafter opened and read on 2026-11-08 (fetched with `curl`, the whole text read, the quoted words
and the numbers checked against the fetched text by script); the sources of each term are on the term (`sources`, with `accessed`). Nothing is
copied: definitions and facts are restated in new words. The only quotation is a few words of William Lilly (1647, public domain), in the sources
of `western-astrology:moiety`. The Chinese text was written for Chinese readers from the same facts and from Chinese usage (the app's own
interface words and the Chinese Wikipedia articles listed below); it is not a sentence-by-sentence translation. Where the Swiss Ephemeris
documentation reports who a method or an ayanamsa is named after, or what a person defined, the term says that the documentation says so; the guide
gives no date or "invented by" claim of its own.

| Source | What it supports | Licence or status | Read |
|---|---|---|---|
| Astrodienst AG, [Swiss Ephemeris documentation](https://www.astro.com/swisseph/swisseph.htm) (swisseph.htm, version 2.10.03) and [programmer's documentation](https://www.astro.com/swisseph/swephprg.htm) (swephprg.htm) | The house systems and how each divides the sky (section 6.2), the polar-circle fallback to Porphyry (section 15), the sidereal zodiac, the ayanamsa formula and the six ayanamsas the app offers (section 2.8), precession, the lunar nodes and Lilith (section 2.2), Chiron (section 2.3.4), apparent positions (section 3), what a transit is (2.8.13), what the Swiss Ephemeris is (section 1) | Copyright Astrodienst AG; the Swiss Ephemeris is dual-licensed (AGPL or a professional licence), which this project uses under the AGPL option. Facts only, restated; no quotation. | 2026-11-08 |
| [Dictionary.com](https://www.dictionary.com/) entries *horoscope, natal, ecliptic, celestial longitude, equinox, precession, zodiac, sun, moon, planet, house, cusp, orb, moiety, ephemeris, transit, node, apogee, ascendant, descendant, midheaven, aspect, conjunction, sextile, quintile, square, trine, quincunx, opposition, retrograde, the twelve sign names, chiron, ceres, pallas, juno, vesta* (Collins English Dictionary, Random House and other text) | The astrological senses of each word: aspects as angles in degrees with the orb allowed, the ascendant as the ecliptic point rising in the east, the English names ("the Ram" ...) and order of the signs, the zodiac as a belt about 8 degrees either side of the ecliptic | Copyright Dictionary Media Group, HarperCollins and others. Definitions restated in new words, none copied. | 2026-11-08 |
| William Lilly, *Christian Astrology* (London, 1647), [scan on the Internet Archive](https://archive.org/details/bim_early-english-books-1641-1700_christian-astrology-_lilly-william_1647) (OCR text read), pp. 107 and 110 | The half-orb rule: a planet is allowed half its own orb and half the orb of the other; the Sun and Moon example (7°30′ and 6°) | Public domain (1647). A few words are quoted in `sources[].quote` with `quote_license: public-domain`. The OCR of the table of orbs on p. 107 is garbled and is not used; the orbs come from the pack. | 2026-11-08 |
| NASA Science, [Pluto](https://science.nasa.gov/dwarf-planets/pluto/), [Planets and Dwarf Planets](https://science.nasa.gov/solar-system/planets/), [Ceres](https://science.nasa.gov/dwarf-planets/ceres/) | Pluto reclassified as a dwarf planet by the IAU in 2006; eight planets; Ceres the largest object in the asteroid belt and a dwarf planet | NASA content; facts only, restated. | 2026-11-08 |
| NASA/JPL [Small-Body Database API](https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=2060), records for 2060 Chiron and 1 Ceres, 2 Pallas, 3 Juno, 4 Vesta | Orbit classes (centaur, main-belt asteroid), semi-major axis and period of Chiron, periods of the four asteroids | NASA/JPL data; numbers restated. | 2026-11-08 |
| [Wiktionary](https://en.wiktionary.org/), entries *semisextile, semisquare, sesquiquadrate, quincunx* | The angle and the fractional name of four minor aspects | CC BY-SA 4.0. Dictionary facts restated. Its *biquintile* entry gives 72 degrees in brackets after "two fifths of a great circle" (144 degrees is right); that entry is not used. | 2026-11-08 |
| English Wikipedia, [Astrological aspect](https://en.wikipedia.org/wiki/Astrological_aspect) and [Lunar node](https://en.wikipedia.org/wiki/Lunar_node) (raw wikitext) | Pointers: the table of aspect angles and alternative names, the Ptolemaic grouping of the five major aspects, the ascending node as the north node | CC BY-SA 4.0. Pointers to the literature only; nothing is copied. | 2026-11-08 |
| Chinese Wikipedia (simplified view), articles 占星相位, 天宫图, 行星 (占星術), 黄道, 黄道带, 黄道十二宫, 黄道坐标系, 春分点, 岁差, 星历表, 月球交點, 順行和逆行, 天顶, 印度占星術, 小行星2060, 冥王星 | Chinese wording of the terms, their alternative names, and the Chinese description of houses, angles, aspects, orbs, the ecliptic and the nodes | CC BY-SA 4.0. Pointers for usage; the facts they hold are cross-checked against the sources above, and their passages about what aspects and houses mean are not used. | 2026-11-08 |
| Seshatlas itself: the built-in method pack `methods/western-astrology` 1.0.0 (`aspects.yaml`, `orbs.yaml`, `bodies.yaml`), `packages/core/src/providers/western.ts`, `apps/server/src/ephemeris/swiss.ts`, `docs/adr/0051-swiss-ephemeris-and-western-options.md`, the web catalogs (`charts.ts`, `reading.ts`, en and zh-CN) | What the app calls things, which options it offers and their defaults, the aspect list and orbs, the polar fallback, what is left out of aspects, the Chinese interface words used as headwords | Same licence as the project. | 2026-11-08 |

## Sources that could not be opened

These were tried and are **not** used for any claim. A person who signs the terms off may want them.

- skyscript.co.uk (Deborah Houlding's pages on orbs, aspects and house division): refused the request (HTTP 403). The pack's `traditional` preset cites Skyscript's table of Lilly's orbs; Lilly's own text (above) was read instead for the half-orb rule.
- The astro.com AstroWiki pages for Placidus, house systems and ayanamsha: a bot-check page ("One moment...") instead of the article. The Swiss Ephemeris documentation (also Astrodienst's) was read instead.
- The IAU's own text of the 2006 planet definition (several addresses tried: HTTP 404), the US Naval Observatory pages (HTTP 500 and 503), NASA's page on the ecliptic (HTTP 404) and Sky & Telescope (HTTP 403). The NASA planet pages and the Dictionary.com astronomy entries were used for the planet, equinox and ecliptic facts.
- English Wikipedia's *Imum coeli* article (the request timed out); the Chinese Wikipedia article on the horoscope chart was used for the Midheaven and the Imum Coeli.
- Primary texts of the old authors the aspects and houses are attributed to (Ptolemy, Kepler, the original papers of Placidus, Koch, Polich and Page): none was found or read, so no term claims who first used or invented anything.
- No Chinese book or standard on astrology terms was found. The Chinese terms with no settled rendering are listed in `docs/handoffs/m84b-western-status.md` for `docs/WORDING-REVIEW.md`.

## Terms left out

See `docs/handoffs/m84b-western-status.md`, "Terms I dropped, and why".
