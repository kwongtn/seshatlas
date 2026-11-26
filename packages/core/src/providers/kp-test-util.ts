// Test helper (not exported by the package): the draft pack `kp-default` of docs/handoffs/mm-5c-status.md section 6 as embedded
// YAML, byte for byte (the `source` notes included: each is under 600 characters), the probe sky of the status file (7.3: 1990-01-15
// 06:30 UT at a coordinate pair, the Krishnamurti zodiac; computed, not a published value) as a scripted ephemeris backend, and
// the births the provider tests use. The core tests read this, so they do not wait for the pack folder.
import { parse } from 'yaml';
import type { EntityBirth } from '../domain/entity.js';
import type { BodyResult, EphemerisBackend, HousesResult } from './ephemeris.js';
import type { ProviderInput } from './types.js';

export const KP_YAML: Record<string, string> = {
  method: `schema: seshatlas/method/v1
id: kp-default
version: 1.0.0
name: { en: "KP (Krishnamurti Paddhati): the 249-part table of sign, star, sub and sub-sub lords" }
description: { en: "The zodiac cut into 249 parts by the proportions of the Vimshottari years (each of the 27 nakshatras into nine sub parts, each sign boundary that falls inside a part cutting it in two), the nine lords with their years, the sign lords and the 27 nakshatra names, written out as data. Names and numbers only; nothing is interpreted." }
publisher: builtin
license:
  spdx: "CC0-1.0"
  note: "Names, numbers and arithmetic only. The table is derived from the Vimshottari proportions and re-derived row by row by a test; no table, text or code of any book or program is copied. See ATTRIBUTION.md."
adapter: kp
input_kind: chart
data:
  - ./schools.yaml
  - ./signs.yaml
  - ./nakshatras.yaml
  - ./proportions.yaml
  - ./table.yaml
`,
  schools: `# schools.yaml: the named schools. Each names the table it uses; a value the person set in Settings wins over the school.
# The node and the sub-sub switch are options, not schools. Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/kp-schools/v1
default: default
schools:
  default:
    name: { en: "Common" }
    description: { en: "The 249-part table derived from the Vimshottari proportions; the classical sign lords." }
    source: "The one table that every source read agrees on, apart from four boundaries of one open file that are wrong by arithmetic (mm-5c-status.md 3.1). No other table was found."
    table: default
`,
  signs: `# signs.yaml: the twelve signs in order from 0 degrees sidereal, each with its lord (the first level of a KP lookup).
# The lord is the classical one; nothing else about a sign is stored here. Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/kp-signs/v1
tables:
  default:
    name: { en: "The twelve signs and their lords" }
    source: "The order and the twelve names (Mesha to Meena) in two English editions of Brihat Parashara Hora Shastra, read 2026-11-26. The lords are the classical lordships, Mars for Mesha and Vrischika, Venus for Vrishabha and Tula, Mercury for Mithuna and Kanya, the Moon for Karka, the Sun for Simha, Jupiter for Dhanu and Meena, Saturn for Makara and Kumbha, on which every table read agrees (mm-5a-status.md 3.2). Facts only; no sentence of any edition is copied."
    signs:
      - { id: mesha, latin: Mesha, lord: mars }
      - { id: vrishabha, latin: Vrishabha, lord: venus }
      - { id: mithuna, latin: Mithuna, lord: mercury }
      - { id: karka, latin: Karka, lord: moon }
      - { id: simha, latin: Simha, lord: sun }
      - { id: kanya, latin: Kanya, lord: mercury }
      - { id: tula, latin: Tula, lord: venus }
      - { id: vrischika, latin: Vrischika, lord: mars }
      - { id: dhanu, latin: Dhanu, lord: jupiter }
      - { id: makara, latin: Makara, lord: saturn }
      - { id: kumbha, latin: Kumbha, lord: saturn }
      - { id: meena, latin: Meena, lord: jupiter }
`,
  nakshatras: `# nakshatras.yaml: the 27 nakshatras of equal width (13 degrees 20 minutes) from 0 degrees sidereal Aries; the same list as vedic-default.
# Only the names are stored: the lord of a nakshatra follows from proportions.yaml, and its position from table.yaml. Hand-written.
schema: seshatlas/kp-nakshatras/v1
tables:
  default:
    name: { en: "27 nakshatras" }
    source: "The 27 names in order from Ashvini to Revati, each 13 degrees 20 minutes from 0 degrees sidereal Aries: two English editions of Brihat Parashara Hora Shastra and Sewell and Dikshit, The Indian Calendar (1896, public domain), read 2026-11-26; the same list as the vedic-default pack (mm-5a-status.md 3.2). The spellings are the common Latin letters; the editions spell the same names differently."
    count: 27
    nakshatras:
      - { id: ashvini, latin: Ashvini }
      - { id: bharani, latin: Bharani }
      - { id: krittika, latin: Krittika }
      - { id: rohini, latin: Rohini }
      - { id: mrigashira, latin: Mrigashira }
      - { id: ardra, latin: Ardra }
      - { id: punarvasu, latin: Punarvasu }
      - { id: pushya, latin: Pushya }
      - { id: ashlesha, latin: Ashlesha }
      - { id: magha, latin: Magha }
      - { id: purva-phalguni, latin: Purva Phalguni }
      - { id: uttara-phalguni, latin: Uttara Phalguni }
      - { id: hasta, latin: Hasta }
      - { id: chitra, latin: Chitra }
      - { id: swati, latin: Swati }
      - { id: vishakha, latin: Vishakha }
      - { id: anuradha, latin: Anuradha }
      - { id: jyeshtha, latin: Jyeshtha }
      - { id: mula, latin: Mula }
      - { id: purva-ashadha, latin: Purva Ashadha }
      - { id: uttara-ashadha, latin: Uttara Ashadha }
      - { id: shravana, latin: Shravana }
      - { id: dhanishta, latin: Dhanishta }
      - { id: shatabhisha, latin: Shatabhisha }
      - { id: purva-bhadrapada, latin: Purva Bhadrapada }
      - { id: uttara-bhadrapada, latin: Uttara Bhadrapada }
      - { id: revati, latin: Revati }
`,
  proportions: `# proportions.yaml: the nine lords in ring order with the years whose proportions divide a whole into parts. The lord of nakshatra n (1 to 27) is the lord at
# position (first_star_lord + n - 1) modulo the length of the ring. The nine parts of a nakshatra (the sub parts) and the nine parts of a sub part (the sub-sub parts)
# start with the lord of the whole they divide and follow the ring, each part having the share years / total_years of the whole. Hand-written.
schema: seshatlas/kp-proportions/v1
tables:
  default:
    name: { en: "The nine lords and the proportions of their years" }
    source: "The order Ketu, Venus, Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury and the years 7, 20, 6, 10, 7, 18, 16, 19, 17 (120 in all): Brihat Parashara Hora Shastra chapter 46 verses 12 to 15 and four open-source calculators that agree (mm-5a-status.md 3.3). Ashvini belongs to the first lord. The same proportions divide a nakshatra into its sub parts and a sub part into its sub-sub parts: derived and checked here (mm-5c-status.md 3.1), no KP text was read."
    total_years: 120
    first_star_lord: 0
    lords:
      - { id: ketu, years: 7 }
      - { id: venus, years: 20 }
      - { id: sun, years: 6 }
      - { id: moon, years: 10 }
      - { id: mars, years: 7 }
      - { id: rahu, years: 18 }
      - { id: jupiter, years: 16 }
      - { id: saturn, years: 19 }
      - { id: mercury, years: 17 }
`,
  table: `# table.yaml: the 249-part table. A row is a stretch of the sidereal zodiac in ARCSECONDS from 0 degrees (1,296,000 round the circle): \`from\` (inclusive) to \`to\`
# (exclusive), the nakshatra \`nak\` (1 to 27) it lies in and its sub lord \`sub\`. The star lord follows from \`nak\` and proportions.yaml; the sign from \`from\`.
# \`whole\` is present only on a row that a sign boundary cut: the stretch of the whole sub part before the cut (the sub-sub parts divide that stretch).
# A longitude on a boundary belongs to the later row. The table is derived from proportions.yaml and checked row by row by a test. Hand-written.
schema: seshatlas/kp-table/v1
tables:
  default:
    name: { en: "The 249-part table" }
    source: "Derived in arcseconds from proportions.yaml: nakshatra n (0 to 26) is 48,000 arcseconds from n times 48,000; its nine sub parts start with the star lord and follow the ring, each 400 times its lord's years; a sign boundary (a multiple of 108,000) inside a sub part cuts it in two, six times (243 + 6 = 249 rows). A test re-derives every row. No table or book is copied; an open table read for a cross-check has four wrong boundaries (mm-5c-status.md 3.1) and is not used."
    unit: arcsecond
    total: 1296000
    rows:
      - { row: 1, from: 0, to: 2800, nak: 1, sub: ketu }
      - { row: 2, from: 2800, to: 10800, nak: 1, sub: venus }
      - { row: 3, from: 10800, to: 13200, nak: 1, sub: sun }
      - { row: 4, from: 13200, to: 17200, nak: 1, sub: moon }
      - { row: 5, from: 17200, to: 20000, nak: 1, sub: mars }
      - { row: 6, from: 20000, to: 27200, nak: 1, sub: rahu }
      - { row: 7, from: 27200, to: 33600, nak: 1, sub: jupiter }
      - { row: 8, from: 33600, to: 41200, nak: 1, sub: saturn }
      - { row: 9, from: 41200, to: 48000, nak: 1, sub: mercury }
      - { row: 10, from: 48000, to: 56000, nak: 2, sub: venus }
      - { row: 11, from: 56000, to: 58400, nak: 2, sub: sun }
      - { row: 12, from: 58400, to: 62400, nak: 2, sub: moon }
      - { row: 13, from: 62400, to: 65200, nak: 2, sub: mars }
      - { row: 14, from: 65200, to: 72400, nak: 2, sub: rahu }
      - { row: 15, from: 72400, to: 78800, nak: 2, sub: jupiter }
      - { row: 16, from: 78800, to: 86400, nak: 2, sub: saturn }
      - { row: 17, from: 86400, to: 93200, nak: 2, sub: mercury }
      - { row: 18, from: 93200, to: 96000, nak: 2, sub: ketu }
      - { row: 19, from: 96000, to: 98400, nak: 3, sub: sun }
      - { row: 20, from: 98400, to: 102400, nak: 3, sub: moon }
      - { row: 21, from: 102400, to: 105200, nak: 3, sub: mars }
      - { row: 22, from: 105200, to: 108000, nak: 3, sub: rahu, whole: [105200, 112400] }
      - { row: 23, from: 108000, to: 112400, nak: 3, sub: rahu, whole: [105200, 112400] }
      - { row: 24, from: 112400, to: 118800, nak: 3, sub: jupiter }
      - { row: 25, from: 118800, to: 126400, nak: 3, sub: saturn }
      - { row: 26, from: 126400, to: 133200, nak: 3, sub: mercury }
      - { row: 27, from: 133200, to: 136000, nak: 3, sub: ketu }
      - { row: 28, from: 136000, to: 144000, nak: 3, sub: venus }
      - { row: 29, from: 144000, to: 148000, nak: 4, sub: moon }
      - { row: 30, from: 148000, to: 150800, nak: 4, sub: mars }
      - { row: 31, from: 150800, to: 158000, nak: 4, sub: rahu }
      - { row: 32, from: 158000, to: 164400, nak: 4, sub: jupiter }
      - { row: 33, from: 164400, to: 172000, nak: 4, sub: saturn }
      - { row: 34, from: 172000, to: 178800, nak: 4, sub: mercury }
      - { row: 35, from: 178800, to: 181600, nak: 4, sub: ketu }
      - { row: 36, from: 181600, to: 189600, nak: 4, sub: venus }
      - { row: 37, from: 189600, to: 192000, nak: 4, sub: sun }
      - { row: 38, from: 192000, to: 194800, nak: 5, sub: mars }
      - { row: 39, from: 194800, to: 202000, nak: 5, sub: rahu }
      - { row: 40, from: 202000, to: 208400, nak: 5, sub: jupiter }
      - { row: 41, from: 208400, to: 216000, nak: 5, sub: saturn }
      - { row: 42, from: 216000, to: 222800, nak: 5, sub: mercury }
      - { row: 43, from: 222800, to: 225600, nak: 5, sub: ketu }
      - { row: 44, from: 225600, to: 233600, nak: 5, sub: venus }
      - { row: 45, from: 233600, to: 236000, nak: 5, sub: sun }
      - { row: 46, from: 236000, to: 240000, nak: 5, sub: moon }
      - { row: 47, from: 240000, to: 247200, nak: 6, sub: rahu }
      - { row: 48, from: 247200, to: 253600, nak: 6, sub: jupiter }
      - { row: 49, from: 253600, to: 261200, nak: 6, sub: saturn }
      - { row: 50, from: 261200, to: 268000, nak: 6, sub: mercury }
      - { row: 51, from: 268000, to: 270800, nak: 6, sub: ketu }
      - { row: 52, from: 270800, to: 278800, nak: 6, sub: venus }
      - { row: 53, from: 278800, to: 281200, nak: 6, sub: sun }
      - { row: 54, from: 281200, to: 285200, nak: 6, sub: moon }
      - { row: 55, from: 285200, to: 288000, nak: 6, sub: mars }
      - { row: 56, from: 288000, to: 294400, nak: 7, sub: jupiter }
      - { row: 57, from: 294400, to: 302000, nak: 7, sub: saturn }
      - { row: 58, from: 302000, to: 308800, nak: 7, sub: mercury }
      - { row: 59, from: 308800, to: 311600, nak: 7, sub: ketu }
      - { row: 60, from: 311600, to: 319600, nak: 7, sub: venus }
      - { row: 61, from: 319600, to: 322000, nak: 7, sub: sun }
      - { row: 62, from: 322000, to: 324000, nak: 7, sub: moon, whole: [322000, 326000] }
      - { row: 63, from: 324000, to: 326000, nak: 7, sub: moon, whole: [322000, 326000] }
      - { row: 64, from: 326000, to: 328800, nak: 7, sub: mars }
      - { row: 65, from: 328800, to: 336000, nak: 7, sub: rahu }
      - { row: 66, from: 336000, to: 343600, nak: 8, sub: saturn }
      - { row: 67, from: 343600, to: 350400, nak: 8, sub: mercury }
      - { row: 68, from: 350400, to: 353200, nak: 8, sub: ketu }
      - { row: 69, from: 353200, to: 361200, nak: 8, sub: venus }
      - { row: 70, from: 361200, to: 363600, nak: 8, sub: sun }
      - { row: 71, from: 363600, to: 367600, nak: 8, sub: moon }
      - { row: 72, from: 367600, to: 370400, nak: 8, sub: mars }
      - { row: 73, from: 370400, to: 377600, nak: 8, sub: rahu }
      - { row: 74, from: 377600, to: 384000, nak: 8, sub: jupiter }
      - { row: 75, from: 384000, to: 390800, nak: 9, sub: mercury }
      - { row: 76, from: 390800, to: 393600, nak: 9, sub: ketu }
      - { row: 77, from: 393600, to: 401600, nak: 9, sub: venus }
      - { row: 78, from: 401600, to: 404000, nak: 9, sub: sun }
      - { row: 79, from: 404000, to: 408000, nak: 9, sub: moon }
      - { row: 80, from: 408000, to: 410800, nak: 9, sub: mars }
      - { row: 81, from: 410800, to: 418000, nak: 9, sub: rahu }
      - { row: 82, from: 418000, to: 424400, nak: 9, sub: jupiter }
      - { row: 83, from: 424400, to: 432000, nak: 9, sub: saturn }
      - { row: 84, from: 432000, to: 434800, nak: 10, sub: ketu }
      - { row: 85, from: 434800, to: 442800, nak: 10, sub: venus }
      - { row: 86, from: 442800, to: 445200, nak: 10, sub: sun }
      - { row: 87, from: 445200, to: 449200, nak: 10, sub: moon }
      - { row: 88, from: 449200, to: 452000, nak: 10, sub: mars }
      - { row: 89, from: 452000, to: 459200, nak: 10, sub: rahu }
      - { row: 90, from: 459200, to: 465600, nak: 10, sub: jupiter }
      - { row: 91, from: 465600, to: 473200, nak: 10, sub: saturn }
      - { row: 92, from: 473200, to: 480000, nak: 10, sub: mercury }
      - { row: 93, from: 480000, to: 488000, nak: 11, sub: venus }
      - { row: 94, from: 488000, to: 490400, nak: 11, sub: sun }
      - { row: 95, from: 490400, to: 494400, nak: 11, sub: moon }
      - { row: 96, from: 494400, to: 497200, nak: 11, sub: mars }
      - { row: 97, from: 497200, to: 504400, nak: 11, sub: rahu }
      - { row: 98, from: 504400, to: 510800, nak: 11, sub: jupiter }
      - { row: 99, from: 510800, to: 518400, nak: 11, sub: saturn }
      - { row: 100, from: 518400, to: 525200, nak: 11, sub: mercury }
      - { row: 101, from: 525200, to: 528000, nak: 11, sub: ketu }
      - { row: 102, from: 528000, to: 530400, nak: 12, sub: sun }
      - { row: 103, from: 530400, to: 534400, nak: 12, sub: moon }
      - { row: 104, from: 534400, to: 537200, nak: 12, sub: mars }
      - { row: 105, from: 537200, to: 540000, nak: 12, sub: rahu, whole: [537200, 544400] }
      - { row: 106, from: 540000, to: 544400, nak: 12, sub: rahu, whole: [537200, 544400] }
      - { row: 107, from: 544400, to: 550800, nak: 12, sub: jupiter }
      - { row: 108, from: 550800, to: 558400, nak: 12, sub: saturn }
      - { row: 109, from: 558400, to: 565200, nak: 12, sub: mercury }
      - { row: 110, from: 565200, to: 568000, nak: 12, sub: ketu }
      - { row: 111, from: 568000, to: 576000, nak: 12, sub: venus }
      - { row: 112, from: 576000, to: 580000, nak: 13, sub: moon }
      - { row: 113, from: 580000, to: 582800, nak: 13, sub: mars }
      - { row: 114, from: 582800, to: 590000, nak: 13, sub: rahu }
      - { row: 115, from: 590000, to: 596400, nak: 13, sub: jupiter }
      - { row: 116, from: 596400, to: 604000, nak: 13, sub: saturn }
      - { row: 117, from: 604000, to: 610800, nak: 13, sub: mercury }
      - { row: 118, from: 610800, to: 613600, nak: 13, sub: ketu }
      - { row: 119, from: 613600, to: 621600, nak: 13, sub: venus }
      - { row: 120, from: 621600, to: 624000, nak: 13, sub: sun }
      - { row: 121, from: 624000, to: 626800, nak: 14, sub: mars }
      - { row: 122, from: 626800, to: 634000, nak: 14, sub: rahu }
      - { row: 123, from: 634000, to: 640400, nak: 14, sub: jupiter }
      - { row: 124, from: 640400, to: 648000, nak: 14, sub: saturn }
      - { row: 125, from: 648000, to: 654800, nak: 14, sub: mercury }
      - { row: 126, from: 654800, to: 657600, nak: 14, sub: ketu }
      - { row: 127, from: 657600, to: 665600, nak: 14, sub: venus }
      - { row: 128, from: 665600, to: 668000, nak: 14, sub: sun }
      - { row: 129, from: 668000, to: 672000, nak: 14, sub: moon }
      - { row: 130, from: 672000, to: 679200, nak: 15, sub: rahu }
      - { row: 131, from: 679200, to: 685600, nak: 15, sub: jupiter }
      - { row: 132, from: 685600, to: 693200, nak: 15, sub: saturn }
      - { row: 133, from: 693200, to: 700000, nak: 15, sub: mercury }
      - { row: 134, from: 700000, to: 702800, nak: 15, sub: ketu }
      - { row: 135, from: 702800, to: 710800, nak: 15, sub: venus }
      - { row: 136, from: 710800, to: 713200, nak: 15, sub: sun }
      - { row: 137, from: 713200, to: 717200, nak: 15, sub: moon }
      - { row: 138, from: 717200, to: 720000, nak: 15, sub: mars }
      - { row: 139, from: 720000, to: 726400, nak: 16, sub: jupiter }
      - { row: 140, from: 726400, to: 734000, nak: 16, sub: saturn }
      - { row: 141, from: 734000, to: 740800, nak: 16, sub: mercury }
      - { row: 142, from: 740800, to: 743600, nak: 16, sub: ketu }
      - { row: 143, from: 743600, to: 751600, nak: 16, sub: venus }
      - { row: 144, from: 751600, to: 754000, nak: 16, sub: sun }
      - { row: 145, from: 754000, to: 756000, nak: 16, sub: moon, whole: [754000, 758000] }
      - { row: 146, from: 756000, to: 758000, nak: 16, sub: moon, whole: [754000, 758000] }
      - { row: 147, from: 758000, to: 760800, nak: 16, sub: mars }
      - { row: 148, from: 760800, to: 768000, nak: 16, sub: rahu }
      - { row: 149, from: 768000, to: 775600, nak: 17, sub: saturn }
      - { row: 150, from: 775600, to: 782400, nak: 17, sub: mercury }
      - { row: 151, from: 782400, to: 785200, nak: 17, sub: ketu }
      - { row: 152, from: 785200, to: 793200, nak: 17, sub: venus }
      - { row: 153, from: 793200, to: 795600, nak: 17, sub: sun }
      - { row: 154, from: 795600, to: 799600, nak: 17, sub: moon }
      - { row: 155, from: 799600, to: 802400, nak: 17, sub: mars }
      - { row: 156, from: 802400, to: 809600, nak: 17, sub: rahu }
      - { row: 157, from: 809600, to: 816000, nak: 17, sub: jupiter }
      - { row: 158, from: 816000, to: 822800, nak: 18, sub: mercury }
      - { row: 159, from: 822800, to: 825600, nak: 18, sub: ketu }
      - { row: 160, from: 825600, to: 833600, nak: 18, sub: venus }
      - { row: 161, from: 833600, to: 836000, nak: 18, sub: sun }
      - { row: 162, from: 836000, to: 840000, nak: 18, sub: moon }
      - { row: 163, from: 840000, to: 842800, nak: 18, sub: mars }
      - { row: 164, from: 842800, to: 850000, nak: 18, sub: rahu }
      - { row: 165, from: 850000, to: 856400, nak: 18, sub: jupiter }
      - { row: 166, from: 856400, to: 864000, nak: 18, sub: saturn }
      - { row: 167, from: 864000, to: 866800, nak: 19, sub: ketu }
      - { row: 168, from: 866800, to: 874800, nak: 19, sub: venus }
      - { row: 169, from: 874800, to: 877200, nak: 19, sub: sun }
      - { row: 170, from: 877200, to: 881200, nak: 19, sub: moon }
      - { row: 171, from: 881200, to: 884000, nak: 19, sub: mars }
      - { row: 172, from: 884000, to: 891200, nak: 19, sub: rahu }
      - { row: 173, from: 891200, to: 897600, nak: 19, sub: jupiter }
      - { row: 174, from: 897600, to: 905200, nak: 19, sub: saturn }
      - { row: 175, from: 905200, to: 912000, nak: 19, sub: mercury }
      - { row: 176, from: 912000, to: 920000, nak: 20, sub: venus }
      - { row: 177, from: 920000, to: 922400, nak: 20, sub: sun }
      - { row: 178, from: 922400, to: 926400, nak: 20, sub: moon }
      - { row: 179, from: 926400, to: 929200, nak: 20, sub: mars }
      - { row: 180, from: 929200, to: 936400, nak: 20, sub: rahu }
      - { row: 181, from: 936400, to: 942800, nak: 20, sub: jupiter }
      - { row: 182, from: 942800, to: 950400, nak: 20, sub: saturn }
      - { row: 183, from: 950400, to: 957200, nak: 20, sub: mercury }
      - { row: 184, from: 957200, to: 960000, nak: 20, sub: ketu }
      - { row: 185, from: 960000, to: 962400, nak: 21, sub: sun }
      - { row: 186, from: 962400, to: 966400, nak: 21, sub: moon }
      - { row: 187, from: 966400, to: 969200, nak: 21, sub: mars }
      - { row: 188, from: 969200, to: 972000, nak: 21, sub: rahu, whole: [969200, 976400] }
      - { row: 189, from: 972000, to: 976400, nak: 21, sub: rahu, whole: [969200, 976400] }
      - { row: 190, from: 976400, to: 982800, nak: 21, sub: jupiter }
      - { row: 191, from: 982800, to: 990400, nak: 21, sub: saturn }
      - { row: 192, from: 990400, to: 997200, nak: 21, sub: mercury }
      - { row: 193, from: 997200, to: 1000000, nak: 21, sub: ketu }
      - { row: 194, from: 1000000, to: 1008000, nak: 21, sub: venus }
      - { row: 195, from: 1008000, to: 1012000, nak: 22, sub: moon }
      - { row: 196, from: 1012000, to: 1014800, nak: 22, sub: mars }
      - { row: 197, from: 1014800, to: 1022000, nak: 22, sub: rahu }
      - { row: 198, from: 1022000, to: 1028400, nak: 22, sub: jupiter }
      - { row: 199, from: 1028400, to: 1036000, nak: 22, sub: saturn }
      - { row: 200, from: 1036000, to: 1042800, nak: 22, sub: mercury }
      - { row: 201, from: 1042800, to: 1045600, nak: 22, sub: ketu }
      - { row: 202, from: 1045600, to: 1053600, nak: 22, sub: venus }
      - { row: 203, from: 1053600, to: 1056000, nak: 22, sub: sun }
      - { row: 204, from: 1056000, to: 1058800, nak: 23, sub: mars }
      - { row: 205, from: 1058800, to: 1066000, nak: 23, sub: rahu }
      - { row: 206, from: 1066000, to: 1072400, nak: 23, sub: jupiter }
      - { row: 207, from: 1072400, to: 1080000, nak: 23, sub: saturn }
      - { row: 208, from: 1080000, to: 1086800, nak: 23, sub: mercury }
      - { row: 209, from: 1086800, to: 1089600, nak: 23, sub: ketu }
      - { row: 210, from: 1089600, to: 1097600, nak: 23, sub: venus }
      - { row: 211, from: 1097600, to: 1100000, nak: 23, sub: sun }
      - { row: 212, from: 1100000, to: 1104000, nak: 23, sub: moon }
      - { row: 213, from: 1104000, to: 1111200, nak: 24, sub: rahu }
      - { row: 214, from: 1111200, to: 1117600, nak: 24, sub: jupiter }
      - { row: 215, from: 1117600, to: 1125200, nak: 24, sub: saturn }
      - { row: 216, from: 1125200, to: 1132000, nak: 24, sub: mercury }
      - { row: 217, from: 1132000, to: 1134800, nak: 24, sub: ketu }
      - { row: 218, from: 1134800, to: 1142800, nak: 24, sub: venus }
      - { row: 219, from: 1142800, to: 1145200, nak: 24, sub: sun }
      - { row: 220, from: 1145200, to: 1149200, nak: 24, sub: moon }
      - { row: 221, from: 1149200, to: 1152000, nak: 24, sub: mars }
      - { row: 222, from: 1152000, to: 1158400, nak: 25, sub: jupiter }
      - { row: 223, from: 1158400, to: 1166000, nak: 25, sub: saturn }
      - { row: 224, from: 1166000, to: 1172800, nak: 25, sub: mercury }
      - { row: 225, from: 1172800, to: 1175600, nak: 25, sub: ketu }
      - { row: 226, from: 1175600, to: 1183600, nak: 25, sub: venus }
      - { row: 227, from: 1183600, to: 1186000, nak: 25, sub: sun }
      - { row: 228, from: 1186000, to: 1188000, nak: 25, sub: moon, whole: [1186000, 1190000] }
      - { row: 229, from: 1188000, to: 1190000, nak: 25, sub: moon, whole: [1186000, 1190000] }
      - { row: 230, from: 1190000, to: 1192800, nak: 25, sub: mars }
      - { row: 231, from: 1192800, to: 1200000, nak: 25, sub: rahu }
      - { row: 232, from: 1200000, to: 1207600, nak: 26, sub: saturn }
      - { row: 233, from: 1207600, to: 1214400, nak: 26, sub: mercury }
      - { row: 234, from: 1214400, to: 1217200, nak: 26, sub: ketu }
      - { row: 235, from: 1217200, to: 1225200, nak: 26, sub: venus }
      - { row: 236, from: 1225200, to: 1227600, nak: 26, sub: sun }
      - { row: 237, from: 1227600, to: 1231600, nak: 26, sub: moon }
      - { row: 238, from: 1231600, to: 1234400, nak: 26, sub: mars }
      - { row: 239, from: 1234400, to: 1241600, nak: 26, sub: rahu }
      - { row: 240, from: 1241600, to: 1248000, nak: 26, sub: jupiter }
      - { row: 241, from: 1248000, to: 1254800, nak: 27, sub: mercury }
      - { row: 242, from: 1254800, to: 1257600, nak: 27, sub: ketu }
      - { row: 243, from: 1257600, to: 1265600, nak: 27, sub: venus }
      - { row: 244, from: 1265600, to: 1268000, nak: 27, sub: sun }
      - { row: 245, from: 1268000, to: 1272000, nak: 27, sub: moon }
      - { row: 246, from: 1272000, to: 1274800, nak: 27, sub: mars }
      - { row: 247, from: 1274800, to: 1282000, nak: 27, sub: rahu }
      - { row: 248, from: 1282000, to: 1288400, nak: 27, sub: jupiter }
      - { row: 249, from: 1288400, to: 1296000, nak: 27, sub: saturn }
`,
};

