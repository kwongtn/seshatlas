# Third-party dependencies that need attribution

Runtime libraries whose output reaches users, with their licences as verified at install. MIT requires
the copyright notice and permission notice to travel with copies of the software; both packages ship
them (`LICENSE` file or the source header), and a production bundle must keep them (for example, a
licences page or the bundler's legal-comments output).

| Package | Version | Licence | Copyright | Used for | Verified |
|---|---|---|---|---|---|
| `lunar-typescript` | 1.8.6 | MIT | Copyright (c) 2020 6tail | `lunar` and `bazi` context providers: 农历 dates, 干支, 生肖, 节气, 八字 pillars and 大运 (`packages/core/src/providers/lunar.ts`, `bazi.ts`) | `LICENSE` in the package; npm `license: MIT`; https://github.com/6tail/lunar-typescript |
| `astronomy-engine` | 2.1.19 | MIT | Copyright (c) 2019-2023 Don Cross | `moon` context provider: phase, illumination, phase times, tropical moon sign (`packages/core/src/providers/moon.ts`); `western-astrology` provider: planetary longitudes (`western.ts`) | Licence header in `esm/astronomy.js`; npm `license: MIT`; https://github.com/cosinekitty/astronomy |
| `iztro` | 2.6.4 | MIT | Copyright (c) 2023 All Contributors (author SylarLong) | `ziwei` context provider: 紫微斗数 astrolabe and horoscope periods (`packages/core/src/providers/ziwei.ts`); loaded lazily with `import('iztro')`. Pulls in `dayjs` 1.11.23 (MIT, Copyright (c) 2018-present iamkun), `i18next` 23.16.8 (MIT, Copyright (c) 2024 i18next) and `lunar-lite` 0.2.8 (MIT, Copyright (c) 2023 Sylar) | `LICENSE` in each package; npm `license: MIT`; https://github.com/SylarLong/iztro |
| `sweph` (Node bindings for the Swiss Ephemeris, Astrodienst AG) | 2.10.3-8 (Swiss Ephemeris 2.10.03) | `(AGPL-3.0-or-later OR LGPL-3.0-or-later)`; Swiss Ephemeris itself is dual-licensed AGPL / Swiss Ephemeris Professional Licence. **Seshatlas uses it under the AGPL option** (project licence AGPL-3.0-only); the LGPL option needs a paid professional licence and is not claimed | Copyright (c) Astrodienst AG, Zurich (Swiss Ephemeris); bindings by timotejroiko | `western-astrology` provider when the server loads it: house cusps and angles, lunar nodes, Lilith, Chiron and asteroids, sidereal zodiac (`apps/server/src/ephemeris/`, ADR-0051); prebuilt binaries for macOS arm64, Linux x64/arm64, Windows x64; falls back to `astronomy-engine` when it cannot load. **The standard data files `sepl_18.se1`, `semo_18.se1`, `seas_18.se1` (years 1800 to 2399, about 2 MB, Astrodienst AG, same dual licence, AGPL option) ship in `apps/server/ephemeris-data/` with their notice `LICENSE-SWISSEPH` and a `SHA256SUMS`; the About page credit reads "Swiss Ephemeris, including its data files" (ADR-0057).** **The fixed-star database `sefstars.txt` (136,618 bytes, same upstream commit, same hash-pinned folder, AGPL option by the owner's decision of 2026-11-26; MM.4b fixed stars) is credited as: "Fixed-star data: Swiss Ephemeris `sefstars.txt` (Astrodienst AG), compiled from S. Moshier, V. Abramov, D. Koch and the SIMBAD database, CDS, Strasbourg" and "This research has made use of the SIMBAD database, operated at CDS, Strasbourg, France" (Wenger et al. 2000, A&AS 143, 9). The file has no licence line of its own and the SIMBAD terms were not read at a primary source: see `LICENSING.md`.** Its install helpers `node-gyp-build` and `node-addon-api` are MIT. **Credit: "Swiss Ephemeris by Astrodienst AG, https://www.astro.com/swisseph/".** Never downgrade to `sweph` 2.10.0 or older (GPL-2.0) | `LICENSE` and `README.md` ("Installation and Licensing") in the package |
| Noto Sans SC and Noto Sans TC, Regular (font data, not a package) | 2.004 (`notofonts/noto-cjk` commit `f8d157532fbfaeda587e826d4cd5b21a49186f7c`, `Sans/SubsetOTF/{SC,TC}/`) | SIL Open Font License 1.1 | Copyright (c) 2014-2021 Adobe (http://www.adobe.com/); Noto is a trademark of Google Inc. | The text of exported chart pictures: outlines of a closed set of about 700 characters cut from the fonts at build time into `packages/core/src/chartviz/outlines/*.generated.ts`, drawn as SVG paths and PNG pixels, so the image needs no fonts (ADR-0074). The data is a derivative of the fonts and stays under the OFL; its text is `packages/core/src/chartviz/outlines/OFL.txt` and is reproduced in `THIRD-PARTY-NOTICES.txt`. Text drawn with the outlines is a document, not a derivative (OFL FAQ). The font files themselves are not in the repository and not in the image; `opentype.js` 2.0.0 (MIT, Copyright (c) 2020 Frederik De Bleser) reads them in `scripts/build-chart-outlines.mjs` and is a dev dependency only | `Sans/LICENSE` and the font's name table (licence and copyright strings) read 2026-11-07; sha256 of each file in the script header |
| `age-encryption` | 0.3.1 | BSD-3-Clause | Copyright 2023 The age Authors | optional encryption of backups to an `age` public key, and `seshatctl backup decrypt` (`apps/server/src/backup/age.ts`) | `LICENSE` in the package; npm `license: BSD-3-Clause`; https://github.com/FiloSottile/typage |
| `@noble/ciphers`, `@noble/curves`, `@noble/hashes`, `@noble/post-quantum`, `@scure/base` | 2.x, 0.5 | MIT | Copyright (c) 2022-2024 Paul Miller | the cryptography `age-encryption` runs on (pulled in by it) | `LICENSE` in each package; npm `license: MIT`; https://paulmillr.com/noble/ |

Decision records: [ADR-0015](adr/0015-context-providers.md) (calendar and sky), [ADR-0025](adr/0025-nightly-jobs-encrypted-backups-sessions.md) (`age`). The server build writes `THIRD-PARTY-NOTICES.txt` next to `main.js` (every bundled package's licence file, 34 at the time of the M6.1 review; `apps/server/scripts/notices.mjs`, ADR-0056) and the image ships it; `main.js.LEGAL.txt` (esbuild `legalComments: 'linked'`) keeps only the `@license` comments and is not enough on its own. BSD-3-Clause also asks that the licence text travels with binary copies; `age-encryption` has no notice in its source, so its licence is reproduced here and must ship with a distribution of the app:

```text
Copyright 2023 The age Authors

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

   * Redistributions of source code must retain the above copyright
notice, this list of conditions and the following disclaimer.
   * Redistributions in binary form must reproduce the above
copyright notice, this list of conditions and the following disclaimer
in the documentation and/or other materials provided with the
distribution.
   * Neither the name of the age project nor the names of its
contributors may be used to endorse or promote products derived from
this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

## Licence inventory 2026-11-05

Project licence: `AGPL-3.0-or-later` ([LICENSING.md](LICENSING.md)). Made with `corepack pnpm --filter @seshatlas/<pkg> licenses list --prod --json`
for `server`, `cli`, `web`, `mcp` and `core`, merged by name and version (57 distinct production packages; `packs` has none). The
native packages are listed for the platform the inventory ran on (darwin-arm64); the Linux builds of `sharp` and its libvips carry
the same licences.

| Licence (as declared in the package) | Packages | Which | AGPL-3.0 compatible |
|---|---|---|---|
| MIT | 44 | (not listed one by one) | yes |
| Apache-2.0 | 6 | `@modelcontextprotocol/core` and `/server` 2.4.0, `drizzle-orm` 0.45.4, `sharp` 0.35.5 and its platform build, `detect-libc` 2.1.2 | yes (Apache-2.0 is compatible with GPLv3 and AGPLv3) |
| ISC | 3 | `semver`, `split2`, `yaml` | yes |
| BSD-3-Clause | 2 | `age-encryption` 0.3.1, `fast-uri` 3.1.9 | yes |
| LGPL-3.0-or-later | 1 | `@img/sharp-libvips-*` 1.3.4 (libvips, loaded dynamically by `sharp`) | yes (LGPL-3.0 combines with AGPL-3.0 through GPLv3 section 13); keep it a separate, replaceable library |
| (AGPL-3.0-or-later OR LGPL-3.0-or-later) | 1 | `sweph` 2.10.3-8 (Swiss Ephemeris, Astrodienst AG) | yes, used under the AGPL option; the 2.10.0 and older releases were GPL-2.0 and would NOT be compatible: never downgrade |

**Result: no production dependency has an AGPL-incompatible licence** (no GPL-2.0-only, SSPL, BUSL, non-commercial or proprietary
package). The web app's build-time dependencies (all of `apps/web` devDependencies, 141 packages) were checked too: besides the
licences above they use MIT-0, BSD-2-Clause, BlueOak-1.0.0, CC0-1.0 (`mdn-data`) and MPL-2.0 (`axe-core`, `lightningcss`), all
compatible; the two MPL-2.0 packages are tooling that is not shipped to users. Not covered by this table: Debian and Node.js in the
Docker image, and fonts or images in packs (each pack declares its own licence; see `ATTRIBUTION.md` beside each pack).
Re-run the inventory when a dependency is added or upgraded; `sweph` needs the Swiss Ephemeris credit in the About page when its
code ships (`LICENSING.md`).

## Calendar data sources of built-in packs: `mesoamerican-default` (MM.3a, 2026-11-25)

Not libraries: no code or text of these works ships. The pack `packages/packs/methods/mesoamerican-default/` (licence `CC0-1.0`, hand-written)
holds **facts only** (names, numbers, day counts, conventions), each cited in the `source` note of its table or row, and `ATTRIBUTION.md` beside
it lists the same works. "Terms not checked" means the evidence step (`docs/handoffs/mm-3a-status.md`, section 8) did not find a licence
statement for the work (a search of the extracted text of Kettunen and Helmke found none); facts are not copyrightable expression, but this
is a plain-language reading, not legal advice, and the owner rules on it (status file question 8).

| Work | Used for | Licence status | What the pack takes |
|---|---|---|---|
| Kettunen and Helmke, *Introduction to Maya Hieroglyphs*, 17th rev. ed., Wayeb 2020 | Maya day-sign and Haab names, G1 to G9 designations, the Ik' set, the 584285 constant | terms not checked | names and numbers |
| Stuart, "New Year Records in Classic Maya Inscriptions", *The PARI Journal* 5(2), 2004 | the year-bearer sets | terms not checked | facts |
| Martin and Skidmore, "Exploring the 584286 Correlation", *The PARI Journal* 13(2), 2012 | the correlation constants, the one-day shifts of the bearer sets | terms not checked | numbers |
| Kennett et al., *Scientific Reports* 3:1597, 2013 | that 584283 is in use (a number) | **CC BY-NC-ND 3.0**: a non-commercial, no-derivatives licence, so only the number is used and nothing is copied | one number |
| Smithsonian National Museum of the American Indian, "The Maya Calendar System" (Living Maya Time) | K'iche' day names, the Haab structure, 13.0.0.0.0 on 21 December 2012 | terms not checked | names and numbers |
| Caso, "Nuevos datos para la correlacion de los anos aztecas y cristiano", *Estudios de Cultura Nahuatl* (UNAM; volume and year not read) | Nahuatl day names and order, the anchor 1 Coatl on 13 August 1521 (Julian) | terms not checked | names, one date |
| Kruell, "Un encuentro de calendarios", Noticonquista (UNAM) | the day name of 8 November 1519 | terms not checked | one date and one name |
| Bolles, FAMSI report 96072, section 3 | the colonial year-bearer set | terms not checked | four names |
| Thomas, "Day Symbols of the Maya Year", Sixteenth Annual Report of the Bureau of American Ethnology, 1897 | older Nahuatl spellings kept as lookups | public domain (Project Gutenberg eBook #18973); read second hand | spellings |
| Wikipedia, the articles *Mesoamerican Long Count calendar*, *Haab'*, *Lords of the Night*, *Trecena* | pointers to the works above | **CC BY-SA 4.0**: share-alike, so no text is copied; a pointer only | nothing |

Not used: any commercial astrology API, SDK or site, and the GPL `maya-dates` library (GPL-3.0-only; not a source for a permissive pack).

## Pictures of the built-in glyph set `mesoamerican-daysign` (MM.3a follow-up, 2026-11-25)

Not a library and not pack data: twenty SVG files that ship in the web build at `apps/web/static/glyphs/mesoamerican-daysign/` (they reach the Docker
image with the rest of `apps/web/static`; no server route serves them). Each is the work of one Wikimedia Commons contributor, **Ekwoman** ("Own work",
2008), whose file pages carry the Commons template `PD-self`: "I, the copyright holder of this work, release this work into the public domain. This
applies worldwide." plus a fallback licence "without any conditions, unless such conditions are required by law". No attribution is required; the set
credits the author anyway (`set.yaml`, `ATTRIBUTION.md` beside the files, and the line shown under the chart). The licence of each file, the
Commons file page, the exact Commons file that was read, which revision was used and what was changed in it are in
`apps/web/static/glyphs/mesoamerican-daysign/ATTRIBUTION.md`. The drawing names no catalogue or plate as its source ("Own work"); whether it
traces an older Maya source is **not known** (not checked at the original).

| Work | Used for | Licence status | What ships |
|---|---|---|---|
| Wikimedia Commons, `File:DaySign_*.svg` (20 files), by Ekwoman, 2008 | the picture of each Tzolk'in day sign in the Mesoamerican tab (default set) | public domain (`PD-self`, read on every file page and by the Commons API, 2026-11-25) | 20 SVG drawings made from the **author's own 2008 uploads** (not the current Commons versions, ten of which are another contributor's redrawing); the path data is the author's, unchanged; the editor's private data is stripped |

**Not used and never bundled:** the glyph images of mayankin.com (the Dreamspell "seals"). The site states "All Rights Reserved", gives no licence for the
images, and its Terms of Service bar copying without written permission. They are supported only as a **local plugin** that the owner runs on their
own machine (`scripts/glyph-set-mayankin.mjs`, see `docs/GLYPH-SETS.md`): nothing in the repository, the build or the Docker image holds or fetches
them. Also not used: the Commons family `MAYA-g-log-cal-D01` to `D20` (Bluebalam; `CC BY-SA 4.0`, and `CC BY 2.5` for Ok), because share-alike
would bind adaptations and the public-domain family covers all twenty signs.

## Calendar data sources of built-in packs: `hebrew-default` (MM.3b, 2026-11-25)

Not libraries: no code or text of these works ships. The pack `packages/packs/methods/hebrew-default/` (licence `CC0-1.0`, hand-written) holds
**facts only** (month names and their order, the seven sefirot names, 49 pairings made by a rule, 72 roots derived by rule from three verses, the
Latin spellings of one table), each cited in the `source` note of its table or school, and `ATTRIBUTION.md` beside it lists the same works. The
evidence step is `docs/handoffs/mm-3b-status.md` (sections 2, 4 and 8). The licence column is a plain-language reading, not legal advice.

| Work | Used for | Licence status | What the pack takes |
|---|---|---|---|
| Westminster Leningrad Codex, as encoded by the Open Scriptures Hebrew Bible project (morphhb): Exodus 14:19-21, Leviticus 23:15-16 | the 72 roots (letters only), the Omer rule | the text is in the public domain; the project's morphology data (CC BY 4.0) is **not used** | 216 letters, one rule |
| Agrippa, *Three Books of Occult Philosophy*, English translation of 1651, III.25 | the derivation of the 72 names, their endings and Latin spellings | public domain by date; read in a web transcription that carries a 2000 notice, so only facts (names, order) are taken | 72 names, one rule |
| Maimonides, *Mishneh Torah*, Laws of the Sanctification of the Month, chapters 6 to 8 (Hebrew, via Sefaria) | the calendar rule behind the month order and the leap year | public domain (Hebrew text); read second hand, halakha numbers not checked against a print; no English translation used | the rule, in code |
| Shulchan Arukh, Orach Chayim 489 | the rabbinic reading of the Omer count | public domain (Hebrew text); read second hand | one reading |
| Hebcal.com (converter and calendar output, read 2026-11-24) | Hebrew spellings of the month and sefirot names; a check of the 49 pairings and of the fixtures | **CC BY 4.0** (site footer, summary read); the Hebcal software is GPL-2.0 and is **not used**, only its output | spellings, dates |
| Dershowitz and Reingold, *Calendrical Calculations* (Cambridge University Press) | the formulas of the calendar | copyrighted book, cited only; no code or text copied | nothing |
| ICU4X `calendrical_calculations` | the epoch of the calendar (JDN 347998), cited | Apache-2.0; no code copied | one constant |
| Intl (ICU 78.3, Unicode licence) | the test oracle of the calendar arithmetic | nothing shipped | nothing |
| Wikipedia and Wikibooks, the articles on the Hebrew calendar, the Omer and the mathematics of the Jewish calendar | pointers to the works above | CC BY-SA: share-alike, so no text is copied; a pointer only | nothing |

Not shipped, because no source was confirmed: Reuchlin's list of the Latin spellings (*De arte cabalistica*, 1517, as tabulated in English
Wikipedia, CC BY-SA 4.0, which would have made the pack `CC0-1.0 AND CC-BY-SA-4.0`), a dating of the 72 names by five-day blocks (Lenain 1823,
an illegible scan), a nightfall reading of the day, and Karaite, Samaritan and Boethusian readings of the Omer count. Not used: any commercial
astrology API, SDK or site. The sunset of the optional `sunset` reading is computed with `astronomy-engine` (MIT), already listed above.

## Western chart data sources of the built-in pack `western-astrology`: lots, patterns, parallels (MM.4b, 2026-11-25)

Not libraries: no code or text of these works ships. The pack `packages/packs/methods/western-astrology/` (licence `CC0-1.0`, hand-written; its
version stays 1.0.0) gains `lots.yaml` and `patterns.yaml`, which hold **facts and definitions only** (three lot formulas, two sect rules, six pattern
geometries, the stellium rule, a parallels orb of 1 degree and the out-of-bounds boundary), each cited in the `source` note of its table or row. The
evidence step is `docs/handoffs/mm-4b-status.md` (sections 2, 4 and 8). The licence column is a plain-language reading, not legal advice.

| Work | Used for | Licence status | What the pack takes |
|---|---|---|---|
| Firmicus Maternus, *Mathesis* IV.17 (Kroll and Skutsch Latin, read via Thayer's transcription) | the arcs of the Lot of Fortune, reversed by night | public domain by age | one formula |
| Ptolemy, *Tetrabiblos* ch. XIII (Ashmand, 1822) | the Lot of Fortune with the same arcs by day and by night | public domain by age | one formula |
| William Lilly, *Christian Astrology* (1647), pp. 143-144 (archive.org text, OCR) | the worked example of the Lot of Fortune (a test value); the reading of "above the earth" as houses 12 to 7 | public domain by age; sign glyphs read from the numbers, pages beyond 143-144 not pinned | one formula, one worked example in a test |
| Vettius Valens, *Anthology* II.22 (M. Riley draft translation) | the arcs of the Lot of Spirit | the licence of the translator's **text is unclear** (the repository is GPL-2.0, which is its code licence, not stated for the text); the Greek was not read; **only the formula (a fact) and the citation are used**, no quotation or paraphrase | one formula |
| IAU 2006 precession model (Hilton et al. 2006), coefficients as printed in ERFA `obl06.c` | the mean obliquity of date, for the declination and the out-of-bounds boundary | scientific facts; ERFA is BSD-style and derived from IAU SOFA; read, no code copied | one polynomial, in code |
| Two web articles on declination parallels and the Wikipedia articles on aspect patterns | the pattern geometry and the 1-degree orb | secondary sources: no textbook was read; Wikipedia is **CC BY-SA 4.0** (share-alike), so no text is copied and the articles are pointers only | mathematical definitions and one number, labelled as the pack's own |

Not shipped, because no formula was confirmed in a source that was read: the lots of Eros, Necessity, Courage, Victory, Nemesis, Marriage and Death, and
Firmicus's "desires" and "necessity" lots. Textbooks on aspect patterns (Brady, Hamaker-Zondag, Jones) and the traditional authors on parallels were not
reached, so every pattern threshold and the orb are marked as resting on secondary sources. Not used: any commercial astrology API, SDK or site.

## Human Design data sources of the built-in pack `human-design-default` (MM.6, 2026-11-26)

Not libraries: no code or text of these works ships. The pack `packages/packs/methods/human-design-default/` (licence `CC0-1.0`, hand-written) holds **ids and numbers
only**, each table cited in its `source` note, and `ATTRIBUTION.md` beside it lists the same works. The evidence step is `docs/handoffs/mm-6-status.md` (sections 2, 3 and
13). The licence column is a plain-language reading, not legal advice. **Seshatlas is not affiliated with or endorsed by Jovian Archive or any other party that claims
rights in the Human Design System.**

| Work | Used for | Licence status | What the pack takes |
|---|---|---|---|
| ppo/pyhd (github.com/ppo/pyhd), (c) 2025-present Pascal Polleunus | numbers checked as text: the wheel order, the centre of each gate, the 36 channel pairs, the gate numbers of the cross; the order of tests of the type and authority | MIT; nothing copied | numbers, an order of tests |
| adamblvck/free-human-design (github.com/adamblvck/free-human-design), (c) 2026 Adam Blvck / Blvck Studios | the wheel array, the gate-to-centre rows; five test vectors (expected cells) used once to check the wheel start | MIT; nothing copied | numbers |
| CReizner/SharpAstrology.HumanDesign (github.com/CReizner/SharpAstrology.HumanDesign), (c) 2023 Christian Reizner | the order of tests of the type and authority; the profile-to-angle groups | MIT; nothing copied | an order of tests, 12 rows |
| MicFell/human_design_engine (github.com/MicFell/human_design_engine) | the 36 channel pairs and a derived gate map, read as numbers to check the table | GPL-3.0; **numbers only, no code and no text**; nothing of it ships | numbers |
| The King Wen sequence of the I Ching | the meaning of the numbers 1 to 64 (hexagram numbers) | the numbering is a convention; no text used | numbers |
| Swiss Ephemeris (`sweph` 2.10.3-8) and its bundled data files | the computed fixtures of the tests, not the pack | AGPL option (`docs/LICENSING.md`) | nothing |
| English Wikipedia, the articles on Human Design and on the King Wen sequence | pointers to the works above | **CC BY-SA 4.0**: share-alike, so no text is copied; a pointer only | nothing |

Not used: jdempcy/hdkit (its table has conversion errors, so it is not read for any number), any text, title, picture or terms of Jovian Archive or of any book of the
tradition, and any commercial astrology API, SDK or site. The marks and claimed works of the rights holder ("Rave", "bodygraph" and "incarnation" among them) are not used in
a key, an id or a string.

## Vedic data sources of the built-in pack `vedic-default` (MM.5a, 2026-11-26)

Not libraries: no code or text of these works ships. The pack `packages/packs/methods/vedic-default/` (licence `CC0-1.0`, hand-written) holds **names and numbers only**, each
table cited in its `source` note, and `ATTRIBUTION.md` beside it lists the same works and the full text of the four notes that the 600-character cap shortens. The evidence
step is `docs/handoffs/mm-5a-status.md` (sections 3, 6 and 13). The licence column is a plain-language reading, not legal advice.

| Work | Used for | Licence status | What the pack takes |
|---|---|---|---|
| Brihat Parashara Hora Shastra, English: R. Santhanam, Ranjan Publications, 1984, vol. I; and an English text of an unnamed translator (Internet Archive item ParasharaHoraSastra) | the dignity degrees (chapter 3 verses 49 to 54), the Vimshottari order and years (chapter 46 verses 12 to 16), the order and names of the rashi | in copyright (Santhanam); rights unknown (the other); **no sentence copied** | figures read as facts |
| Burgess, Translation of the Surya-Siddhanta (1860; Calcutta University reprint, 1935) | the yoga names, the karana order of chapter II verse 67, the hora order (chapter XII verses 78 and 79) | public domain by age | names and orders |
| Sewell and Dikshit, The Indian Calendar (1896) | the tithi and paksha, the width of a nakshatra, the vara, the karana text and its footnote, the Hindu day beginning at sunrise | public domain by age | names and numbers |
| Swiss Ephemeris (`sweph` 2.10.3-8), its documentation and its bundled data files | the ayanamsa values and the computed fixtures of the tests, not the pack | AGPL option (`docs/LICENSING.md`) | nothing |
| PyJHora | tables and orders compared as text (dignity ranges, dasha, Yogini, hora, day parts, choghadiya); regression values of its test file as cross-checks | AGPL-3.0; nothing copied | numbers and names |
| dashaflow, jyotishganit, jyotishyamitra | tables compared as text; dashaflow's dignity ranges differ and are not used | MIT; nothing copied | numbers |
| panchangJS | the names of the tithi, yoga and karana and the spelling of the ninth yoga, as a cross-check | MPL-2.0; no code copied | names |
| saravali.github.io | the Yogini table and its rule | CC BY-SA 4.0; facts only, no text copied | numbers |
| hindutone.com, tempora.ltd, satyori, dekhopanchang and VedicFeed web pages | the day-part and choghadiya numbers, compared as text through a summarising tool | terms not read; VedicFeed and satyori all rights reserved; nothing stored as text | numbers compared (VedicFeed a cross-check only) |
| English Wikipedia, the articles on Dasha, Nakshatra and Year | pointers to the works above | **CC BY-SA 4.0**: share-alike, so no text is copied; a pointer only | nothing |

Open: the Sanskrit verses of chapters 3 and 46 of the Brihat Parashara Hora Shastra were not read from a public-domain edition (a follow-up); the Rahu Kaal, Gulika, Yamaganda and
choghadiya tables have no primary text. Not used: any commercial astrology API, SDK or site (RoxyAPI and similar), Jagannatha Hora, and the dasha systems that are disputed (Ashtottari).

**Added by MM.5b (divisional charts) and MM.5d (Ashtakavarga and rule held), 2026-11-26.** Three optional files of the same pack (`vargas.yaml`, `ashtakavarga.yaml` and `rules.yaml`, licence `CC0-1.0`, hand-written,
names and numbers only, each table cited in its `source` note); `ATTRIBUTION.md` beside them lists the same works with the provenance of each rule and table. The evidence steps are `docs/handoffs/mm-5b-status.md` and
`docs/handoffs/mm-5d-status.md` (sections 3, 6 and 13 of each). Not libraries: no code or text of these works ships. The licence column is a plain-language reading, not legal advice.

| Work | Used for | Licence status | What the pack takes |
|---|---|---|---|
| Brihat Parashara Hora Shastra, English: R. Santhanam, Ranjan Publications, 1984, vol. I; and an English text of an unnamed translator (Internet Archive item ParasharaHoraSastra) | the parts, start signs, steps and ranges of the divisional rules (chapter 6), the worked note of the Shashtiamsa, and the counts of the Ashtakavarga lists (chapter 66), read as facts and compared cell by cell | in copyright (Santhanam); rights unknown (the other); **no sentence copied** | figures read as facts |
| Sharma, Brihat Parashara Hora Shastra vol. I (1999) | the printed Shashtiamsa rows, as moira's test transcribes them (second hand) | in copyright; not read | numbers |
| K. S. Charak, Elements of Vedic Astrology | the tables of VedAstro, used as a second chain | not read | nothing |
| P. V. R. Narasimha Rao, Vedic Astrology: An Integrated Approach | cited by PyJHora and jyotishganit (PyJHora's Hora table follows it); the numbers of three worked examples of the Ashtakavarga lists, as PyJHora's test file transcribes them | in copyright; not read | numbers (test vectors only) |
| PyJHora | tables read as text: the divisional rules for D2, D5, D7, D30 and D60, the 64 Ashtakavarga lists plus eight for the Ascendant, the house sets and the node arc of the placement rules | AGPL-3.0; no code or comment copied | numbers and orders |
| vedic-astrology-toolkit (Chethan) | the same Ashtakavarga lists, the house set counted from three references, the five Saturn houses, and three vectors computed by its engine (signs and sums only) | AGPL-3.0-or-later with a NOTICE ("Originally created by Chethan"); no code copied | numbers |
| dashaflow, jyotishganit | the second form of four Ashtakavarga lists, the three Saturn houses, and jyotishganit's divisional rules | MIT; nothing copied | numbers |
| moira, VedAstro | divisional rules and tables read as text; moira's test rows and cross-engine data as cross-checks | MIT; no table copied | numbers (cross-checks) |
| Maitreya 8 | `Varga.cpp` read as text; the Trimshamsa cut points of its even signs as a disagreement | GPL-2.0-or-later; no code copied | nothing |
| English Wikipedia, "Varga (astrology)" and "Shashtiamsa" | pointers only | **CC BY-SA 4.0**: share-alike, so no text is copied; a pointer only | nothing |

Open: the Sanskrit chapters 6 and 66 of the Brihat Parashara Hora Shastra were not read from a public-domain edition (a follow-up); the Sharma edition, Charak and P. V. R. Narasimha Rao's book were not read; the source of the second form of the four lists was not identified. Not used: vedaksha (Business Source License 1.1, not an open-source licence; its tables were not read), any commercial astrology API, SDK or site, and Jagannatha Hora.

## Feng Shui data sources of the built-in pack `feng-shui-default` (MM.7, 2026-11-26)

Not libraries (except where a row says so): no code or text of these works ships. The pack `packages/packs/methods/feng-shui-default/` (licence `CC0-1.0`, hand-written) holds
**names and numbers only**, each table cited in its `source` note, and `ATTRIBUTION.md` beside it lists the same works and the full text of the three notes that the
600-character cap shortens. The evidence step is `docs/handoffs/mm-7-status.md` (sections 3, 6, 13 and 14). The licence column is a plain-language reading, not legal advice.

| Work | Used for | Licence status | What the pack takes |
|---|---|---|---|
| Wikibooks, "Feng Shui / Flying Star Feng Shui" and its Period 1 to 9 pages | the 24 characters and their polarity signs (432 entries compared), the 216 charts and the flight order, read as text to check numbers | CC BY-SA (the site licence); **no text and no layout copied**; the test fixtures are recomputed and credited | numbers |
| English Wikipedia, "Flying Star Feng Shui", "Bagua", "Lo Shu Square" | pointers only: the polarity table, the period years, the annual star anchor | **CC BY-SA 4.0**: share-alike, so no text is copied; a pointer only | nothing |
| sunnyportal/xuan-kong-flying-stars | the period cycle, the 2026 star, the polar fields and the sitting angles | MIT, (c) 2026; numbers only, its advice text is not used and must not be | numbers |
| lunar-typescript 1.8.6 (a dependency of `@seshatlas/core`) | the 立春 table, the year and month pillars; the annual and monthly star rules are checked against it in the tests | MIT, (c) 2020 6tail; `NineStar` and `NineStarUtil` (the good-or-bad lists of the nine stars) are never imported and never exposed | nothing of its text; numbers checked |
| astronomy-engine 2.1.19 | a second path for the 立春 instants (the Sun at 315 degrees), in the evidence step only | MIT | nothing |
| 欽定協紀辨方書, 選擇紀要, 入地眼全書 (zh.wikisource) | the year tables of the Tai Sui and the Three Killings and the grouping of the branches | public domain by age (the transcription pages carry the site's CC BY-SA licence: not relied on) | numbers and names |
| Popular Kua pages (a blog, a news article, a table page) | the Kua formula, the east and west groups, the rule for a raw 5 and a table of 64 cells | various, not licensed for reuse; facts only, no text copied | numbers and names; the table was checked by a structural rule |

Open: no classical or textbook statement of the flight-direction rule, the star-5 rule, the polarity of each mountain or the degree spans was found (the Flying Stars rest on
one book reproduced exactly, 216 of 216 charts); the replacement star (替卦) has no table in any readable source and is not built; the third group of the monthly star rule
rests on the library and the pattern. Not used: any commercial astrology API, SDK or site, and any text, title, picture or terms of a school or a book of the tradition.

## Numerology and gematria data sources of the built-in packs `numerology-default` and `gematria-default` (MM.3c, 2026-11-26)

Not libraries: no code or text of these works ships. The packs `packages/packs/methods/numerology-default/` and `gematria-default/` (licence `CC0-1.0`, hand-written) hold
**letter values, sets of numbers, constants, the Hebrew letters and the values of five ciphers only**, each table cited in its `source` note, and the `ATTRIBUTION.md` beside each
pack lists the same works. The evidence step is `docs/handoffs/mm-3c-status.md` (sections 2, 3, 8 and 14). The licence column is a plain-language reading, not legal advice.

| Work | Used for | Licence status | What the pack takes |
|---|---|---|---|
| L. Dow Balliett, *The Philosophy of Numbers* (1908), *The Day of Wisdom* (1917) | the Pythagorean grid; the published examples of the tests (a birth number, the sums of four names and four colour words) | US public domain (published before 1931) | numbers |
| Sepharial, *The Kabala of Numbers* (1911) | pointer only (its Latin letter table is the next evidence for a Latin input to gematria) | US public domain | nothing |
| Jewish Encyclopedia (1906), "Gematria" | the Hebrew letter values; the total of אליעזר used as a published fixture | US public domain text (the site footer is the website's own line) | numbers |
| amercans/pythagorean-numerology | the test vectors of the reductions, the life path of four dates, two name totals, three debt cases and one personal year (values only) | MIT, (c) 2026 Ahmet Mercan; no code copied | numbers |
| gr8monk3ys/numerology | the Chaldean values, the pinnacle and challenge formulas, three name vectors | GPL-3.0; numbers only; **captured in the evidence step, not run in the tests** | numbers |
| hamza1886/name-conversion-chaldean-numerology | the Chaldean letter map | GPL-3.0; numbers only | numbers |
| LanderTome/numerologyCalculator | the tables and the Y rule as summarised | "Commons Clause", source-available, not an open-source licence; facts only, no code | numbers |
| torahcalc.com, `/info/gematria` | per-letter values (the final values, the ordinal, the Atbash pairs) | a copyright footer over the page's presentation; values used as facts, no table text copied | numbers |
| Cheiro, *Cheiro's Book of Numbers* (a later impression, not the 1926 first edition) | the N to X column and example lines of the Chaldean table; the compound and the root | rights reserved; facts only | numbers |
| worldnumerology.com, almanac.com, professionalnumerology.com | the pinnacle ages and the challenge, bridge and personal-year formulas | content sites, read through a fetch tool; figures only | numbers |
| Chabad.org articles, a Sefaria source sheet, Jewish Virtual Library | published totals of words, compared once with the arithmetic | not read for a licence; captured only, not run in the tests | nothing |
| UNGEGN report on romanization systems (copy on arhiiv.eki.ee) | the Hebrew-to-Latin rows of a draft transliteration format that is **not shipped** | no licence statement found | nothing |
| Wikipedia, Wiktionary | pointers only | CC BY-SA 4.0 (share-alike); **no text in any pack** | nothing |

Open: the Chaldean table has no public-domain source read (three calculators and a web page agree letter for letter, and they are not wholly independent); the 1926 first edition of
Cheiro was not located; the renewal of a 1931 book (Florence Campbell) was not checked and nothing from it is used; no trademark register was searched; outside the US nothing was
checked. Not used: any commercial astrology or numerology API, SDK or site, any text, title or terms of a book of the tradition, and any meaning of a number or a letter.

## KP data sources of the built-in pack `kp-default` (MM.5c, 2026-11-26)

Not libraries: no code or text of these works ships. The pack `packages/packs/methods/kp-default/` (licence `CC0-1.0`, hand-written) holds **names and numbers only**, each table cited
in its `source` note, and `ATTRIBUTION.md` beside it lists the same works and the full derivation of the 249-part table. The 249 rows are derived by arithmetic from the Vimshottari
proportions and re-derived row by row by a test: none is copied. The evidence step is `docs/handoffs/mm-5c-status.md` (sections 3, 6, 7 and 13). The licence column is a plain-language
reading, not legal advice.

| Work | Used for | Licence status | What the pack takes |
|---|---|---|---|
| Brihat Parashara Hora Shastra, English editions (R. Santhanam, 1984; an unnamed translator) | the order and years of the nine lords (chapter 46), the sign order and names, read as facts through `docs/handoffs/mm-5a-status.md` | in copyright (Santhanam); rights unknown (the other); **no sentence copied** | figures read as facts |
| Sewell and Dikshit, *The Indian Calendar* (1896) | the width of a nakshatra | public domain by age | a number |
| Swiss Ephemeris (`sweph` 2.10.3-8), its documentation and library | the Krishnamurti ayanamsa mode, the Placidus cusps and the computed fixtures of the tests, not the pack | AGPL option (`docs/LICENSING.md`) | nothing |
| VedicAstro (diliprk) | its `KP_SL_Divisions.csv` and two study notebooks compared as numbers (four boundaries of the table are wrong by arithmetic); the notebooks' printed longitudes and lords as one cross-check, not a fixture of the tests | MIT claimed in `setup.py`, **no LICENSE file in the tree**; nothing copied, nothing run | nothing |
| PyJHora (naturalstupid) | the KP settings and the equal-split number read as text; the order and years of the nine lords compared | AGPL-3.0-or-later; no code copied | nothing |
| dashaflow, jyotishganit, jyotishyamitra | the order and years of the nine lords compared as text; no KP code in jyotishganit | MIT; nothing copied | numbers |
| flatlib (the fork VedicAstro installs) | the mapping of the Swiss ayanamsa modes read as text | MIT; nothing copied | nothing |
| K. S. Krishnamurti, the KP Reader volumes | not read | copyright (assumed); **nothing used** | nothing |

Open: no KP primary text was read, so the house system, the node and the ayanamsa a KP practitioner uses rest on code, notebooks and search snippets (options and fixed settings of the
provider, not of the pack); the licence of VedicAstro (no LICENSE file); the "KP" and "Krishnamurti Paddhati" names were not searched at the Indian trademark register. Not used: any
commercial astrology API, SDK or site, any text of a KP book, any table copied from a program, and any list of lords of a moment.
