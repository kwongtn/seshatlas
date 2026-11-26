// Test helper (not exported by the package): the draft pack of docs/handoffs/mm-5a-status.md section 6 as embedded YAML, with
// each long `source:` note shortened (a note is at most 600 characters). The core tests read this, so they do not wait for the
// pack folder; `vedic-pack-files.test.ts` holds the real folder equal to it apart from the notes.
import { parse } from 'yaml';

export const VEDIC_YAML: Record<string, string> = {
  schools: `# schools.yaml: the named schools. Each names one table of each kind and presets the conventions it lists; a value the person set in Settings wins.
# The sunrise rule, the year length, the node, the ayanamsa and the house system are options, not schools. Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-schools/v1
default: default
schools:
  default:
    name: { en: "Common" }
    description: { en: "Vimshottari dasha; the dignity ranges as the text divides a sign; the fixed karana as in present practice; the weekday begins at sunrise." }
    source: "A source note."
    dignities: bphs-degrees
    karana: karana-western-india
    dasha: vimshottari
    conventions: { dasha_system: vimshottari, day_begins: sunrise }
  yogini:
    name: { en: "Yogini dasha" }
    description: { en: "As Common, with the Yogini dasha of 36 years." }
    source: "A source note."
    dignities: bphs-degrees
    karana: karana-western-india
    dasha: yogini
    conventions: { dasha_system: yogini, day_begins: sunrise }
  sign-wide:
    name: { en: "Dignity by the whole sign" }
    description: { en: "As Common, with exaltation of the Moon in Taurus and of Mercury in Virgo taken for the whole sign." }
    source: "A source note."
    dignities: sign-wide
    karana: karana-western-india
    dasha: vimshottari
    conventions: { dasha_system: vimshottari, day_begins: sunrise }
  surya-siddhanta-karana:
    name: { en: "Karana as the Surya Siddhanta gives the fixed four" }
    description: { en: "As Common, with Naga 59 and Chatushpada 60." }
    source: "A source note."
    dignities: bphs-degrees
    karana: karana-surya-siddhanta
    dasha: vimshottari
    conventions: { dasha_system: vimshottari, day_begins: sunrise }
`,
  rashi: `# rashi.yaml: the twelve sidereal signs in order from 0 degrees. Plain Latin spellings of the Sanskrit names; nothing about a sign is stored here
# (the classical lord of a sign is the graha whose "own" rows name it in dignities.yaml). The Western sign names come from the Western catalogue.
# Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-rashi/v1
tables:
  default:
    name: { en: "The twelve rashi" }
    source: "A source note."
    rashis:
      - { id: mesha, latin: Mesha }
      - { id: vrishabha, latin: Vrishabha }
      - { id: mithuna, latin: Mithuna }
      - { id: karka, latin: Karka }
      - { id: simha, latin: Simha }
      - { id: kanya, latin: Kanya }
      - { id: tula, latin: Tula }
      - { id: vrischika, latin: Vrischika }
      - { id: dhanu, latin: Dhanu }
      - { id: makara, latin: Makara }
      - { id: kumbha, latin: Kumbha }
      - { id: meena, latin: Meena }
`,
  nakshatras: `# nakshatras.yaml: the 27 nakshatras of equal width (13 degrees 20 minutes, four padas of 3 degrees 20 minutes) from 0 degrees sidereal Aries.
# \`count\` and \`padas\` are the division; the width is 360 / count and the pada 360 / (count x padas). No 28th (Abhijit) nakshatra is stored (owner question 6).
# The dasha lord of a nakshatra is not stored here: it follows from the dasha table (dasha.yaml). Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-nakshatras/v1
tables:
  default:
    name: { en: "27 nakshatras" }
    source: "A source note."
    count: 27
    padas: 4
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
  dignities: `# dignities.yaml: the dignity of a graha at a sidereal longitude, as a NAME and nothing more (a tradition's own word, shown with no sentence). A row says: the graha \`graha\`,
# in rashi number \`sign\` (1 = Mesha), from \`from\` (inclusive) to \`to\` (exclusive) degrees into the sign, has the dignity \`name\` (\`exalted\`, \`debilitated\`, \`moolatrikona\`, \`own\`).
# The dignity of a graha is the name of the FIRST row of that graha that holds; none holds = no name. Rahu and Ketu have no row (owner question 3). Degrees and signs only.
# Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-dignities/v1
tables:
  bphs-degrees:
    name: { en: "By degrees of the sign, as the text divides it" }
    source: "A source note."
    rows:
      - { graha: sun, sign: 1, from: 0, to: 30, name: exalted }
      - { graha: sun, sign: 5, from: 0, to: 20, name: moolatrikona }
      - { graha: sun, sign: 5, from: 20, to: 30, name: own }
      - { graha: sun, sign: 7, from: 0, to: 30, name: debilitated }
      - { graha: moon, sign: 2, from: 0, to: 3, name: exalted }
      - { graha: moon, sign: 2, from: 3, to: 30, name: moolatrikona }
      - { graha: moon, sign: 4, from: 0, to: 30, name: own }
      - { graha: moon, sign: 8, from: 0, to: 30, name: debilitated }
      - { graha: mars, sign: 10, from: 0, to: 30, name: exalted }
      - { graha: mars, sign: 1, from: 0, to: 12, name: moolatrikona }
      - { graha: mars, sign: 1, from: 12, to: 30, name: own }
      - { graha: mars, sign: 8, from: 0, to: 30, name: own }
      - { graha: mars, sign: 4, from: 0, to: 30, name: debilitated }
      - { graha: mercury, sign: 6, from: 0, to: 15, name: exalted }
      - { graha: mercury, sign: 6, from: 15, to: 20, name: moolatrikona }
      - { graha: mercury, sign: 6, from: 20, to: 30, name: own }
      - { graha: mercury, sign: 3, from: 0, to: 30, name: own }
      - { graha: mercury, sign: 12, from: 0, to: 30, name: debilitated }
      - { graha: jupiter, sign: 4, from: 0, to: 30, name: exalted }
      - { graha: jupiter, sign: 9, from: 0, to: 10, name: moolatrikona }
      - { graha: jupiter, sign: 9, from: 10, to: 30, name: own }
      - { graha: jupiter, sign: 12, from: 0, to: 30, name: own }
      - { graha: jupiter, sign: 10, from: 0, to: 30, name: debilitated }
      - { graha: venus, sign: 12, from: 0, to: 30, name: exalted }
      - { graha: venus, sign: 7, from: 0, to: 15, name: moolatrikona }
      - { graha: venus, sign: 7, from: 15, to: 30, name: own }
      - { graha: venus, sign: 2, from: 0, to: 30, name: own }
      - { graha: venus, sign: 6, from: 0, to: 30, name: debilitated }
      - { graha: saturn, sign: 7, from: 0, to: 30, name: exalted }
      - { graha: saturn, sign: 11, from: 0, to: 20, name: moolatrikona }
      - { graha: saturn, sign: 11, from: 20, to: 30, name: own }
      - { graha: saturn, sign: 10, from: 0, to: 30, name: own }
      - { graha: saturn, sign: 1, from: 0, to: 30, name: debilitated }
  sign-wide:
    name: { en: "By the whole sign" }
    source: "A source note."
    rows:
      - { graha: sun, sign: 1, from: 0, to: 30, name: exalted }
      - { graha: sun, sign: 5, from: 0, to: 20, name: moolatrikona }
      - { graha: sun, sign: 5, from: 20, to: 30, name: own }
      - { graha: sun, sign: 7, from: 0, to: 30, name: debilitated }
      - { graha: moon, sign: 2, from: 0, to: 30, name: exalted }
      - { graha: moon, sign: 4, from: 0, to: 30, name: own }
      - { graha: moon, sign: 8, from: 0, to: 30, name: debilitated }
      - { graha: mars, sign: 10, from: 0, to: 30, name: exalted }
      - { graha: mars, sign: 1, from: 0, to: 12, name: moolatrikona }
      - { graha: mars, sign: 1, from: 12, to: 30, name: own }
      - { graha: mars, sign: 8, from: 0, to: 30, name: own }
      - { graha: mars, sign: 4, from: 0, to: 30, name: debilitated }
      - { graha: mercury, sign: 6, from: 0, to: 30, name: exalted }
      - { graha: mercury, sign: 3, from: 0, to: 30, name: own }
      - { graha: mercury, sign: 12, from: 0, to: 30, name: debilitated }
      - { graha: jupiter, sign: 4, from: 0, to: 30, name: exalted }
      - { graha: jupiter, sign: 9, from: 0, to: 10, name: moolatrikona }
      - { graha: jupiter, sign: 9, from: 10, to: 30, name: own }
      - { graha: jupiter, sign: 12, from: 0, to: 30, name: own }
      - { graha: jupiter, sign: 10, from: 0, to: 30, name: debilitated }
      - { graha: venus, sign: 12, from: 0, to: 30, name: exalted }
      - { graha: venus, sign: 7, from: 0, to: 15, name: moolatrikona }
      - { graha: venus, sign: 7, from: 15, to: 30, name: own }
      - { graha: venus, sign: 2, from: 0, to: 30, name: own }
      - { graha: venus, sign: 6, from: 0, to: 30, name: debilitated }
      - { graha: saturn, sign: 7, from: 0, to: 30, name: exalted }
      - { graha: saturn, sign: 11, from: 0, to: 20, name: moolatrikona }
      - { graha: saturn, sign: 11, from: 20, to: 30, name: own }
      - { graha: saturn, sign: 10, from: 0, to: 30, name: own }
      - { graha: saturn, sign: 1, from: 0, to: 30, name: debilitated }
`,
  dasha: `# dasha.yaml: the dasha tables. A table is a ring of lords, each with its years; \`first_nakshatra_lord\` is the position in the ring of the lord of nakshatra 1 (Ashvini),
# and the lord of nakshatra n (1 to 27) is the lord at position (first_nakshatra_lord + n - 1) modulo the length of the ring. The first period at birth is the lord of the Moon's nakshatra,
# of which the part not yet passed is the balance (its share of the nakshatra not yet crossed, times the lord's years); the periods then follow in the ring.
# A period at the next level is the parent's length times the sub-lord's years over \`total_years\`, the sub-lords in ring order from \`sub_start\` (\`parent\` = from the parent's own lord).
# Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-dasha/v1
tables:
  vimshottari:
    name: { en: "Vimshottari (120 years)" }
    source: "A source note."
    total_years: 120
    first_nakshatra_lord: 0
    sub_start: parent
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
  yogini:
    name: { en: "Yogini (36 years)" }
    source: "A source note."
    total_years: 36
    first_nakshatra_lord: 3
    sub_start: parent
    lords:
      - { id: mangala, graha: moon, years: 1 }
      - { id: pingala, graha: sun, years: 2 }
      - { id: dhanya, graha: jupiter, years: 3 }
      - { id: bhramari, graha: mars, years: 4 }
      - { id: bhadrika, graha: mercury, years: 5 }
      - { id: ulka, graha: saturn, years: 6 }
      - { id: siddha, graha: venus, years: 7 }
      - { id: sankata, graha: rahu, years: 8 }
`,
  'year-lengths': `# year-lengths.yaml: the length of a year, in days, that turns the years of a dasha into days (a dasha year is "a number of years"; how long a year is, is a convention).
# One row is chosen by the option \`year_length\` (the row marked \`default: true\` is used otherwise). \`days\` is a number from 300 to 400. Names are shown as names only.
# Format: docs/CHART-DATA-PACKS.md. A personal row belongs in your own method pack with \`adapter: vedic\`.
year_lengths:
  - id: sidereal
    default: true
    days: 365.256364
    names: { en: "Sidereal year (365.256364 days)" }
    source: "A source note."
  - id: julian
    days: 365.25
    names: { en: "Julian year (365.25 days)" }
    source: "A source note."
  - id: tropical
    days: 365.2422
    names: { en: "Tropical year (365.2422 days)" }
    source: "A source note."
  - id: savana
    days: 360
    names: { en: "Savana year (360 days)" }
    source: "A source note."
`,
  panchang: `# panchang.yaml: the names and the day-division tables of the panchang. Every angle and time rule is arithmetic in the code (tithi = 12 degrees of the Moon's elongation from the Sun, yoga = 13 degrees 20 minutes of the sum of the
# sidereal longitudes of the Sun and the Moon, karana = half a tithi, hora = a twelfth of the day or of the night, the eight parts of the day); the pack holds the NAMES and the ORDERS.
# Names are shown as names only (a tradition's own word, no added sentence). Weekday lists run from Sunday (0) to Saturday (6). Hand-written. Format: docs/CHART-DATA-PACKS.md.
schema: seshatlas/vedic-panchang/v1
tables:
  tithi:
    name: { en: "The thirty tithi" }
    source: "A source note."
    parts: 30
    pakshas: [shukla, krishna]
    names: [pratipada, dvitiya, tritiya, chaturthi, panchami, shashthi, saptami, ashtami, navami, dashami, ekadashi, dvadashi, trayodashi, chaturdashi]
    last: { shukla: purnima, krishna: amavasya }
  yoga:
    name: { en: "The 27 yoga" }
    source: "A source note."
    parts: 27
    names: [vishkambha, priti, ayushman, saubhagya, shobhana, atiganda, sukarman, dhriti, shula, ganda, vriddhi, dhruva, vyaghata, harshana, vajra, siddhi, vyatipata, variyan, parigha, shiva, siddha, sadhya, shubha, shukla, brahma, indra, vaidhriti]
  karana-western-india:
    name: { en: "Karana, the fixed four as in present practice" }
    source: "A source note."
    parts: 60
    movable: [bava, balava, kaulava, taitila, gara, vanij, vishti]
    fixed:
      - { at: 1, id: kimstughna }
      - { at: 58, id: shakuni }
      - { at: 59, id: chatushpada }
      - { at: 60, id: naga }
  karana-surya-siddhanta:
    name: { en: "Karana, the fixed four as the Surya Siddhanta gives them" }
    source: "A source note."
    parts: 60
    movable: [bava, balava, kaulava, taitila, gara, vanij, vishti]
    fixed:
      - { at: 1, id: kimstughna }
      - { at: 58, id: shakuni }
      - { at: 59, id: naga }
      - { at: 60, id: chatushpada }
  vara:
    name: { en: "The seven vara (weekdays)" }
    source: "A source note."
    days:
      - { id: sunday, lord: sun, latin: Ravi }
      - { id: monday, lord: moon, latin: Soma }
      - { id: tuesday, lord: mars, latin: Mangala }
      - { id: wednesday, lord: mercury, latin: Budha }
      - { id: thursday, lord: jupiter, latin: Guru }
      - { id: friday, lord: venus, latin: Shukra }
      - { id: saturday, lord: saturn, latin: Shani }
  hora:
    name: { en: "Hora: the 24 planetary hours" }
    source: "A source note."
    cycle: [saturn, jupiter, mars, sun, venus, mercury, moon]
    per_day: 12
    per_night: 12
  day-parts:
    name: { en: "The eight parts of the day: Rahu Kaal, Gulika, Yamaganda" }
    source: "A source note."
    parts: 8
    rows:
      - { id: rahu-kaal, latin: Rahu Kaal, part: [8, 2, 7, 5, 6, 4, 3] }
      - { id: gulika, latin: Gulika, part: [7, 6, 5, 4, 3, 2, 1] }
      - { id: yamaganda, latin: Yamaganda, part: [5, 4, 3, 2, 1, 7, 6] }
  choghadiya:
    name: { en: "Choghadiya: eight slots of the day and eight of the night" }
    source: "A source note."
    slots: 8
    day:
      cycle: [udveg, chal, labh, amrit, kaal, shubh, rog]
      opener: [0, 3, 6, 2, 5, 1, 4]
    night:
      cycle: [shubh, amrit, chal, rog, kaal, labh, udveg]
      opener: [0, 2, 4, 6, 1, 3, 5]
    latin: { udveg: Udveg, chal: Chal, labh: Labh, amrit: Amrit, kaal: Kaal, shubh: Shubh, rog: Rog }
`,
};

/** The pack as `LoadedMethod.data` holds it: every file parsed, keyed by its path in the pack. */
export const vedicFiles = (): Record<string, Record<string, unknown>> =>
  Object.fromEntries(
    Object.entries(VEDIC_YAML).map(([k, v]) => [
      `./${k}.yaml`,
      parse(v) as Record<string, unknown>,
    ]),
  );

// ---- the probe chart as a scripted ephemeris backend ----
import type { EntityBirth } from '../domain/entity.js';
import type { BodyResult, EphemerisBackend, HousesResult } from './ephemeris.js';
import type { ProviderInput } from './types.js';
import { norm360 } from './western-kernel.js';

/** The probe instant of the status file (7.4): 1990-01-15 06:30 UT, 12:00 in Asia/Kolkata. */
export const PROBE_MS = Date.UTC(1990, 0, 15, 6, 30);
/** A coordinate pair, not a person's place (Ayodhya). */
export const AYODHYA = { lat: 26.7922, lon: 82.1998 } as const;
/** The Lahiri zodiac of the probe, `computed, not a published value` (Swiss, 4 decimals; the Moon to the last digit, which the dasha instants need). */
export const SID: Record<string, number> = {
  sun: 271.1235,
  moon: 140.90938042526358,
  mars: 236.0245,
  mercury: 257.7921,
  jupiter: 69.6715,
  venus: 277.1001,
  saturn: 263.566,
  true_node: 292.8512,
  mean_node: 293.9845,
};
/** The speeds: Mercury, Jupiter, Venus and the mean node go back. */
const SPEED: Record<string, number> = {
  mercury: -0.5,
  jupiter: -0.1,
  venus: -0.2,
  mean_node: -0.05,
};
/** The ayanamsa of each mode at the probe (degrees, `computed, not a published value`). */
export const AYANAMSA_AT_PROBE: Record<string, number> = {
  lahiri: 23.721454,
  'fagan-bradley': 24.60465,
  raman: 22.27514,
  krishnamurti: 23.62459,
  j2000: -0.00387,
  'true-citra': 23.70593,
};
export const PROBE_ASC = 9.0232;

/** A stand-in for Swiss that gives the probe sky at every instant (so a test can pick any date for the sun kernel). */
export function probeBackend(over: Partial<EphemerisBackend> = {}): EphemerisBackend {
  return {
    id: 'scripted',
    version: '1',
    data: 'scripted',
    body({ body, ayanamsa }): BodyResult {
      const sid = SID[body];
      if (sid === undefined) return { ok: false, reason: 'unsupported' };
      // the tropical longitude is the Lahiri one plus its ayanamsa; any other mode takes its own off the tropical
      const lon = norm360(
        sid + (AYANAMSA_AT_PROBE.lahiri ?? 0) - (ayanamsa ? (AYANAMSA_AT_PROBE[ayanamsa] ?? 0) : 0),
      );
      return {
        ok: true,
        lon: ayanamsa === 'lahiri' ? sid : lon,
        lat: 0,
        speed: SPEED[body] ?? 1,
        mode: 'scripted',
      };
    },
    houses({ system, ayanamsa }): HousesResult {
      if (system !== 'whole-sign' && system !== 'equal')
        return { ok: false, reason: 'unsupported' };
      const asc = norm360(
        PROBE_ASC +
          (ayanamsa === 'lahiri' || ayanamsa === null
            ? 0
            : (AYANAMSA_AT_PROBE.lahiri ?? 0) - (AYANAMSA_AT_PROBE[ayanamsa] ?? 0)),
      );
      const start = system === 'whole-sign' ? Math.floor(asc / 30) * 30 : asc;
      return {
        ok: true,
        used: system,
        cusps: Array.from({ length: 12 }, (_, i) => norm360(start + 30 * i)),
        asc,
        mc: 0,
        vertex: 0,
        mode: 'scripted',
      };
    },
    ayanamsa: (_jd, mode) => AYANAMSA_AT_PROBE[mode] ?? null,
    ...over,
  };
}

export const birthOf = (over: Partial<EntityBirth> = {}): EntityBirth => ({
  datetime: '1990-01-15T12:00:00+05:30',
  tz: 'Asia/Kolkata',
  time_known: 'exact',
  location: { ...AYODHYA },
  ...over,
});
/** The reading's own instant is the as-of instant of the running chain: the birth's day by default. */
export const probeInput = (
  b: EntityBirth | null = birthOf(),
  occurred_at = '1990-01-15T12:00:00+05:30',
): ProviderInput => ({
  occurred_at,
  tz: 'Asia/Kolkata',
  birth: b,
});
