# Licensing

Owner decisions: 2026-11-05 **the project is AGPL-3.0**; 2026-11-06 **"AGPL-3.0 or later"**
([ADR-0059](adr/0059-agpl-3-or-later.md), which replaces the `AGPL-3.0-only` of the first day). The SPDX identifier used
everywhere is `AGPL-3.0-or-later`. In words: the GNU Affero General Public License, **either version 3 of the License, or
(at your option) any later version**.
The licence text is [`LICENSE`](../LICENSE), the unmodified text of version 3 from <https://www.gnu.org/licenses/agpl-3.0.txt>;
"or later" is stated by notices (every `package.json`, the About page, this file, the image label), not by editing that text.

## What is under which licence

| Part | Licence | Where it is declared |
|---|---|---|
| Seshatlas code (server, web app, CLI, core, MCP, scripts) | `AGPL-3.0-or-later` | `LICENSE`; `"license"` in every `package.json` |
| Built-in pack data (decks, spreads, methods, prompts) | what each manifest says, `CC0-1.0` for the built-ins, `CC0-1.0 AND MIT` for the deck | `license.spdx` in each pack manifest (an SPDX expression) |
| The built-in glyph set of the Mesoamerican tab (twenty SVG pictures of the day signs) | public domain (Wikimedia Commons `PD-self`, by Ekwoman); not `CC0-1.0`, since the dedication is the author's own wording | `apps/web/static/glyphs/mesoamerican-daysign/set.yaml` (`licence`) and `ATTRIBUTION.md` |
| Packs you or someone else import | whatever the manifest declares; it can be anything | the manifest; the **importer** is responsible for having the right to use and store it |
| Your journal (readings, notes, photos) | yours; Seshatlas claims nothing | not applicable |
| Third-party libraries | their own licences, all AGPL-compatible as of 2026-11-05 | [`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md) |

Pack data is data, not code: importing a pack under another licence does not change the licence of the program,
and the program's licence does not change the pack's.

## What AGPL section 13 means if you run the server for other people

Running Seshatlas for yourself, on your own machine or your own server, asks nothing of you beyond the usual
terms. The AGPL differs from the GPL when **other people use your running copy over a network** (a family
server, a small group, a hosted service):

- If you **modified** Seshatlas, your running version must **prominently offer every user who interacts with it
  remotely a way to get the Corresponding Source of your version**, your changes included, at no charge
  (section 13). That is a network download link, not a letter on request.
- If you run an **unmodified** release, the obligation to offer source is not triggered by section 13. The
  project nevertheless treats the offer as the rule for every server (the About page says so when no link is
  set), because it is cheap, it keeps you honest when you later change one line, and it is what users expect.
- If you **distribute** the software or the Docker image to others (not only run it), sections 4 to 6 apply:
  keep the licence, pass on the source (or a written offer), and license your changes under the AGPL too.
- Private modifications that nobody else uses or receives owe nothing to anyone.

How the app supports this:

1. Set `SESHATLAS_SOURCE_URL` to an **https** URL where the source of **the version you run** can be
   downloaded: your fork, a tag or release archive. It is validated at boot (https only, no user or password in
   it). The About page then shows a "Source code" link. Keep the link pointing at what you actually run: tag
   what you deploy, and update the link when you deploy a change.
2. With no value the About page says plainly that the person running the server has not published a link and
   owes one to its users. The project does not invent a repository URL for you.
3. The licence text is served at `GET /LICENSE` (plain text) and `GET /api/about` reports the licence, the
   source link, the version and (when the build knows it) the commit. Build the image with
   `--build-arg SESHATLAS_COMMIT=$(git rev-parse HEAD)` and `--build-arg SOURCE_URL=<url>` to fill the commit
   and the `org.opencontainers.image.source` label; the image always carries
   `org.opencontainers.image.licenses=AGPL-3.0-or-later` and `/app/LICENSE`.

This is a plain-language summary, not legal advice. The licence text decides.

## Swiss Ephemeris

The Western chart houses (M6, ADR-0051) use the Swiss Ephemeris (Astrodienst AG) through the `sweph` npm package
(2.10.3-8, a dependency of `@seshatlas/server`). The Swiss Ephemeris is dual-licensed by Astrodienst: the **GNU AGPL**, or the paid Swiss Ephemeris
Professional License. Seshatlas uses it **under the AGPL option**, which is compatible with the project's own
AGPL-3.0-or-later (see "What the Swiss Ephemeris licence says" below). Consequences:

- Credit: "Swiss Ephemeris, (c) Astrodienst AG, <https://www.astro.com/swisseph/>". Add it to
  [`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md) and the About page credits when the houses code ships (the
  chart workstream owns that; this note only records the requirement).
