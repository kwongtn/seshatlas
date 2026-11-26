// Generated once from the two status files (copied, never edited by hand): the draft pack YAML of MM.5b and MM.5d.
// Test data only; the built-in pack files are the pack-writer's and a test compares the two.

/** vargas.yaml as drafted in docs/handoffs/mm-5b-status.md section 6.1. */
export const VARGAS_YAML = `# vargas.yaml: the divisional charts (vargas) as data. Each sign of 30 degrees is divided into parts, and each part gives a sign (a NAME of a division and nothing more).
# Closed vocabulary (the code knows these words and no others; a key that is not listed is refused; no rule refers to another rule and none holds an expression):
#   \`by\`   how a natal sign is classed: \`all\` (one class, \`all\`), \`parity\` (\`odd\`, \`even\`; Aries is 1, so odd = 1, 3, 5 ...), \`modality\` (\`movable\`, \`fixed\`, \`dual\`),
#          \`element\` (\`fire\`, \`earth\`, \`air\`, \`water\`) or \`sign\` (a list of twelve values in the order of the signs, Aries first). A class map holds exactly the classes of its \`by\`.
#   equal parts: \`parts\` (1 to 60, the sign is cut into this many equal parts), \`step\` (1 to 11: signs advanced from one part to the next) and exactly one start:
#          \`start_from_natal\` (the number of the sign counted from the natal sign, 1 = the natal sign itself, 9 = the ninth from it) or \`start_sign\` (a fixed sign, 1 = Aries,
#          whatever the natal sign), each chosen by the class of the natal sign. The part k (counted from 0) gives the sign (start + k x step) modulo 12.
#   ranges: for each class a list of \`{ to, sign }\`, \`to\` in degrees, strictly increasing, the last 30; a range holds from (the previous \`to\`, 0 for the first) up to but not including \`to\`.
# The part of a longitude is floor(degree in the sign x parts / 30) on the unrounded longitude, a boundary belongs to the later part. Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-vargas/v1
names:
  - { varga: 1, latin: Rashi }
  - { varga: 2, latin: Hora }
  - { varga: 3, latin: Drekkana }
  - { varga: 4, latin: Chaturthamsa }
  - { varga: 7, latin: Saptamsa }
  - { varga: 9, latin: Navamsa }
  - { varga: 10, latin: Dashamsa }
  - { varga: 12, latin: Dwadashamsa }
  - { varga: 16, latin: Shodashamsa }
  - { varga: 20, latin: Vimshamsa }
  - { varga: 24, latin: Chaturvimshamsa }
  - { varga: 27, latin: Saptavimshamsa }
  - { varga: 30, latin: Trimshamsa }
  - { varga: 40, latin: Khavedamsa }
  - { varga: 45, latin: Akshavedamsa }
  - { varga: 60, latin: Shashtiamsa }
sets:
  - id: shodasavarga
    latin: Shodasavarga
    default: true
    vargas: [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60]
    source: "The sixteen divisions that Brihat Parashara Hora Shastra chapter 6 names, in two English editions (R. Santhanam, 1984; an English text of an unnamed translator), read 2026-11-26; the same sixteen are the keys of the Shodasavarga table of PyJHora (AGPL-3.0)."
  - id: dashavarga
    latin: Dashavarga
    vargas: [1, 2, 3, 7, 9, 10, 12, 16, 30, 60]
    source: "The ten divisions of the chapter 6 verse on the Dashavarga: the Saptavarga with the Dashamsa, the Shodashamsa and the Shashtiamsa (the English text of an unnamed translator, read 2026-11-26; the same keys in PyJHora, AGPL-3.0)."
  - id: saptavarga
    latin: Saptavarga
    vargas: [1, 2, 3, 7, 9, 12, 30]
    source: "The seven divisions: the Shadvarga with the Saptamsa (chapter 6 verses on the Shadvarga and the Saptavarga, the English text of an unnamed translator, read 2026-11-26; Wikipedia 'Varga (astrology)', a pointer)."
  - id: shadvarga
    latin: Shadvarga
    vargas: [1, 2, 3, 9, 12, 30]
    source: "The six divisions: Rashi, Hora, Drekkana, Navamsa, Dwadashamsa and Trimshamsa (the same verses; the same keys in PyJHora, AGPL-3.0)."
tables:
  bphs:
    name: { en: "Brihat Parashara Hora Shastra, chapter 6" }
    default: true
    source: "Brihat Parashara Hora Shastra chapter 6 (parts, the sign each division starts from, the ranges of the Trimshamsa), in two English editions (R. Santhanam, Ranjan Publications, 1984, vol. I; an English text of an unnamed translator), read 2026-11-26; the Shashtiamsa as the worked note of the Santhanam edition counts it (from the natal sign). The rules agree with PyJHora (AGPL-3.0), jyotishganit (MIT), VedAstro (MIT, tables after K. S. Charak) and Maitreya (GPL-2.0-or-later), read as text. Facts only: no sentence of any edition is copied."
    rules:
      - { varga: 1, parts: 1, step: 1, by: all, start_from_natal: { all: 1 }, source: "The sign itself." }
      - { varga: 2, by: parity, ranges: { odd: [ { to: 15, sign: 5 }, { to: 30, sign: 4 } ], even: [ { to: 15, sign: 4 }, { to: 30, sign: 5 } ] }, source: "Two halves of 15 degrees: Leo then Cancer in an odd sign, Cancer then Leo in an even sign." }
      - { varga: 3, parts: 3, step: 4, by: all, start_from_natal: { all: 1 }, source: "The sign itself, the fifth and the ninth from it." }
      - { varga: 4, parts: 4, step: 3, by: all, start_from_natal: { all: 1 }, source: "The sign itself, the fourth, the seventh and the tenth from it." }
      - { varga: 7, parts: 7, step: 1, by: parity, start_from_natal: { odd: 1, even: 7 }, source: "From the sign itself in an odd sign, from the seventh from it in an even sign." }
      - { varga: 9, parts: 9, step: 1, by: modality, start_from_natal: { movable: 1, fixed: 9, dual: 5 }, source: "From the sign itself in a movable sign, the ninth from it in a fixed sign, the fifth from it in a dual sign." }
      - { varga: 10, parts: 10, step: 1, by: parity, start_from_natal: { odd: 1, even: 9 }, source: "From the sign itself in an odd sign, from the ninth from it in an even sign." }
      - { varga: 12, parts: 12, step: 1, by: all, start_from_natal: { all: 1 }, source: "From the sign itself, the twelve signs in turn." }
      - { varga: 16, parts: 16, step: 1, by: modality, start_sign: { movable: 1, fixed: 5, dual: 9 }, source: "From Aries in a movable sign, from Leo in a fixed sign, from Sagittarius in a dual sign." }
      - { varga: 20, parts: 20, step: 1, by: modality, start_sign: { movable: 1, fixed: 9, dual: 5 }, source: "From Aries in a movable sign, from Sagittarius in a fixed sign, from Leo in a dual sign." }
      - { varga: 24, parts: 24, step: 1, by: parity, start_sign: { odd: 5, even: 4 }, source: "From Leo in an odd sign, from Cancer in an even sign." }
      - { varga: 27, parts: 27, step: 1, by: element, start_sign: { fire: 1, earth: 4, air: 7, water: 10 }, source: "From Aries for a fire sign, Cancer for earth, Libra for air, Capricorn for water (the note of the Santhanam edition)." }
      - { varga: 30, by: parity, ranges: { odd: [ { to: 5, sign: 1 }, { to: 10, sign: 11 }, { to: 18, sign: 9 }, { to: 25, sign: 3 }, { to: 30, sign: 7 } ], even: [ { to: 5, sign: 2 }, { to: 12, sign: 6 }, { to: 20, sign: 12 }, { to: 25, sign: 10 }, { to: 30, sign: 8 } ] }, source: "Five ranges of 5, 5, 8, 7 and 5 degrees in an odd sign (Aries, Aquarius, Sagittarius, Gemini, Libra) and of 5, 7, 8, 5 and 5 degrees in an even sign (Taurus, Virgo, Pisces, Capricorn, Scorpio)." }
      - { varga: 40, parts: 40, step: 1, by: parity, start_sign: { odd: 1, even: 7 }, source: "From Aries in an odd sign, from Libra in an even sign." }
      - { varga: 45, parts: 45, step: 1, by: modality, start_sign: { movable: 1, fixed: 5, dual: 9 }, source: "From Aries in a movable sign, from Leo in a fixed sign, from Sagittarius in a dual sign." }
      - { varga: 60, parts: 60, step: 1, by: all, start_from_natal: { all: 1 }, source: "Sixty parts of 30 arcminutes, counted from the natal sign (the worked note of the Santhanam edition)." }
  d60-from-aries:
    name: { en: "Shashtiamsa counted from Aries" }
    source: "The Shashtiamsa read as the verse words it, which leaves the natal sign out: the sixty parts of a sign are counted from Aries (the English text of an unnamed translator, read 2026-11-26). moira (MIT) takes it as its default and PyJHora (AGPL-3.0) offers it as its method 2. The other count, from the natal sign, is the default of this pack."
    rules:
      - { varga: 60, parts: 60, step: 1, by: all, start_sign: { all: 1 }, source: "Sixty parts of 30 arcminutes, counted from Aries whatever the natal sign." }
  d2-parivritti:
    name: { en: "Hora as PyJHora gives it by default" }
    source: "The Hora as PyJHora's default method cuts it (its function parivritti_even_reverse, AGPL-3.0, utils.py, read as text 2026-11-26): the halves of the signs take the signs in turn, Aries Aries and Taurus, Taurus Cancer and Gemini, Gemini Leo and Virgo, with the even signs reversed. It cites a textbook of P. V. R. Narasimha Rao and the Jagannatha Hora program, neither read. One library only; the Hora of Leo and Cancer is the default of this pack."
    rules:
      - varga: 2
        by: sign
        ranges:
          - [ { to: 15, sign: 1 }, { to: 30, sign: 2 } ]
          - [ { to: 15, sign: 4 }, { to: 30, sign: 3 } ]
          - [ { to: 15, sign: 5 }, { to: 30, sign: 6 } ]
          - [ { to: 15, sign: 8 }, { to: 30, sign: 7 } ]
          - [ { to: 15, sign: 9 }, { to: 30, sign: 10 } ]
          - [ { to: 15, sign: 12 }, { to: 30, sign: 11 } ]
          - [ { to: 15, sign: 1 }, { to: 30, sign: 2 } ]
          - [ { to: 15, sign: 4 }, { to: 30, sign: 3 } ]
          - [ { to: 15, sign: 5 }, { to: 30, sign: 6 } ]
          - [ { to: 15, sign: 8 }, { to: 30, sign: 7 } ]
          - [ { to: 15, sign: 9 }, { to: 30, sign: 10 } ]
          - [ { to: 15, sign: 12 }, { to: 30, sign: 11 } ]
        source: "Twelve rows in the order of the signs, each two halves."
`;