/** The data files as `LoadedMethod.data` holds them: every file parsed, keyed by its path in the pack (`method.yaml` is not one). */
export const kpFiles = (): Record<string, Record<string, unknown>> =>
  Object.fromEntries(
    Object.entries(KP_YAML)
      .filter(([k]) => k !== 'method')
      .map(([k, v]) => [`./${k}.yaml`, parse(v) as Record<string, unknown>]),
  );

// ---- the probe chart as a scripted ephemeris backend ----

/** The probe instant of the status file (7.3): 1990-01-15 06:30 UT, 12:00 in Asia/Kolkata. */
export const PROBE_MS = Date.UTC(1990, 0, 15, 6, 30);
/** A coordinate pair, not a person's place. */
export const PLACE = { lat: 26.7922, lon: 82.1998 } as const;
/** Tromso, a coordinate pair inside the polar circle (Placidus is undefined there). */
export const POLAR = { lat: 69.65, lon: 18.96 } as const;
/** The Krishnamurti zodiac of the probe, as printed in status 7.3 (4 decimals; `computed, not a published value`). */
export const SKY: Record<string, number> = {
  sun: 271.2203,
  moon: 141.0062,
  mars: 236.1214,
  mercury: 257.889,
  jupiter: 69.7684,
  venus: 277.1969,
  saturn: 263.6629,
  true_node: 292.9481,
  mean_node: 294.0814,
};
/** The twelve Placidus cusps of the probe, as printed in status 7.3 (cusp 1 first). */
export const CUSPS = [
  9.12, 39.9458, 64.8771, 88.7383, 115.4947, 148.9221, 189.12, 219.9458, 244.8771, 268.7383,
  295.4947, 328.9221,
];
export const AYANAMSA_AT_PROBE = 23.624602;
/** The cusps inside the polar circle: Porphyry, with the two values the status gives (cusp 1 216.618, cusp 10 209.680) and the rest equal steps (computed, not a published value). */
export const POLAR_CUSPS = Array.from({ length: 12 }, (_, i) => (216.618 + 30 * i) % 360);