- Do **not** pin `sweph` to 2.10.0 or earlier: those releases were GPL-2.0, which cannot be combined with the
  AGPL-3.0. The 2.10.1 and later releases are AGPL-3.0 (or LGPL-3.0 for holders of a professional licence).
- Swiss Ephemeris **data files** (`*.se1`, `*.sef` and so on, which the package does not include) are covered by
  the same dual licence, so an AGPL deployment may ship them but must then offer them as part of the source. Since
  ADR-0057 the repository ships three (`apps/server/ephemeris-data/`: `sepl_18.se1`, `semo_18.se1`, `seas_18.se1`, years
  1800 to 2399), pinned by hash, with the Swiss Ephemeris licence notice beside them (`LICENSE-SWISSEPH`, also in
  `THIRD-PARTY-NOTICES.txt`); they are part of the source offered under section 13. The "ephemeris" folder of the
  upstream repository has no licence file of its own: the repository's `LICENSE` covers it.
- The fixed-star database `sefstars.txt` (MM.4b, same upstream folder and commit, 136,618 bytes, pinned by hash beside the
  three files) is shipped on the owner's decision of 2026-11-26 that the AGPL option already allowed for the Swiss
  Ephemeris covers it. Reason: the Swiss Ephemeris documentation (`doc/swisseph.htm`, section 2.6) says "A database of fixed
  stars is included with Swiss Ephemeris". **Open point, stated plainly:** the file carries no licence line; its header names
  its inputs (S. Moshier, V. Abramov, D. Koch, the SIMBAD database at CDS Strasbourg, and the IAU list of star names of 19
  November 2017), and none of them has a licence statement in the file. Secondary pages report SIMBAD as ODbL (share-alike
  for derived databases); on 2026-11-24 no primary CDS licence text could be read (two CDS pages answered 404, `astro.com`
  refused the connection). The bundled copy is fetched unmodified and never altered, so it stays exactly what upstream
  distributes; the credits below travel with it. The owner's own `<data dir>/ephemeris/sefstars.txt` replaces the bundled
  copy. Credits (also in `THIRD-PARTY-NOTICES.txt` and `ATTRIBUTION-deps.md`): "Fixed-star data: Swiss Ephemeris
  `sefstars.txt` (Astrodienst AG), compiled from S. Moshier, V. Abramov, D. Koch and the SIMBAD database, CDS, Strasbourg" and
  "This research has made use of the SIMBAD database, operated at CDS, Strasbourg, France" (Wenger et al. 2000, A&AS 143, 9).
  A reading, not legal advice. The block that uses the file is off by default and shows positions and orbs only.
- A fork that wants to be non-AGPL (for example a closed hosted service) would need the Astrodienst professional
  licence **and** would have to replace the project's own AGPL terms, which only the copyright holders can do.

### What the Swiss Ephemeris licence says (checked 2026-11-06)

Read in the source repository <https://github.com/aloistr/swisseph> (the `LICENSE` file, repeated in the header of every
source file such as `sweph.c`) and in the `sweph` 2.10.3-8 package that Seshatlas installs:

- Astrodienst: "Swiss Ephemeris is made available by its authors under a dual licensing system ... a) GNU Affero General
  Public License (AGPL) b) Swiss Ephemeris Professional License", and "If the developer choses the AGPL software license,
  he or she must fulfill the conditions of that license, which includes the obligation to place his or her whole software
  project under the AGPL or a compatible license. See https://www.gnu.org/licenses/agpl-3.0.html". The notice names **no
  version number and has no "or any later version" sentence**; it points to the version 3 page, and the repository ships
  `agpl-3.0.txt` (version 3, 19 November 2007). Read it as **AGPL version 3, without an "or later" grant** that we could rely on.