/** the held rows D5, D6, D8, D11 of section 6.2 (not in the built-in pack). */
export const HELD_VARGAS_YAML = `# held.yaml: rows that are NOT in the built-in pack (owner question 3). The four varga below are not among the sixteen of Brihat Parashara Hora Shastra chapter 6; Wikipedia
# (a pointer) attributes them to Jaimini and names no text. They are written in the same vocabulary, so adopting them is a change of data (and, for the Ekadashamsa, of \`by: sign\`).
# If adopted they join \`names\` and the \`bphs\` table's \`rules\`, and a set of the pack's own naming (the four names of the tradition's lists do not contain them).
names:
  - { varga: 5, latin: Panchamsa }
  - { varga: 6, latin: Shashthamsa }
  - { varga: 8, latin: Ashtamsa }
  - { varga: 11, latin: Ekadashamsa }
rules:
  - { varga: 5, by: parity, ranges: { odd: [ { to: 6, sign: 1 }, { to: 12, sign: 11 }, { to: 18, sign: 9 }, { to: 24, sign: 3 }, { to: 30, sign: 7 } ], even: [ { to: 6, sign: 2 }, { to: 12, sign: 6 }, { to: 18, sign: 12 }, { to: 24, sign: 10 }, { to: 30, sign: 8 } ] }, source: "Five parts of 6 degrees; the signs are those of the Trimshamsa sequence (Aries, Aquarius, Sagittarius, Gemini, Libra in an odd sign; Taurus, Virgo, Pisces, Capricorn, Scorpio in an even sign). PyJHora (AGPL-3.0, const.py, panchamsa_odd_signs and panchamsa_even_signs) only; no other library and no text read." }
  - { varga: 6, parts: 6, step: 1, by: parity, start_sign: { odd: 1, even: 7 }, source: "Six parts of 5 degrees from Aries in an odd sign and from Libra in an even sign. PyJHora (AGPL-3.0), Maitreya (GPL-2.0-or-later) and moira (MIT) agree; no classical text was read." }
  - { varga: 8, parts: 8, step: 1, by: modality, start_sign: { movable: 1, fixed: 9, dual: 5 }, source: "Eight parts of 3 degrees 45 minutes from Aries in a movable sign, Sagittarius in a fixed sign and Leo in a dual sign. PyJHora, Maitreya and moira agree; no classical text was read." }
  - { varga: 11, parts: 11, step: 1, by: sign, start_sign: [ 1, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2 ], source: "Eleven parts, the first at the mirror of the natal sign (Aries Aries, Taurus Pisces, Gemini Aquarius, Cancer Capricorn ...). PyJHora's default method only (equal to its rule that multiplies the longitude by 11); its second method counts the other way. No classical text was read." }
`;