/** A stand-in for Swiss that gives the probe sky at every instant and the probe cusps at the place of the probe. */
export function probeBackend(over: Partial<EphemerisBackend> = {}): EphemerisBackend {
  return {
    id: 'scripted',
    version: '1',
    data: 'scripted',
    body({ body, ayanamsa }): BodyResult {
      const lon = SKY[body];
      if (lon === undefined || ayanamsa !== 'krishnamurti')
        return { ok: false, reason: 'unsupported' };
      return { ok: true, lon, lat: 0, speed: 1, mode: 'scripted' };
    },
    houses({ system, lat, ayanamsa }): HousesResult {
      if (system !== 'placidus' || ayanamsa !== 'krishnamurti')
        return { ok: false, reason: 'unsupported' };
      const polar = Math.abs(lat) > 66.5;
      const cusps = polar ? POLAR_CUSPS : CUSPS;
      return {
        ok: true,
        used: polar ? 'porphyry' : 'placidus',
        cusps,
        asc: cusps[0] as number,
        mc: cusps[9] as number,
        vertex: 0,
        mode: 'scripted',
      };
    },
    ayanamsa: (_jd, mode) => (mode === 'krishnamurti' ? AYANAMSA_AT_PROBE : null),
    ...over,
  };
}

export const birthOf = (over: Partial<EntityBirth> = {}): EntityBirth => ({
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { ...PLACE },
  ...over,
});
export const probeInput = (
  b: EntityBirth | null = birthOf(),
  occurred_at = '1990-01-15T12:00:00+05:30',
): ProviderInput => ({ occurred_at, tz: 'Asia/Kolkata', birth: b });