- The `sweph` package (the Node binding, by a third party) declares `(AGPL-3.0-or-later OR LGPL-3.0-or-later)` in its
  `package.json`, but its own `LICENSE` says "GNU AFFERO GENERAL PUBLIC LICENSE 3.0" and its README says "AGPL-3.0" from
  2.10.1. That describes the binding. It does not widen what Astrodienst granted for the Swiss Ephemeris source inside it.

What that means for the combined work: Seshatlas' own code is AGPL-3.0-or-later; the Swiss Ephemeris part is, at best,
version 3 only. AGPL version 3 allows combining with code under the same version, and the combination as a whole can only be
passed on under what both parts allow, which is **version 3 of the AGPL**. So today the effective terms of a Seshatlas build
that contains the Swiss Ephemeris are version 3. The "or later" keeps Seshatlas' own files usable under a future version,
for example in a build or a fork that does not contain the Swiss Ephemeris, or if Astrodienst itself adds "or later". Nothing
the project promises to its users depends on a later version existing. This is a plain-language reading, not legal advice.

## Third-party dependencies

The production dependency inventory (npm, as installed on 2026-11-05) is in
[`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md), section "Licence inventory 2026-11-05". Result: **no production
dependency is under a licence that is incompatible with the AGPL-3.0**. Watch list when a dependency is added:
GPL-2.0-only (without "or later"), SSPL, BUSL, "Commons Clause", any "non-commercial" or "no derivatives" clause
(CC-BY-NC, CC-BY-ND), proprietary or unlicensed packages. Permissive licences (MIT, ISC, BSD, Apache-2.0, CC0,
BlueOak) and weak copyleft (LGPL-3.0, MPL-2.0) are fine. Reproduce the inventory with:

```sh
for p in server cli web mcp core; do corepack pnpm --filter @seshatlas/$p licenses list --prod --json; done
```

Bundled font data: the outlined text of chart pictures is cut from **Noto Sans SC and Noto Sans TC** (SIL OFL 1.1, Copyright (c) 2014-2021 Adobe)
into `packages/core/src/chartviz/outlines/`. The OFL allows bundling and redistribution with software if the licence and copyright travel
with it and the data stays under the OFL (it is a derivative); the build puts the text in `THIRD-PARTY-NOTICES.txt` and fails without it
([ADR-0074](adr/0074-outlined-text-and-png-export.md)). A picture drawn with the outlines is a document and takes no licence from the font.

The Docker image also contains Debian and Node.js packages under their own licences; they are not part of the
Seshatlas program and are not listed here.

## Mesoamerican calendar pack: sources and licence status

The built-in pack `mesoamerican-default` (MM.3a) is hand-written data under `CC0-1.0`. It holds **facts only** (the twenty day signs in Maya,
K'iche' and Nahuatl names, the Haab period names, the designations G1 to G9, three correlation constants, three Aztec alignments and three
year-bearer sets), each with a `source` note, and copies no passage, table or figure of any work. The reuse terms of the scholarly sources
(Kettunen and Helmke 2020; Stuart 2004; Martin and Skidmore 2012; the Smithsonian NMAI pages; Caso, UNAM; Kruell, UNAM; Bolles, FAMSI) were
**not found** by the evidence step, which is why only names, numbers and dates are taken. Two works have a stated licence: Kennett et al. 2013 is
`CC BY-NC-ND 3.0` (a number is used, nothing is copied: the no-derivatives and non-commercial terms would not fit a CC0 pack), and Wikipedia is
`CC BY-SA 4.0` (share-alike text is never copied; the articles are pointers to the works above). Thomas 1897 is public domain. The full list is
in [`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md), section "Calendar data sources of built-in packs", and in `ATTRIBUTION.md` beside the pack.
This is a plain-language reading, not legal advice; the owner rules on the pack licence (`docs/handoffs/mm-3a-status.md`, question 8).

## Glyph set of the Mesoamerican tab: sources and licence status