/** ashtakavarga.yaml as drafted in docs/handoffs/mm-5d-status.md section 6.2. */
export const ASHTAKAVARGA_YAML = `# ashtakavarga.yaml: for each of eight targets (the seven grahas from the Sun to Saturn, and the Lagna) and each of eight sources (the same eight), the houses counted
# inclusively from the sign of the source (house 1 is the source's own sign) that give one point to the sign they fall in. A table lists 64 rows; a table with a \`base\`
# lists only the rows that replace its base's. \`totals\` is the sum of the houses of each target (the loader checks it). Names and numbers only: nothing is said about a count.
# Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-ashtakavarga/v1
default: pvr-form
tables:
  pvr-form:
    name: { en: "Houses that give a point: the form that reproduces three printed examples" }
    source: "PyJHora (AGPL-3.0, const.py, ashtaka_varga_dict) and vedic-astrology-toolkit (AGPL-3.0-or-later, ashtakavarga.py) hold these 64 lists plus eight for the Lagna as target, read 2026-11-26; their counts reproduce the rows and sums that PyJHora's tests print for three examples of a book by P. V. R. Narasimha Rao (the book not read). An English text of Brihat Parashara Hora Shastra, chapter 66 (rights unknown), agrees in 758 of 760 cells, among them the four lists that the other table changes; it differs at Mars from Venus house 2 and Mars from Saturn house 5. Facts only; no sentence copied."
    totals: { sun: 48, moon: 49, mars: 39, mercury: 54, jupiter: 56, venus: 52, saturn: 39, lagna: 49 }
    rows:
      - { target: sun, from: sun, houses: [1, 2, 4, 7, 8, 9, 10, 11] }
      - { target: sun, from: moon, houses: [3, 6, 10, 11] }
      - { target: sun, from: mars, houses: [1, 2, 4, 7, 8, 9, 10, 11] }
      - { target: sun, from: mercury, houses: [3, 5, 6, 9, 10, 11, 12] }
      - { target: sun, from: jupiter, houses: [5, 6, 9, 11] }
      - { target: sun, from: venus, houses: [6, 7, 12] }
      - { target: sun, from: saturn, houses: [1, 2, 4, 7, 8, 9, 10, 11] }
      - { target: sun, from: lagna, houses: [3, 4, 6, 10, 11, 12] }
      - { target: moon, from: sun, houses: [3, 6, 7, 8, 10, 11] }
      - { target: moon, from: moon, houses: [1, 3, 6, 7, 9, 10, 11] }
      - { target: moon, from: mars, houses: [2, 3, 5, 6, 10, 11] }
      - { target: moon, from: mercury, houses: [1, 3, 4, 5, 7, 8, 10, 11] }
      - { target: moon, from: jupiter, houses: [1, 2, 4, 7, 8, 10, 11] }
      - { target: moon, from: venus, houses: [3, 4, 5, 7, 9, 10, 11] }
      - { target: moon, from: saturn, houses: [3, 5, 6, 11] }
      - { target: moon, from: lagna, houses: [3, 6, 10, 11] }
      - { target: mars, from: sun, houses: [3, 5, 6, 10, 11] }
      - { target: mars, from: moon, houses: [3, 6, 11] }
      - { target: mars, from: mars, houses: [1, 2, 4, 7, 8, 10, 11] }
      - { target: mars, from: mercury, houses: [3, 5, 6, 11] }
      - { target: mars, from: jupiter, houses: [6, 10, 11, 12] }
      - { target: mars, from: venus, houses: [6, 8, 11, 12] }
      - { target: mars, from: saturn, houses: [1, 4, 7, 8, 9, 10, 11] }
      - { target: mars, from: lagna, houses: [1, 3, 6, 10, 11] }
      - { target: mercury, from: sun, houses: [5, 6, 9, 11, 12] }
      - { target: mercury, from: moon, houses: [2, 4, 6, 8, 10, 11] }
      - { target: mercury, from: mars, houses: [1, 2, 4, 7, 8, 9, 10, 11] }
      - { target: mercury, from: mercury, houses: [1, 3, 5, 6, 9, 10, 11, 12] }
      - { target: mercury, from: jupiter, houses: [6, 8, 11, 12] }
      - { target: mercury, from: venus, houses: [1, 2, 3, 4, 5, 8, 9, 11] }
      - { target: mercury, from: saturn, houses: [1, 2, 4, 7, 8, 9, 10, 11] }
      - { target: mercury, from: lagna, houses: [1, 2, 4, 6, 8, 10, 11] }
      - { target: jupiter, from: sun, houses: [1, 2, 3, 4, 7, 8, 9, 10, 11] }
      - { target: jupiter, from: moon, houses: [2, 5, 7, 9, 11] }
      - { target: jupiter, from: mars, houses: [1, 2, 4, 7, 8, 10, 11] }
      - { target: jupiter, from: mercury, houses: [1, 2, 4, 5, 6, 9, 10, 11] }
      - { target: jupiter, from: jupiter, houses: [1, 2, 3, 4, 7, 8, 10, 11] }
      - { target: jupiter, from: venus, houses: [2, 5, 6, 9, 10, 11] }
      - { target: jupiter, from: saturn, houses: [3, 5, 6, 12] }
      - { target: jupiter, from: lagna, houses: [1, 2, 4, 5, 6, 7, 9, 10, 11] }
      - { target: venus, from: sun, houses: [8, 11, 12] }
      - { target: venus, from: moon, houses: [1, 2, 3, 4, 5, 8, 9, 11, 12] }
      - { target: venus, from: mars, houses: [3, 4, 6, 9, 11, 12] }
      - { target: venus, from: mercury, houses: [3, 5, 6, 9, 11] }
      - { target: venus, from: jupiter, houses: [5, 8, 9, 10, 11] }
      - { target: venus, from: venus, houses: [1, 2, 3, 4, 5, 8, 9, 10, 11] }
      - { target: venus, from: saturn, houses: [3, 4, 5, 8, 9, 10, 11] }
      - { target: venus, from: lagna, houses: [1, 2, 3, 4, 5, 8, 9, 11] }
      - { target: saturn, from: sun, houses: [1, 2, 4, 7, 8, 10, 11] }
      - { target: saturn, from: moon, houses: [3, 6, 11] }
      - { target: saturn, from: mars, houses: [3, 5, 6, 10, 11, 12] }
      - { target: saturn, from: mercury, houses: [6, 8, 9, 10, 11, 12] }
      - { target: saturn, from: jupiter, houses: [5, 6, 11, 12] }
      - { target: saturn, from: venus, houses: [6, 11, 12] }
      - { target: saturn, from: saturn, houses: [3, 5, 6, 11] }
      - { target: saturn, from: lagna, houses: [1, 3, 4, 6, 10, 11] }
      - { target: lagna, from: sun, houses: [3, 4, 6, 10, 11, 12] }
      - { target: lagna, from: moon, houses: [3, 6, 10, 11, 12] }
      - { target: lagna, from: mars, houses: [1, 3, 6, 10, 11] }
      - { target: lagna, from: mercury, houses: [1, 2, 4, 6, 8, 10, 11] }
      - { target: lagna, from: jupiter, houses: [1, 2, 4, 5, 6, 7, 9, 10, 11] }
      - { target: lagna, from: venus, houses: [1, 2, 3, 4, 5, 8, 9] }
      - { target: lagna, from: saturn, houses: [1, 3, 4, 6, 10, 11] }
      - { target: lagna, from: lagna, houses: [3, 6, 10, 11] }
  libraries-form:
    name: { en: "Houses that give a point: the form of two other open-source libraries" }
    source: "dashaflow (MIT, ashtakavarga.py) and jyotishganit (MIT, ashtakavarga.py) hold the same lists, read 2026-11-26. They equal the base table except in four lists: Moon from Moon, Moon from Mars, Moon from Jupiter and Venus from Mars (six houses in all). The three printed examples of the base table are not reproduced by these lists, and the English text of chapter 66 agrees with the base in these four lists. These libraries have no rows for the Lagna as target: the base table's rows stand. Facts only."
    base: pvr-form
    rows:
      - { target: moon, from: moon, houses: [1, 3, 6, 7, 10, 11] }
      - { target: moon, from: mars, houses: [2, 3, 5, 6, 9, 10, 11] }
      - { target: moon, from: jupiter, houses: [1, 4, 7, 8, 10, 11, 12] }
      - { target: venus, from: mars, houses: [3, 5, 6, 9, 11, 12] }
`;

