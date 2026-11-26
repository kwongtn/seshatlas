# Attribution: Human Design chart-data pack

Pack `human-design-default`, version 1.0.0, licence `CC0-1.0`. Data only: the arithmetic (the design moment, the cutting of a longitude into
gate, line, colour, tone and base, the defined channels and centres, the areas, the profile and the cross) and the walk through the rule
tables are in `@seshatlas/core`. These are **numbers, neutral ids and structure only**; nothing is interpreted by the app.

**Seshatlas is not affiliated with or endorsed by Jovian Archive or any other party that claims rights in the Human Design System.** The pack
carries no name, title, description or text of the tradition (no name of a gate, channel, centre, type, authority or cross), no picture and no
text of any book or site. The label "Human Design" names what is computed and is used as a plain description.

The order of the 64 gates on the zodiac wheel, the centre of each gate, the 36 channels and the order of the rules were written from tables on which
three open-source calculators agree (ppo/pyhd and adamblvck/free-human-design, MIT; CReizner/SharpAstrology.HumanDesign, MIT; numbers only, no code
or text copied). The numbers 1 to 64 are the numbers of the hexagrams of the King Wen sequence. The origin of the arrangement in those calculators is
not traced, and nothing read says whether a fixed arrangement of facts and hexagram numbers is protectable: the pack licence is the owner's decision of
2026-11-26.

All files are hand-written; none is generated. A test (`packages/packs/human-design-pack.test.ts`) checks every table: the wheel is a permutation of the
numbers 1 to 64, the nine centres hold each gate once, the 36 channels join gates of different centres, the rule tables give exactly the ids the code
knows, and the 12 profile angles equal the arithmetic of the wheel.

- `wheel.yaml`: the start of the wheel (302.0 degrees of tropical longitude), the divisions (6, 6, 6 and 5) and the order of the 64 gate numbers.
- `centres.yaml`: nine centres with neutral ids `centre-1` to `centre-9`, in a fixed order, each with its gate numbers.
- `channels.yaml`: the 36 channels as pairs of gate numbers (`20-34`).
- `rules.yaml`: four ordered rule tables (two for the type, two for the authority) over ids; the words of the tradition are not stored.
- `crosses.yaml`: the angle id of each of the 12 profiles; the cross itself is computed.
- `schools.yaml`: the schools `default`, `type-narrow` and `authority-by-channel`, each naming one table of each kind.

## Sources

| Work | Used for | Terms |
|---|---|---|
| ppo/pyhd (https://github.com/ppo/pyhd), (c) 2025-present Pascal Polleunus | numbers checked as text: the wheel order, the centre of each gate, the 36 channel pairs, the gate numbers of the cross; the order of tests of the type and authority | MIT; nothing copied |
| adamblvck/free-human-design (https://github.com/adamblvck/free-human-design), (c) 2026 Adam Blvck / Blvck Studios | the wheel array, the gate-to-centre rows, and five test vectors (expected cells, numbers) used once to check the wheel start | MIT; nothing copied |
| CReizner/SharpAstrology.HumanDesign (https://github.com/CReizner/SharpAstrology.HumanDesign), (c) 2023 Christian Reizner | the order of tests of the type and authority; the profile-to-angle groups | MIT; nothing copied |
| MicFell/human_design_engine (https://github.com/MicFell/human_design_engine) | the 36 channel pairs and a derived gate map, as numbers read to check the table | GPL-3.0; **numbers only, no code and no text**; no part of it ships |
| The King Wen sequence of the I Ching | the meaning of the numbers 1 to 64 (hexagram numbers) | the numbering is a convention; no text used |
| Swiss Ephemeris (`sweph` 2.10.3-8) and its bundled data files | the computed fixtures of the tests, not the pack | AGPL option (`docs/LICENSING.md`) |
| English Wikipedia, the articles on Human Design and on the King Wen sequence | pointers only | CC BY-SA 4.0; **no text copied** |

Not used: jdempcy/hdkit (its table has conversion errors), any commercial astrology API, SDK or site, and any text, title, picture or terms of Jovian
Archive or of any book of the tradition. The marks and claimed works of the rights holder are never used in a key, an id or a string.

The wording of the Human Design tab (headings, row labels, Settings texts) is listed in `docs/WORDING-REVIEW.md`, section "MM.6 Human Design", so that a
native reader can check each Chinese word; no Chinese word of the tradition's vocabulary is written in the pack.