The default pictures of the twenty day signs are the Wikimedia Commons "DaySign" SVGs by Ekwoman, each marked `PD-self` (public domain) on its file
page; the exact files, revisions and edits are in `apps/web/static/glyphs/mesoamerican-daysign/ATTRIBUTION.md`, and the list of works is in
[`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md), section "Pictures of the built-in glyph set". A set is data like a pack: **a set you drop into
`<data dir>/glyph-sets/` keeps whatever licence its `set.yaml` declares, and you are responsible for having the right to use and store it**; the
program's licence does not change it. The glyph images of mayankin.com are **all rights reserved**: they are never in the repository, the build or
the image, and can only be used through the local plugin (`docs/GLYPH-SETS.md`), at your own responsibility. This is a plain-language reading, not
legal advice. One point stays open for the owner: the Commons file pages say "Own work" and name no source, so whether Ekwoman's drawings trace an
older Maya source was not checked.

## Hebrew date pack: sources and licence status

The built-in pack `hebrew-default` (MM.3b) is hand-written data under `CC0-1.0`, as the owner accepted on 2026-11-25 (round R-3b). It holds **facts only**
(the fourteen month names and the order of a common and of a leap year, the seven sefirot names, the 49 Omer pairings made by a rule, the 72
three-letter roots derived by rule from Exodus 14:19-21, their endings and the Latin spellings of Agrippa's table), each with a `source` note, and
copies no passage, table or figure of any work. The Hebrew text (Westminster Leningrad Codex, as encoded by the Open Scriptures Hebrew Bible
project) is in the public domain; the project's morphology data (`CC BY 4.0`) is not used. Agrippa's *Three Books of Occult Philosophy* (English,
1651) and Maimonides' *Mishneh Torah* (Hebrew) are public domain; the web transcription of Agrippa carries a 2000 notice, so only names and their
order are taken. The month and sefirot spellings were read from the output of the Hebcal.com converter (`CC BY 4.0`, credited here and in
`ATTRIBUTION.md`); its software (`GPL-2.0`) is not used. Reuchlin's list of spellings as tabulated in English Wikipedia (`CC BY-SA 4.0`) is **not
shipped**: it would have made the pack `CC0-1.0 AND CC-BY-SA-4.0`. The calendar arithmetic is the provider's own code written from the rule, with
Node's `Intl` as a test oracle only; nothing of ICU4X, Hebcal or *Calendrical Calculations* is copied. The full list is in
[`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md), section "Calendar data sources of built-in packs", and in `ATTRIBUTION.md` beside the pack. This is
a plain-language reading, not legal advice.

## Western extra blocks (lots, patterns, parallels): sources and licence status

The built-in pack `western-astrology` (MM.4b) stays hand-written data under `CC0-1.0` and keeps its version 1.0.0; it gains `lots.yaml` and `patterns.yaml`. They hold
**facts and definitions only**: three lot formulas (the Lot of Fortune in two schools, the Lot of Spirit), two sect rules, six aspect-pattern geometries, the stellium
rule, a declination-parallels orb of 1 degree and the out-of-bounds boundary. Each table and row has a `source` note, and no passage, table or figure of any work is
copied. The formulas come from works in the public domain by age: Firmicus Maternus (Kroll and Skutsch Latin), Ptolemy (Ashmand 1822) and Lilly (1647). The Lot of Spirit
rests on Valens' *Anthology* II.22 as read in a draft translation whose **text licence is unclear**, so the pack takes only the formula (a fact) and the citation, with no
quotation or paraphrase; dropping that one row would remove the dependency. The mean obliquity (IAU 2006, Hilton et al.; coefficients read from ERFA `obl06.c`) is a
scientific fact computed in code, and no ERFA code is copied. The pattern geometry and the 1-degree orb rest on **secondary sources** (no textbook was read), which the
`source` notes say; Wikipedia (`CC BY-SA 4.0`) is a pointer only and none of its text is copied. The full list is in [`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md), section
"Western chart data sources of the built-in pack". This is a plain-language reading, not legal advice.

## Human Design pack: sources and licence status

The built-in pack `human-design-default` (MM.6) is hand-written data under `CC0-1.0`, as the owner decided on 2026-11-26 (round R-6). It holds **ids and numbers
only**: the order of the 64 gates on the zodiac wheel with its start longitude, the nine centres as `centre-1` to `centre-9` with their gate numbers, the 36 channels as
pairs of gate numbers, four ordered rule tables over numbered ids, and the angle of each of the 12 profiles. It holds **no name and no text of the tradition** (no name of a
gate, channel, centre, type, authority or cross, no keynote, no description) and uses none of the rights holder's marks. The tables were written from three open-source
calculators that agree row by row (ppo/pyhd and adamblvck/free-human-design, MIT; CReizner/SharpAstrology.HumanDesign, MIT), and the 36 channel pairs were also read as
numbers in MicFell/human_design_engine (GPL-3.0): **no code or text of any of them is copied**, and nothing of the GPL work ships. The numbers 1 to 64 are the numbers of
the hexagrams of the King Wen sequence. The origin of the arrangement in those calculators is not traced, and nothing read decides whether a fixed arrangement of facts
and hexagram numbers is protectable; the rights holder (Jovian Archive) claims the whole system and its terms govern its own material, which Seshatlas does not use. The
label "Human Design" is used as a plain description of what is computed, and `ATTRIBUTION.md` beside the pack says that Seshatlas is **not affiliated with or endorsed by
Jovian Archive**. The calculation is Seshatlas's own code over the Swiss Ephemeris (the AGPL option above). The full list is in [`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md),
section "Human Design data sources of the built-in pack", and in `ATTRIBUTION.md` beside the pack. This is a plain-language reading, not legal advice.