/** rules.yaml as drafted in docs/handoffs/mm-5d-status.md section 6.3. */
export const RULES_YAML = `# rules.yaml: placements that a rule of the pack asks about, as geometry only. A rule of kind \`house-from\` counts the house of its \`subject\` from the sign of each of its
# \`references\` (inclusively, by whole signs) and holds for a reference when that house is one of its \`houses\`; \`instant: as-of\` reads the subject at the as-of instant
# of the chart instead of at birth. A rule of kind \`all-in-arc\` holds for a node in \`arcs\` when every graha of \`subjects\` lies in the \`signs\` signs counted inclusively from
# the sign of that node. A set lists rules in the order they are searched. Nothing in this file names a tradition's pattern, scores a rule or says what it means.
# Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-rules/v1
default: with-2
tables:
  mars-core:
    name: { en: "Mars in the houses 4, 7, 8 and 12 from a reference" }
    kind: house-from
    subject: mars
    references: [lagna, moon, venus]
    houses: [4, 7, 8, 12]
    cite: "PyJHora, vedic-astrology-toolkit; read 2026-11-26"
    source: "The houses that both PyJHora (AGPL-3.0, its module of chart checks under jhora/horoscope/chart) and vedic-astrology-toolkit (AGPL-3.0-or-later, web/src/engine/matching.ts) include for Mars counted by whole signs from the Ascendant, the Moon or Venus; PyJHora's base constant is exactly this list. Geometry only: the exceptions and cancellations that both programs add are not in this pack."
  mars-with-2:
    name: { en: "Mars in the houses 2, 4, 7, 8 and 12 from a reference" }
    kind: house-from
    subject: mars
    references: [lagna, moon, venus]
    houses: [2, 4, 7, 8, 12]
    cite: "PyJHora, vedic-astrology-toolkit; read 2026-11-26"
    source: "The list that PyJHora's function applies by default (its base constant 4, 7, 8, 12 with the 2nd house added, an option that defaults to on; the 1st is off by default, with a note that a teacher finds it not in the ancient text) and that vedic-astrology-toolkit also contains. PyJHora counts one reference at a time (the Ascendant by default); the toolkit counts the Ascendant, the Moon and Venus together, as here. Read 2026-11-26. Geometry only."
  mars-wide:
    name: { en: "Mars in the houses 1, 2, 4, 7, 8 and 12 from a reference" }
    kind: house-from
    subject: mars
    references: [lagna, moon, venus]
    houses: [1, 2, 4, 7, 8, 12]
    cite: "vedic-astrology-toolkit; read 2026-11-26"
    source: "The list of vedic-astrology-toolkit (AGPL-3.0-or-later, web/src/engine/matching.ts line 395), counted from the Ascendant, the Moon and Venus; its comment cites web pages for the 1st and 2nd houses, which were not read. PyJHora offers the 1st house as an option, off by default. Read 2026-11-26. Geometry only."
  seven-in-arc:
    name: { en: "All seven grahas in the seven signs from a node" }
    kind: all-in-arc
    subjects: [sun, moon, mars, mercury, jupiter, venus, saturn]
    arcs: [rahu, ketu]
    signs: 7
    cite: "PyJHora; read 2026-11-26"
    source: "Every graha from the Sun to Saturn lies in the seven signs counted inclusively from the sign of Rahu, or every one lies in the seven counted from the sign of Ketu: whole signs, not degrees. PyJHora (AGPL-3.0, its module of chart checks under jhora/horoscope/chart) is the only source read; no other repository holds it, and a degree-based form was not read. The nodes follow the chart's node option. Geometry only."
  saturn-moon-3:
    name: { en: "Saturn in the houses 12, 1 and 2 from the Moon's sign" }
    kind: house-from
    subject: saturn
    instant: as-of
    references: [moon]
    houses: [1, 2, 12]
    cite: "dashaflow, vedic-astrology-toolkit; read 2026-11-26"
    source: "Saturn's whole sign counted inclusively from the natal Moon's sign, houses 12, 1 and 2: dashaflow (MIT, transit.py) and vedic-astrology-toolkit (AGPL-3.0-or-later, web/src/engine/saturn.ts) agree. Saturn is read at the as-of instant of the chart, not at birth. Only the house is given: no date of entry or exit and no earlier or later span. Read 2026-11-26. Geometry only."
  saturn-moon-5:
    name: { en: "Saturn in the houses 1, 2, 4, 8 and 12 from the Moon's sign" }
    kind: house-from
    subject: saturn
    instant: as-of
    references: [moon]
    houses: [1, 2, 4, 8, 12]
    cite: "vedic-astrology-toolkit; read 2026-11-26"
    source: "The five houses that vedic-astrology-toolkit (AGPL-3.0-or-later, web/src/engine/saturn.ts) counts from the natal Moon's whole sign: 12, 1, 2 as dashaflow does, and also 4 and 8. Saturn is read at the as-of instant of the chart. Only the house is given: no date of entry or exit and no earlier or later span. Read 2026-11-26. Geometry only."
sets:
  with-2:
    name: { en: "Mars 2, 4, 7, 8, 12; the arc; Saturn 12, 1, 2" }
    source: "The Mars list that PyJHora applies by default, the arc, and the three houses on which dashaflow and the toolkit agree for Saturn."
    rules: [mars-with-2, seven-in-arc, saturn-moon-3]
  core:
    name: { en: "Mars 4, 7, 8, 12; the arc; Saturn 12, 1, 2" }
    source: "The shortest Mars list, the arc, and the three Saturn houses."
    rules: [mars-core, seven-in-arc, saturn-moon-3]
  wide:
    name: { en: "Mars 1, 2, 4, 7, 8, 12; the arc; Saturn 1, 2, 4, 8, 12" }
    source: "The lists of vedic-astrology-toolkit for Mars and for Saturn, and the arc."
    rules: [mars-wide, seven-in-arc, saturn-moon-5]
`;