## Vedic pack: sources and licence status

The built-in pack `vedic-default` (MM.5a) is hand-written data under `CC0-1.0`. It holds **names and numbers only**: the twelve rashi, the 27 nakshatras, the degrees of
dignity of the seven grahas as a name, the Vimshottari (120 years) and Yogini (36 years) rings with their order, four lengths of a year, the tithi, yoga and karana
names and orders, the weekday, the order of the planetary hours, the eight parts of the day for Rahu Kaal, Gulika and Yamaganda, and the choghadiya cycles and openers.
It holds **no gloss, no meaning and no good or bad label** of any web page. The owner decided on 2026-11-26 (questions 1 and 2 of `docs/handoffs/mm-5a-status.md`, answer
a) to ship the dignity, dasha and nakshatra tables, and the day-part and choghadiya tables, as facts with their sources noted in each table. The dignity degrees and the
dasha years were read in two English editions of Brihat Parashara Hora Shastra (one treated as in copyright, the other of unknown rights) and in four open-source
calculators that agree with them (PyJHora, AGPL-3.0; dashaflow, jyotishganit and jyotishyamitra, MIT): **no sentence of any translation and no code, comment or table text of
any calculator is copied.** The yoga names, the karana order, the hora order and the tithi come from works in the public domain by age (Burgess's 1860 translation of the
Surya-Siddhanta; Sewell and Dikshit, The Indian Calendar, 1896). The Rahu Kaal, Gulika, Yamaganda and choghadiya tables have **no primary text** and rest on PyJHora and on web
pages read through a summarising tool (their terms were not read), and the pack says so in their `source` notes. Whether a table of facts read in a translation, or without a
primary text, is free to ship is not settled by anything read; no register was searched and no lawyer was asked. The calculation is Seshatlas's own code over the Swiss
Ephemeris (the AGPL option above). The full list is in [`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md), section "Vedic data sources of the built-in pack", and in
`ATTRIBUTION.md` beside the pack. This is a plain-language reading, not legal advice.

MM.5b and MM.5d add three **optional** files to the same pack, `vargas.yaml` (the divisional charts), `ashtakavarga.yaml` (the point lists) and `rules.yaml` (the placement rules), also `CC0-1.0` and
also **names and numbers only**; the pack's version and the hash of its seven files do not change. The owner decided on 2026-11-26 (question 1 of `docs/handoffs/mm-5b-status.md` and question 1 of
`docs/handoffs/mm-5d-status.md`, answer a, as recommended) to ship the rules and the lists as facts with each table's `source` note. The divisional rules (the parts, the start signs, the steps and the ranges
of the sixteen divisions of chapter 6 of Brihat Parashara Hora Shastra, and the count of the Shashtiamsa) were read in two English editions (R. Santhanam, 1984, treated as in copyright; the other of unknown
rights) and in five calculators that agree (PyJHora, AGPL-3.0; jyotishganit, moira and VedAstro, MIT; Maitreya 8, GPL-2.0-or-later); the printed Shashtiamsa rows of the Sharma edition (1999) were read only as
moira's test transcribes them. The Ashtakavarga lists (chapter 66) were read in four repositories (PyJHora, AGPL-3.0; vedic-astrology-toolkit, AGPL-3.0-or-later, whose NOTICE asks for the attribution "Originally
created by Chethan" for its code, none of which is reused, and the attribution is given; dashaflow and jyotishganit, MIT) and compared cell by cell with an English text of unknown rights; three worked examples are
those of a book by P. V. R. Narasimha Rao (not read) as PyJHora's AGPL test file prints them, and are used as test vectors only. **No sentence of any edition and no code, comment or table text of any calculator is
copied.** Whether a table of numbers read in a translation is free to ship is not settled by anything read; no register was searched and no lawyer was asked. No file of the pack names a placement by the name that
the tradition gives it. The list of works is in [`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md), section "Vedic data sources of the built-in pack", and in `ATTRIBUTION.md` beside the pack. This is a plain-language
reading, not legal advice.