/** The rashi names the status files print (Latin names of `vedic-default`), Mesha first, and the English names of the signs. */
export const MESHA_NAMES = [
  'Mesha',
  'Vrishabha',
  'Mithuna',
  'Karka',
  'Simha',
  'Kanya',
  'Tula',
  'Vrischika',
  'Dhanu',
  'Makara',
  'Kumbha',
  'Meena',
] as const;

/** The render of the probe chart through the sixteen divisions (docs/handoffs/mm-5b-status.md 7.6): computed there, not a published value. */
export const PROBE_RENDER = `## Divisional charts

Set Shodasavarga, rules bphs.

| Varga | Division | Lagna | Sun | Moon | Mars | Mercury | Jupiter | Venus | Saturn | Rahu | Ketu |
|---|---|---|---|---|---|---|---|---|---|---|---|
| D1 | Rashi | Mesha | Makara | Simha | Vrischika | Dhanu | Mithuna | Makara | Dhanu | Makara | Karka |
| D2 | Hora | Simha | Karka | Karka | Simha | Karka | Simha | Karka | Karka | Simha | Simha |
| D3 | Drekkana | Mesha | Makara | Mesha | Karka | Mesha | Mithuna | Makara | Simha | Kanya | Meena |
| D4 | Chaturthamsa | Karka | Makara | Kumbha | Simha | Mithuna | Kanya | Makara | Kanya | Tula | Mesha |
| D7 | Saptamsa | Mithuna | Karka | Dhanu | Vrischika | Mesha | Simha | Simha | Vrishabha | Dhanu | Mithuna |
| D9 | Navamsa | Mithuna | Makara | Tula | Kumbha | Kanya | Dhanu | Meena | Vrischika | Karka | Makara |
| D10 | Dashamsa | Karka | Kanya | Kumbha | Meena | Vrishabha | Kanya | Vrischika | Karka | Mesha | Tula |
| D12 | Dwadashamsa | Karka | Makara | Mesha | Kanya | Karka | Kanya | Meena | Kanya | Tula | Mesha |
| D16 | Shodashamsa | Simha | Mesha | Karka | Kanya | Kanya | Vrishabha | Karka | Dhanu | Mesha | Mesha |
| D20 | Vimshamsa | Tula | Mesha | Makara | Vrishabha | Karka | Kumbha | Simha | Vrischika | Karka | Karka |
| D24 | Chaturvimshamsa | Meena | Karka | Dhanu | Meena | Tula | Meena | Dhanu | Kumbha | Makara | Makara |
| D27 | Saptavimshamsa | Dhanu | Simha | Tula | Dhanu | Simha | Mithuna | Makara | Makara | Meena | Kanya |
| D30 | Trimshamsa | Kumbha | Vrishabha | Mithuna | Vrischika | Dhanu | Kumbha | Kanya | Mithuna | Makara | Makara |
| D40 | Khavedamsa | Mesha | Vrischika | Karka | Simha | Meena | Mesha | Karka | Vrischika | Mesha | Mesha |
| D45 | Akshavedamsa | Vrishabha | Vrishabha | Meena | Vrischika | Kumbha | Kumbha | Kumbha | Vrischika | Kumbha | Kumbha |
| D60 | Shashtiamsa | Tula | Meena | Makara | Meena | Vrischika | Makara | Meena | Vrischika | Tula | Mesha |
`;