## Feng Shui pack: sources and licence status

The built-in pack `feng-shui-default` (MM.7) is hand-written data under `CC0-1.0`. It holds **names and numbers only**: the Eight Mansions directions by Kua number (the
eight names as names, with no grouping and no gloss), the 24 mountains with their spans, palaces and polarity, the Lo Shu palaces with the flight order and the nine star
names (number and colour), the nine 20-year periods, and the Tai Sui and Three Killings positions by year branch. The tables are facts of arithmetic and structure on which
two or more sources agree, each cited in its `source` note: popular Kua pages (the Eight Mansions table, checked by a structural rule), the Wikibooks book Feng Shui / Flying
Star Feng Shui (CC BY-SA) and English Wikipedia (CC BY-SA 4.0) for the order and polarity of the mountains and the flight order, the MIT repository
sunnyportal/xuan-kong-flying-stars, lunar-typescript (MIT, the 立春 table and the year and month pillars; its nine-star classes are never used), and the Qing 欽定協紀辨方書,
選擇紀要 and 入地眼全書 (public domain by age) for the Tai Sui and the Three Killings. **No sentence, no chart layout and no code of any of them is copied.** The test
fixtures were recomputed by Seshatlas's own arithmetic and credited ("equal to the chart published for this period and facing in the Wikibooks book Feng Shui / Flying Star
Feng Shui, CC BY-SA; recomputed, not copied"), as the owner decided on 2026-11-26 (question 1, answer a, of `docs/handoffs/mm-7-status.md`). Whether CC BY-SA text read to
check a table of numbers carries share-alike terms into the pack is not settled by anything read; the status file reads the CC BY-SA 4.0 to GPLv3 one-way compatibility and
the AGPLv3 section 13 combination as the path, and no lawyer was asked. The flight-direction and star-5 rules are fitted to the published charts and no text read states
them; the pack says so in its notes. The full list is in [`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md), section "Feng Shui data sources of the built-in pack", and in
`ATTRIBUTION.md` beside the pack. This is a plain-language reading, not legal advice.

## Numerology and gematria packs: sources and licence status

The built-in packs `numerology-default` and `gematria-default` (MM.3c) are hand-written data under `CC0-1.0`. They hold **letter values, sets of numbers, constants and the
Hebrew letters with their values only**: the Pythagorean and Chaldean letter tables, the sets of master numbers, the karmic debt numbers, the pinnacle ages and the bridge pairs,
and the 22 Hebrew letters with the values of five ciphers. **No meaning of any number or letter and no sentence of any book or web page is stored.** The owner decided on 2026-11-26
(question 1, answer a, of `docs/handoffs/mm-3c-status.md`) to ship both tables as facts of a system with their sources noted. The reasoning (the statute, two cases and what no source read says in terms) and its limits are in sections 2.1 to 2.3 of that file; this is a plain-language reading, not legal advice.

Public-domain sources (US, published before 1931): L. Dow Balliett, *The Philosophy of Numbers* (1908) and *The Day of Wisdom* (1917) for the Pythagorean grid and the published
examples used as fixtures; Sepharial, *The Kabala of Numbers* (1911), a pointer only; the 1906 Jewish Encyclopedia article "Gematria" for the Hebrew values and the total of
אליעזר. **The Chaldean table has no public-domain source read:** it is written from calculators that agree letter for letter (hamza1886/name-conversion-chaldean-numerology and
gr8monk3ys/numerology, GPL-3.0, numbers only; LanderTome/numerologyCalculator, "Commons Clause" source-available, facts only) and from a web page, with a later impression of
Cheiro (rights reserved, facts only) confirming part of it. amercans/pythagorean-numerology (MIT) supplies test vectors (values only; no code copied). The GPL values and the totals
of three web sources of gematria were captured once in the evidence step and are not run in the tests. Pages of worldnumerology.com, almanac.com and professionalnumerology.com were
read for the pinnacle, challenge, bridge and personal-year formulas (figures only); those formulas come from one lineage and the pack says so in its notes. The UNGEGN romanization
report (no licence statement found) was read for a draft format that is not shipped, and Wikipedia and Wiktionary (CC BY-SA 4.0) as pointers only: **nothing from them is in either pack** (no Latin-to-Hebrew table is shipped). **No trademark register was searched:**
the plain descriptive names of the numbers are used as labels, no brand name of a numerology service appears in any pack or string, and a search of the display names is still to do.
The full list is in [`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md), section "Numerology and gematria data sources of the built-in packs", and in `ATTRIBUTION.md` beside each pack.

## KP pack: sources and licence status

The built-in pack `kp-default` (MM.5c) is hand-written data under `CC0-1.0`. It holds **names and numbers only**: the twelve signs with their classical lords, the 27 nakshatra
names, the nine lords of the Vimshottari ring with their years (7, 20, 6, 10, 7, 18, 16, 19, 17: 120 in all) and the 249-part table of the zodiac in arcseconds. **The 249 rows are
derived by arithmetic from those proportions and re-derived row by row by a test; no table, text or code of any book or program is copied.** The order and the years of the nine
lords were read as facts in Brihat Parashara Hora Shastra (chapter 46; two English editions, one treated as in copyright and the other of unknown rights) and in four open-source
calculators that agree with them (PyJHora, AGPL-3.0; dashaflow, jyotishganit and jyotishyamitra, MIT): no sentence of any translation and no code, comment or table text of any
calculator is copied. The width of a nakshatra comes from Sewell and Dikshit, *The Indian Calendar* (1896, public domain by age). An open table of the same division (VedicAstro,
`KP_SL_Divisions.csv`; MIT claimed in `setup.py` with no LICENSE file in the tree) was compared by its numbers only, was found to be wrong at four boundaries by arithmetic, and is
**not copied and not run**; its notebooks were read as data once as a cross-check. **No book of K. S. Krishnamurti (the KP Reader volumes, assumed in copyright) was read and
nothing of them is used.** The Krishnamurti ayanamsa mode and the Placidus cusps come from the Swiss Ephemeris under its AGPL option (above), not from the pack. **No trademark
register was searched at the Indian register:** one search for a trademark on "Krishnamurti Paddhati" found only marks of Jiddu Krishnamurti's own works and an unrelated Indian
book-class application, and "KP" and "Krishnamurti Paddhati" are used as the plain name of a calculation. The full list is in [`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md), section
"KP data sources of the built-in pack", and in `ATTRIBUTION.md` beside the pack. This is a plain-language reading, not legal advice.

## "Only" or "or later": decided

Decided 2026-11-06: **`AGPL-3.0-or-later`** ([ADR-0059](adr/0059-agpl-3-or-later.md)). "Or later" lets users follow the FSF to a
future version of the AGPL. To change it again: the `"license"` fields, the About text, the OCI label (`deploy/Dockerfile`), `THIRD-PARTY-NOTICES` text
(`apps/server/scripts/notices.mjs`) and `AboutInfo.license` in `packages/core/src/api/views/about.ts`.