/**
 * Every 76th of the 4,552 cases of moira's cross-engine D60 oracle (`longitude`, `pyjhora_sign_index`; moira is MIT; the oracle compares
 * PyJHora's method 1 with Maitreya's compiled branch and the two agree on every case). The file itself is not in this repository.
 */
export const D60_ORACLE_SAMPLE: [number, number][] = [
  [0.125, 0],
  [5.999999999999999, 11],
  [12.875, 1],
  [19.125, 2],
  [24.999999999999996, 1],
  [31.875, 4],
  [38.125, 5],
  [43.99999999999999, 4],
  [50.875, 6],
  [57.125, 7],
  [62.99999999999999, 7],
  [69.875, 9],
  [76.125, 10],
  [81.99999999999999, 9],
  [88.875, 11],
  [95.125, 1],
  [100.99999999999999, 0],
  [107.875, 2],
  [114.125, 3],
  [119.99999999999999, 2],
  [126.875, 5],
  [133.125, 6],
  [138.99999999999997, 5],
  [145.875, 7],
  [152.125, 9],
  [157.99999999999997, 8],
  [164.875, 10],
  [171.125, 11],
  [176.99999999999997, 10],
  [183.875, 1],
  [190.125, 2],
  [195.99999999999997, 1],
  [202.875, 3],
  [209.125, 4],
  [214.99999999999997, 4],
  [221.875, 6],
  [228.125, 7],
  [233.99999999999997, 6],
  [240.875, 9],
  [247.125, 10],
  [252.99999999999997, 9],
  [259.875, 11],
  [266.125, 0],
  [271.99999999999994, 0],
  [278.875, 2],
  [285.125, 3],
  [290.99999999999994, 2],
  [297.875, 4],
  [304.125, 6],
  [309.99999999999994, 5],
  [316.875, 7],
  [323.125, 8],
  [328.99999999999994, 7],
  [335.875, 10],
  [342.125, 11],
  [347.99999999999994, 10],
  [354.875, 0],
  [351.9918840404097, 6],
  [159.92617691898545, 0],
  [304.11008322524253, 6],
];
