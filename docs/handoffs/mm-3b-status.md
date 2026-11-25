# MM.3b status: Hebrew date (evidence step 2026-11-24, build 2026-11-25)

Written 2026-11-24 by the Sonnet consolidator of the evidence step. Contract section 6.2, plan section 6.3b. Two Haiku collectors gathered the notes; every claim that decides something below was re-checked by the consolidator (own code, Hebcal converter, the OSHB text, the local copy of Agrippa III.25). Labels: **CONFIRMED** (a published source or public calendar read on 2026-11-24 says it), **COMPUTED ONLY** (a script agrees with itself or with Intl, no source), **NOT CONFIRMED** (not found or not read). Sources named here are calendars, scripture, public-domain books and encyclopedias; no commercial astrology or divination service was read or cited.

## 1. Status
Evidence step done 2026-11-24. Round R-3b was **authorised by the owner and applied 2026-11-25** (`spec-edit-log.md`, SPEC 12.10). **Built 2026-11-25: see section 9.** (Sections 1 to 8 are the evidence as it was written; the owner's answers accepted its recommended defaults: midnight and sunset only, the new code `SUNSET_UNAVAILABLE`, 1582-10-15 to 9999-12-31, `quinaries` as the pack's reading with the option defaulting to `none`, Agrippa's spellings, CC0-1.0.)

## 2. Evidence per payload key

### 2.1 `date` (year, month key, day, leap flag)
Own arithmetic, no `Intl` at run time. Day number `D = JDN - 347997` (D = 1 is 1 Tishri AM 1, a Monday; `D % 7`: 0 Sunday to 6 Saturday). Parts: 1080 an hour, 25920 a day, lunation 29 d 12 h 793 p = 765433, epoch molad 31524 parts after Saturday 18:00 (BeHaRaD). All integers stay below 2^53 for any year up to 9999.
This code is the consolidator's own, written from the rules; without the type annotations it was run against Intl (below). Copy it, re-run the oracle test.

```ts
type MonthKey = 'tishri' | 'heshvan' | 'kislev' | 'tevet' | 'shevat' | 'adar' | 'adar-i' | 'adar-ii'
  | 'nisan' | 'iyar' | 'sivan' | 'tammuz' | 'av' | 'elul';
const COMMON: MonthKey[] = ['tishri','heshvan','kislev','tevet','shevat','adar','nisan','iyar','sivan','tammuz','av','elul'];
const LEAP: MonthKey[] = ['tishri','heshvan','kislev','tevet','shevat','adar-i','adar-ii','nisan','iyar','sivan','tammuz','av','elul'];
const FIXED: Partial<Record<MonthKey, number>> = { tishri: 30, tevet: 29, shevat: 30, 'adar-i': 30, 'adar-ii': 29,
  adar: 29, nisan: 30, iyar: 29, sivan: 30, tammuz: 29, av: 30, elul: 29 };
const DAY = 25920, LUNATION = 765433, EPOCH = 31524, SHIFT = 347997;
export const isLeapYear = (y: number) => (7 * y + 1) % 19 < 7;
export function roshDay(y: number): number { // D of 1 Tishri of AM year y
  const p = EPOCH + Math.floor((235 * y - 234) / 19) * LUNATION;
  const d = Math.floor(p / DAY), t = p % DAY, wd = d % 7;
  if (wd === 2 && t >= 9924 && !isLeapYear(y)) return d + 2; // GaTaRaD: Tuesday molad from 9 h 204 p, common year
  if (wd === 1 && t >= 16789 && y > 1 && isLeapYear(y - 1)) return d + 1; // BeTUTaKPaT: Monday from 15 h 589 p, after a leap year
  const r = t >= 19440 ? d + 1 : d; // molad zaken: from 18 h (noon)
  return [0, 3, 5].includes(r % 7) ? r + 1 : r; // lo ADU rosh: never Sunday, Wednesday or Friday
}
export function monthsOf(y: number): { key: MonthKey; days: number }[] {
  const len = roshDay(y + 1) - roshDay(y); // 353 354 355 | 383 384 385
  return (isLeapYear(y) ? LEAP : COMMON).map((key) => ({ key, days: key === 'heshvan' ? (len % 10 === 5 ? 30 : 29)
    : key === 'kislev' ? (len % 10 === 3 ? 29 : 30) : FIXED[key]! }));
}
export const civilToJdn = (y: number, m: number, d: number) => { // proleptic Gregorian, valid from 1582-10-15
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
};
export function jdnToCivil(j: number) {
  const a = j + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor((1461 * d) / 4), m = Math.floor((5 * e + 2) / 153);
  return { y: 100 * b + d - 4800 + Math.floor(m / 10), m: m + 3 - 12 * Math.floor(m / 10), d: e - Math.floor((153 * m + 2) / 5) + 1 };
}
export function hebrewFromCivil(y: number, m: number, d: number) { // civil -> Hebrew
  const day = civilToJdn(y, m, d) - SHIFT;
  let year = Math.floor(day / 365.2468) + 1; // estimate, then at most two steps
  while (roshDay(year) > day) year--;
  while (roshDay(year + 1) <= day) year++;
  let left = day - roshDay(year);
  for (const mo of monthsOf(year)) { if (left < mo.days) return { year, month: mo.key, day: left + 1, leap: isLeapYear(year) }; left -= mo.days; }
  throw new Error('unreachable');
}
export function civilFromHebrew(year: number, month: MonthKey, day: number) { // the test oracle's inverse
  let n = roshDay(year) + day - 1;
  for (const mo of monthsOf(year)) { if (mo.key === month) return jdnToCivil(n + SHIFT); n += mo.days; }
  throw new RangeError('no such month in this year');
}
```

- **Month keys.** A common year has 12 months and uses `adar`. A leap year has 13 and uses `adar-i` (30 days) and `adar-ii` (29 days); it never has `adar`. The 14 keys are the union, and the payload carries the year's own key. Leap iff `(7y+1) mod 19 < 7`. Fixed lengths above; Heshvan and Kislev follow the year length (353/383: 29 and 29; 354/384: 29 and 30; 355/385: 30 and 30). Source: Maimonides, Mishneh Torah, Hilkhot Kiddush HaChodesh ch. 6 to 8 (Hebrew, public domain, via Sefaria; REPORTED, a collector read it through a fetch tool's summary; halakha numbers NOT CONFIRMED against a print). CONFIRMED by the calendars: Hebcal's Rosh Hashana dates give all six year lengths (section 5) and Intl agrees on every day.
- **Constants and the four postponements.** REPORTED from the same chapters and Wikipedia "Hebrew calendar" (pointer only); CONFIRMED by the oracle (section 5). BeTUTaKPaT is one day after a leap year (a two-day first draft gave 4,248 mismatches); all nine variants of the two conditional rules were run, only the one above has 0 mismatches over 225,720 days.
- **Epoch.** 1 Tishri AM 1 = Monday 7 Sep 3761 BCE proleptic Gregorian = JDN 347998 = RD -1373427. CONFIRMED (Wikibooks "Mathematics of the Jewish Calendar"; the ICU4X `calendrical_calculations` test, Apache-2.0, cited only). The code above returns civil -3760-09-07, a Monday.
- **Civil date.** The civil date is the date of `birth.datetime` read in `birth.tz` (`wallParts`, `providers/wall.ts`). Date-only and unknown births are stored at 12:00 in the entry's zone (`NOON`, `apps/web/src/lib/entities/entity.ts`), so the typed date reads back (CONFIRMED by reading the code; the east and west zone tests of contract 5.4 are still the implementer's).

### 2.2 `omer`
- Rule (the rabbinic reading, the common convention): day 1 is 16 Nisan and day 49 is 5 Sivan. Nisan has 30 days and Iyar 29 in every year, so the map is year-independent: `omer = day - 15` for Nisan 16 to 30 (1 to 15); `15 + day` for Iyar 1 to 29 (16 to 44); `44 + day` for Sivan 1 to 5 (45 to 49). Any other Hebrew date: `omer` is `null` (also on 6 Sivan and the day before). It is read from the Hebrew date, so with `day_begins: sunset` it advances at sunset, which is when the count of that day is spoken.
- CONFIRMED: Hebcal's 49 "Omer" events of 2026 (`https://www.hebcal.com/hebcal?v=1&cfg=json&year=2026&o=on`, read 2026-11-24) run from 16 Nisan (2026-04-03) to 5 Sivan (2026-05-21), and the converter gives 2027-04-23 = 16 Nisan 5787 and 2027-06-10 = 5 Sivan 5787. Source of the rule: Leviticus 23:15-16 (public domain); Shulchan Arukh OC 489:1 (Hebrew, public domain, REPORTED by a collector, does not name 16 Nisan); Wikipedia "Counting of the Omer" says 16 Nisan.
- **49 pairings.** Rule: for day n, week `w = ceil(n/7)`, day-in-week `d = n - 7(w-1)`; the pair is sefirah d "she-be-" sefirah w. CONFIRMED against an independent source: all 49 Hebrew strings of Hebcal's 2026 events (niqqud stripped) equal the rule's output, 0 of 49 differ. Names only; Hebcal's English glosses are meanings and are not carried.
- Other readings (Boethusian: after the first sabbath; Karaite and Samaritan: after the weekly sabbath of the festival) are REPORTED by collectors; the Sunday rule is NOT CONFIRMED from a neutral source. Not shipped as schools (Q8).

### 2.3 `angel` (index 1 to 72 and key)
- **Derivation: CONFIRMED.** Agrippa, *Three Books of Occult Philosophy* (1651 English), Book III ch. xxv, read in the Esoteric Archives transcription (page mark "p. 419"): three verses of Exodus of 72 letters each; the first and third read one way and the middle in the contrary order; each triple of letters is a name; "El" or "Jah" is added, giving 72 names. Public domain by date; the transcription carries a 2000 notice, so only facts (names, order) are used. The exact Hebrew is Exod 14:19-21 (WLC, public domain, via OSHB). Letters only (U+05D0 to U+05EA), 72 each:
  - 14:19 `ויסעמלאךהאלהיםההלךלפנימחנהישראלוילךמאחריהםויסעעמודהענןמפניהםויעמדמאחריהם`
  - 14:20 `ויבאביןמחנהמצריםוביןמחנהישראלויהיהענןוהחשךויאראתהלילהולאקרבזהאלזהכלהלילה`
  - 14:21 `ויטמשהאתידועלהיםויולךיהוהאתהיםברוחקדיםעזהכלהלילהוישםאתהיםלחרבהויבקעוהמים`
  Root n = letter n of 14:19, letter n of 14:20 counted from the end, letter n of 14:21; final forms are mapped to the medial letter (ך to כ, ם to מ, ן to נ, ף to פ, ץ to צ). COMPUTED ONLY and re-run by the consolidator: every root is the root of the Hebrew name of Reuchlin's list as tabulated in English Wikipedia "Shem HaMephorash" (72 of 72). The pack test can recompute the table from these three strings.
- **Duplicates.** The roots at 1 and 49 (והו), 11 and 17 (לאו) and 14 and 55 (מבה) repeat, and 11 and 17 have the same full Hebrew name. The key is the index, never the Hebrew name.
- **Suffix** (`יה` on 32 names, `אל` on 40): no positional rule exists in anything read, so it is stored per index. The ending of Agrippa's Latin spelling and the Hebrew name of the Wikipedia list agree on all 72.
- **Two Latin lists.** Agrippa (public domain, table printed as a 4 by 18 grid) and Reuchlin as tabulated by Wikipedia (CC BY-SA 4.0; the page cites Reuchlin 1517 through Goodman's 1993 translation, which is copyrighted; the 1517 text was not read). COMPUTED ONLY: Agrippa's 72 names, read as 18 rows of 4 from the right, give indices 55,37,19,1 then 56,38,20,2 and so on to 72,54,36,18, so the grid is Reuchlin's order exactly; the 1651 print was not seen, only the transcription. 54 spellings are equal in both lists, 18 differ (in rows 11, 19 and 24 Agrippa's spelling is listed as a variant in the Wikipedia table; in the other 15 it is not). Both lists are in the draft.
- **Dating: no source states a rule.** What Agrippa III.25 (read) says: the 72 angels "are set over the seventy two Celestial quinaries". Barrett's *Magus* (1801) repeats the phrase (search snippet only, not read). No source read states a 5 degree width, a start at 0 degrees Aries, a tropical frame, or that the index order is the zodiac order; some modern books are said to (search snippets only, none read). So both conventions in the plan are NOT CONFIRMED:
  - **Convention 1, quinaries from 0 degrees Aries.** 72 x 5 = 360 is arithmetic. COMPUTED ONLY (astronomy-engine 2.1.19, apparent tropical longitude of date, re-run): the Sun is at 1.873 degrees on 2026-03-22 12:00 UT (quinary 1), 22.590 on 2026-04-12 12:00 UT (5), 236.158 on 2026-11-18 12:00 UT (48, edge distance 1.16 degrees); 72 of 365 civil days of 2026 contain a boundary, so about 1 date-only birth in 5 has no single quinary. It needs the Sun's longitude at the birth instant, hence an ephemeris and a time of day, which is a different input from the contract's `time: 'date'`.
  - **Convention 2, 72 five-day blocks.** Source found only as an unreadable scan (Lenain, *La science cabalistique*, 1823, BIU Sante Ms 5365; the OCR and the image are not legible). Start day (20 or 21 March), the 5 or 6 leftover days, the 20-minute rule and the block-to-angel assignment are NOT CONFIRMED. No rule can be written.
- **What the pack could ship honestly** (owner choice, Q6): (A) the names with no dating: `angel` stays `null`, or the key is dropped; (B) convention 1 as the one school `quinaries`, labelled "72 quinaries (Agrippa III.25) read as 5 degree arcs of the tropical zodiac from 0 degrees Aries in index order: the width, start and order are this pack's reading, not Agrippa's words", off unless chosen; (C) convention 2 only after a legible source is read; (D) both, each labelled "no primary source found": not recommended, convention 2 cannot even be stated.

## 3. `day_begins`
**`midnight` (default)**: the Hebrew date of the civil date of the birth in `birth.tz`, whatever the time of day; it equals Intl at any instant of that civil day (Intl changes the Hebrew date at local midnight of the zone it is given: probed, 22:30 UT = 00:30 Jerusalem is 9 Kislev). ICU, KosherJava `JewishDate` and Hebcal's default do the same (ICU and KosherJava REPORTED by a collector). Needs no time and no place.

**`sunset`** takes:
- `time_known` `exact` or `approximate` (`requireBirth`; else `BIRTH_TIME_UNKNOWN`), and both `location.lat` and `location.lon` (else `LONGITUDE_REQUIRED`; its text says "the birth place"). Today `chartApplicability` tests `lon` only (`chart.ts:109`), and `CHART_NEEDS` is a static row, so this check lives in `compute` (section 7). A value other than `midnight` or `sunset`: `OPTION_INVALID`.
- Kernel: `sunriseSunset(lat, lon, dayStartUtcMs): { rise: number | null; set: number | null; polar: 'day' | 'night' | null }` (`rectify/sun/sun.ts:24`, exported by `rectify/index.ts:17`). It returns the first rise and the first set within 24 h after `dayStartUtcMs` (astronomy-engine `SearchRiseSet`, observer height 0): the upper limb with refraction, so the centre is at about -0.83 degrees (measured -0.829 to -0.836). It has no zone or date parameter.
- **Window: the Sun's upper transit, not midnight and not noon.** `dayStartUtcMs` for civil day d is the first upper transit after local midnight of d (`SearchHourAngle(Body.Sun, observer, 0, localMidnightUtc)`, astronomy-engine, the library the kernel uses; the kernel itself does not change); the first set after it is `s(d)`, the sunset that ends that solar day. A midnight start fails at Reykjavik 2026-06-21 (it returns 00:03 UT, the sunset of the evening of 06-20). A local-noon start fails near polar night, where the Sun sets before clock noon: 2026 has 7 such civil days at Vardo (70.37 N, 31.11 E, Europe/Oslo) and 5 at Tromso.
- **Rule (three cases).** Take `s(d)` and `s(d-1)` as above. If `t < s(d-1)`, the date is H(d-1); if `t >= s(d)`, H(d+1); otherwise H(d). An instant equal to the sunset counts as after it. The third case only occurs where a sunset falls after local midnight (high latitude in summer). COMPUTED ONLY (own script on the kernel's call). Property test, run over 20 days in 10 minute steps (2026-11-12 to 12-02, and 2026-06-10 to 06-30 for Reykjavik): the Hebrew day never goes back or jumps by two, and with the transit window it increases exactly once at each real sunset (Vardo 12 of 12, Tromso 16 of 16, Reykjavik and Jerusalem 20 of 20); with a noon window it misses sunsets at Vardo (10 of 12) and Tromso (15 of 16). Fixtures: Vardo 2026-11-19 (UTC+1), sunset 11:55:23 local: at 11:50:23 it is 9 Kislev 5787, at 12:00:23 10 Kislev 5787 (a noon window gives 9 Kislev). Jerusalem, 2026-11-18, sunset 14:38:26 UT = 16:38:26 local (UTC+2): at 16:00 local 8 Kislev 5787, at 17:00 local 9 Kislev 5787. Reykjavik (64.1466 N, 21.9426 W, UTC+0): sunsets 2026-06-21 00:03:39 UT and 2026-06-22 00:03:50 UT; 2026-06-21 00:02 gives H(d-1) = 5 Tammuz, 00:05 gives H(d) = 6 Tammuz, 2026-06-22 00:02 gives 6 Tammuz. Hebcal's `gs=on` ("After sunset on Gregorian date") on 2026-11-18 gives 9 Kislev: CONFIRMED, but it is a flag the user sets, not a computed sunset, so it is no oracle for places.
- **No sunset** (`set` is null for the day or the day before): polar day or night. Computed for 2026: Reykjavik never lacks one; Tromso (69.65 N) lacks one on 116 days and Vardo on 131; during polar night about 40 percent of the instants have no answer, because a neighbouring day also lacks a sunset. No halakhic rule for this was found. Options in Q2.
- **Place gate.** A `sunset` result is place-derived (the same birth gives another date at another latitude). Its `date` and `omer` parts pass `chartsMayLeave` and `chartPlaceMayLeave` at every egress site of contract 5.5; with the place gate closed they are omitted and the chart says so, never replaced by the midnight date. With `midnight` they pass the chart gate only. The `angel` of convention 1 depends on the Sun's longitude at the instant, not on the place.

**Sunset or nightfall (tzeit)?** This is a section 2.3 owner question (Q1). Facts: libraries default to civil midnight; converters that offer an evening choice call it "after sunset" (Hebcal CONFIRMED). The sources read do not settle whether the Hebrew day begins at sunset or at nightfall (REPORTED by a collector: Shulchan Arukh OC 261 and Shabbat 34a-35b give several different lengths for the twilight between sunset and night). Nightfall has no common value: 8.5 degrees below the horizon (Hebcal Havdalah default, KosherJava), 7.083 degrees (Geonim, KosherJava), 72 min, 42 or 50 min (Hebcal options); the sources disagree and none is the common convention. COMPUTED (astronomy-engine, 2026-11-18): after sunset the Sun reaches -7.083 degrees in 31 min (Jerusalem), 45 (London), 60 (Oslo) and -8.5 in 38, 55, 72 min; on 2026-06-21 -8.5 degrees is reached 75 min after sunset in London and never in Oslo or Reykjavik, where sunset still exists. A nightfall option adds a threshold crossing (`SearchAltitude` or `sunStateIntervals`) and a value to the option set. **Recommended default:** `midnight`; `sunset` as the only evening value, named "sunset (upper limb)"; no nightfall in this slice.

## 4. Draft pack `hebrew-default` (NOT written to `packages/`)
The brief's "`schemas.yaml`" is `schools.yaml` here, as in the contract and `bazi-default`. Licence: `CC0-1.0` as `western-astrology` (month names, derived roots and facts); it would be `CC0-1.0 AND CC-BY-SA-4.0` if the Wikipedia spellings ship (Q7).

Parser notes (to be `packages/core/src/providers/chart-data-hebrew.ts`, after `chart-data-bazi.ts`): `filesByName(files, ['schools','months','omer','angels'], issues)` finds the files and runs `hostile` (reserved keys, 200,000 values); each table file has a top key `tables`, read by `entries(doc, 'tables', ...)` (ids `^[a-z][a-z0-9-]{0,39}$`, at most `MAX_ITEMS` = 60 tables per file; `sets` is the ziwei rule-set key and is not used); `head()` reads `name` and `source`; `schools.yaml` is read by `schoolsOf(doc, issues, parseOne)` with `convention(row, key, allowed, ...)` for `day_begins` (`midnight`, `sunset`), `angel_dating` (`none`, `quinaries`) and `angel_names` (`agrippa`, `reuchlin`); `pickSchool(data, id)` gives the school, `null` (no schools) or `undefined` (unknown name, so `SCHOOL_UNKNOWN`); `contentHash(docs)` is the 16 hex characters recorded as `pack.hash` and in `cacheKey`. Constraints found in `chart-data.ts`: cell values use `plain()` (no space, no `| \` < >`, no control characters), while `name` (`i18nName`) and `source` (`note`) may hold spaces, so display names such as "Adar I" live under `name:`; **a map keyed by the numbers 1 to 72 fails the id pattern and exceeds 60 entries, so the angels are a list** (the parser checks the length 72 and `n` equal to the position, roots and endings to be Hebrew letters only; roots repeat at 1 and 49, 11 and 17, 14 and 55, so they are not keys; a test recomputes each root from the three verses); the Omer weeks are a list of 7 rows of 7, checked against the rule `inner-she-be-outer`.

```yaml
# method.yaml
schema: seshatlas/method/v1
id: hebrew-default
version: 1.0.0
name: { en: "Hebrew date: month names, Omer pairings, the 72 names" }
description: { en: "Month names of the Hebrew calendar, the 49 Omer pairings and the 72 three-letter names derived from Exodus 14:19-21, written out as data, with named conventions (day begins, angel dating). Calculation tables only; nothing is interpreted." }
publisher: builtin
license: # CC0-1.0 holds only if the reuchlin column of angels.yaml is dropped (Q7 a)
  spdx: "CC0-1.0"
  note: "Month names and sefirah names are common knowledge. The 72 roots are derived by rule from Exodus 14:19-21 (Westminster Leningrad Codex, public domain). Latin spellings: see angels.yaml."
adapter: hebrew
input_kind: chart
data:
  - ./schools.yaml
  - ./months.yaml
  - ./omer.yaml
  - ./angels.yaml
```

```yaml
# months.yaml: lengths are the calendar rule and stay in code; this file holds names and the order of each year kind
schema: seshatlas/hebrew-months/v1
tables:
  default:
    name: { en: "Month names" }
    source: "Hebrew spellings as returned by a public Hebrew date converter (Hebcal.com, CC BY 4.0, read 2026-11-24, unpointed); English names are the keys in title case. zh-CN names are for WORDING-REVIEW."
    months:
      tishri: { name: { en: "Tishri", he: "תשרי" } }
      heshvan: { name: { en: "Heshvan", he: "חשון" } }
      kislev: { name: { en: "Kislev", he: "כסלו" } }
      tevet: { name: { en: "Tevet", he: "טבת" } }
      shevat: { name: { en: "Shevat", he: "שבט" } }
      adar: { name: { en: "Adar", he: "אדר" } }
      adar-i: { name: { en: "Adar I", he: "אדר א׳" } }
      adar-ii: { name: { en: "Adar II", he: "אדר ב׳" } }
      nisan: { name: { en: "Nisan", he: "ניסן" } }
      iyar: { name: { en: "Iyar", he: "אייר" } }
      sivan: { name: { en: "Sivan", he: "סיון" } }
      tammuz: { name: { en: "Tammuz", he: "תמוז" } }
      av: { name: { en: "Av", he: "אב" } }
      elul: { name: { en: "Elul", he: "אלול" } }
    order:
      common: [tishri, heshvan, kislev, tevet, shevat, adar, nisan, iyar, sivan, tammuz, av, elul]
      leap: [tishri, heshvan, kislev, tevet, shevat, adar-i, adar-ii, nisan, iyar, sivan, tammuz, av, elul]
```

```yaml
# omer.yaml: day 1 = 16 Nisan; days 1-49 in order; names only
schema: seshatlas/hebrew-omer/v1
tables:
  default:
    name: { en: "Omer count and its 49 pairings" }
    source: "Day 1 = 16 Nisan: rabbinic reading of Leviticus 23:15-16 (Shulchan Arukh OC 489:1). Pairing rule: week w (outer sefirah), day d of the week (inner), key inner-she-be-outer; checked against all 49 events of a public Hebrew calendar (Hebcal.com, CC BY 4.0, 2026, read 2026-11-24)."
    first: { month: nisan, day: 16 }
    sefirot:
      hesed: { name: { en: "Hesed", he: "חסד" } }
      gevurah: { name: { en: "Gevurah", he: "גבורה" } }
      tiferet: { name: { en: "Tiferet", he: "תפארת" } }
      netzach: { name: { en: "Netzach", he: "נצח" } }
      hod: { name: { en: "Hod", he: "הוד" } }
      yesod: { name: { en: "Yesod", he: "יסוד" } }
      malkhut: { name: { en: "Malkhut", he: "מלכות" } }
    weeks: # row = week (outer sefirah, in the order above), column = day of the week (inner sefirah)
      - [hesed-she-be-hesed, gevurah-she-be-hesed, tiferet-she-be-hesed, netzach-she-be-hesed, hod-she-be-hesed, yesod-she-be-hesed, malkhut-she-be-hesed]
      - [hesed-she-be-gevurah, gevurah-she-be-gevurah, tiferet-she-be-gevurah, netzach-she-be-gevurah, hod-she-be-gevurah, yesod-she-be-gevurah, malkhut-she-be-gevurah]
      - [hesed-she-be-tiferet, gevurah-she-be-tiferet, tiferet-she-be-tiferet, netzach-she-be-tiferet, hod-she-be-tiferet, yesod-she-be-tiferet, malkhut-she-be-tiferet]
      - [hesed-she-be-netzach, gevurah-she-be-netzach, tiferet-she-be-netzach, netzach-she-be-netzach, hod-she-be-netzach, yesod-she-be-netzach, malkhut-she-be-netzach]
      - [hesed-she-be-hod, gevurah-she-be-hod, tiferet-she-be-hod, netzach-she-be-hod, hod-she-be-hod, yesod-she-be-hod, malkhut-she-be-hod]
      - [hesed-she-be-yesod, gevurah-she-be-yesod, tiferet-she-be-yesod, netzach-she-be-yesod, hod-she-be-yesod, yesod-she-be-yesod, malkhut-she-be-yesod]
      - [hesed-she-be-malkhut, gevurah-she-be-malkhut, tiferet-she-be-malkhut, netzach-she-be-malkhut, hod-she-be-malkhut, yesod-she-be-malkhut, malkhut-she-be-malkhut]
```

```yaml
# angels.yaml: the 72 three-letter roots of Exodus 14:19-21 (index = position), the ending, and Latin spellings per list. Names only.
# The reuchlin column is shown for owner question Q7: it is dropped under Q7(a); if it stays, the pack licence becomes CC0-1.0 AND CC-BY-SA-4.0.
schema: seshatlas/hebrew-angels/v1
tables:
  default:
    name: { en: "The 72 names" }
    source: "Roots: Exodus 14:19-21, Westminster Leningrad Codex (public domain), letter n of 14:19, letter n of 14:20 from the end, letter n of 14:21, finals to medial letters; the method is Agrippa, Three Books of Occult Philosophy (1651), III.25 (public domain). Ending (יה or אל, added to the root) as in Agrippa's names and in Reuchlin's list. agrippa: names of Agrippa's table (4 by 18 grid read from the right gives this order). reuchlin: Reuchlin's list as tabulated in English Wikipedia 'Shem HaMephorash' (CC BY-SA 4.0), first spelling of each row."
    lists:
      agrippa: { name: { en: "Agrippa 1651 spelling" } }
      reuchlin: { name: { en: "Reuchlin list, as tabulated by Wikipedia" } }
    angels:
      - { n: 1, root: והו, suffix: יה, agrippa: Vehuiah, reuchlin: Vehuiah }
      - { n: 2, root: ילי, suffix: אל, agrippa: Ieliel, reuchlin: Jelial }
      - { n: 3, root: סיט, suffix: אל, agrippa: Sitael, reuchlin: Sitael }
      - { n: 4, root: עלמ, suffix: יה, agrippa: Elemiah, reuchlin: Elemiah }
      - { n: 5, root: מהש, suffix: יה, agrippa: Mahasiah, reuchlin: Mahasiah }
      - { n: 6, root: ללה, suffix: אל, agrippa: Lelahel, reuchlin: Iehahel }
      - { n: 7, root: אכא, suffix: יה, agrippa: Achaiah, reuchlin: Achaiah }
      - { n: 8, root: כהת, suffix: אל, agrippa: Cahethel, reuchlin: Cahethel }
      - { n: 9, root: הזי, suffix: אל, agrippa: Haziel, reuchlin: Haziel }
      - { n: 10, root: אלד, suffix: יה, agrippa: Aladiah, reuchlin: Aladiah }
      - { n: 11, root: לאו, suffix: יה, agrippa: Lauiah, reuchlin: Laviah }
      - { n: 12, root: ההע, suffix: יה, agrippa: Hahaiah, reuchlin: Hahaiah }
      - { n: 13, root: יזל, suffix: אל, agrippa: Iezalel, reuchlin: Iezalel }
      - { n: 14, root: מבה, suffix: אל, agrippa: Mebahel, reuchlin: Mebahel }
      - { n: 15, root: הרי, suffix: אל, agrippa: Hariel, reuchlin: Hariel }
      - { n: 16, root: הקמ, suffix: יה, agrippa: Hakamiah, reuchlin: Hakamiah }
      - { n: 17, root: לאו, suffix: יה, agrippa: Leviah, reuchlin: Loviah }
      - { n: 18, root: כלי, suffix: אל, agrippa: Caliel, reuchlin: Caliel }
      - { n: 19, root: לוו, suffix: יה, agrippa: Leuuiah, reuchlin: Levuiah }
      - { n: 20, root: פהל, suffix: יה, agrippa: Pahaliah, reuchlin: Pahaliah }
      - { n: 21, root: נלכ, suffix: אל, agrippa: Nelchael, reuchlin: Nelchael }
      - { n: 22, root: ייי, suffix: אל, agrippa: Ieiaiel, reuchlin: Ieiaiel }
      - { n: 23, root: מלה, suffix: אל, agrippa: Melahel, reuchlin: Melahel }
      - { n: 24, root: חהו, suffix: יה, agrippa: Hahuiah, reuchlin: Haiviah }
      - { n: 25, root: נתה, suffix: יה, agrippa: Nithhaiah, reuchlin: Nithhaiah }
      - { n: 26, root: האא, suffix: יה, agrippa: Haaiah, reuchlin: Haaiah }
      - { n: 27, root: ירת, suffix: אל, agrippa: Ierathel, reuchlin: Ierathel }
      - { n: 28, root: שאה, suffix: יה, agrippa: Seehiah, reuchlin: Saeehiah }
      - { n: 29, root: ריי, suffix: אל, agrippa: Reiiel, reuchlin: Reiaiel }
      - { n: 30, root: אומ, suffix: אל, agrippa: Omael, reuchlin: Omael }
      - { n: 31, root: לכב, suffix: אל, agrippa: Lecabel, reuchlin: Lecabel }
      - { n: 32, root: ושר, suffix: יה, agrippa: Vasariah, reuchlin: Vasariah }
      - { n: 33, root: יחו, suffix: יה, agrippa: Iehuiah, reuchlin: Lehuiah }
      - { n: 34, root: להח, suffix: יה, agrippa: Lehahiah, reuchlin: Lehahiah }
      - { n: 35, root: כוק, suffix: יה, agrippa: Chavakiah, reuchlin: Chavakiah }
      - { n: 36, root: מנד, suffix: אל, agrippa: Manadel, reuchlin: Manadel }
      - { n: 37, root: אני, suffix: אל, agrippa: Aniel, reuchlin: Haniel }
      - { n: 38, root: חעמ, suffix: יה, agrippa: Haamiah, reuchlin: Haamiah }
      - { n: 39, root: רהע, suffix: אל, agrippa: Rehael, reuchlin: Rehael }
      - { n: 40, root: ייז, suffix: אל, agrippa: Ieiazel, reuchlin: Ieiazel }
      - { n: 41, root: ההה, suffix: אל, agrippa: Hahahel, reuchlin: Hahahel }
      - { n: 42, root: מיכ, suffix: אל, agrippa: Michael, reuchlin: Mikael }
      - { n: 43, root: וול, suffix: יה, agrippa: Vevaliah, reuchlin: Veualiah }
      - { n: 44, root: ילה, suffix: יה, agrippa: Ielahiah, reuchlin: Ielahiah }
      - { n: 45, root: סאל, suffix: יה, agrippa: Sealiah, reuchlin: Sealiah }
      - { n: 46, root: ערי, suffix: אל, agrippa: Ariel, reuchlin: Ariel }
      - { n: 47, root: עשל, suffix: יה, agrippa: Asaliah, reuchlin: Asaliah }
      - { n: 48, root: מיה, suffix: אל, agrippa: Mihael, reuchlin: Mihael }
      - { n: 49, root: והו, suffix: אל, agrippa: Vehuel, reuchlin: Vehuel }
      - { n: 50, root: דני, suffix: אל, agrippa: Daniel, reuchlin: Daniel }
      - { n: 51, root: החש, suffix: יה, agrippa: Hahasiah, reuchlin: Hahasiah }
      - { n: 52, root: עממ, suffix: יה, agrippa: Imamiah, reuchlin: Imamiah }
      - { n: 53, root: ננא, suffix: אל, agrippa: Nanael, reuchlin: Nanael }
      - { n: 54, root: נית, suffix: אל, agrippa: Nithael, reuchlin: Nithael }
      - { n: 55, root: מבה, suffix: יה, agrippa: Mebahiah, reuchlin: Mebahaiah }
      - { n: 56, root: פוי, suffix: אל, agrippa: Poiel, reuchlin: Poiel }
      - { n: 57, root: נממ, suffix: יה, agrippa: Nemamiah, reuchlin: Nemamiah }
      - { n: 58, root: ייל, suffix: אל, agrippa: Ieialel, reuchlin: Ieialel }
      - { n: 59, root: הרח, suffix: אל, agrippa: Harahel, reuchlin: Harahel }
      - { n: 60, root: מצר, suffix: אל, agrippa: Mizrael, reuchlin: Mizrael }
      - { n: 61, root: ומב, suffix: אל, agrippa: Umabel, reuchlin: Vmabel }
      - { n: 62, root: יהה, suffix: אל, agrippa: Iahhel, reuchlin: Iahhael }
      - { n: 63, root: ענו, suffix: אל, agrippa: Anauel, reuchlin: Anavel }
      - { n: 64, root: מחי, suffix: אל, agrippa: Mehiel, reuchlin: Mehiel }
      - { n: 65, root: דמב, suffix: יה, agrippa: Damabiah, reuchlin: Damabiah }
      - { n: 66, root: מנק, suffix: אל, agrippa: Manakel, reuchlin: Mavakel }
      - { n: 67, root: איע, suffix: אל, agrippa: Eiael, reuchlin: Eiael }
      - { n: 68, root: חבו, suffix: יה, agrippa: Habuiah, reuchlin: Habuiah }
      - { n: 69, root: ראה, suffix: אל, agrippa: Roehel, reuchlin: Roehel }
      - { n: 70, root: יבמ, suffix: יה, agrippa: Iabamiah, reuchlin: Yabamiah }
      - { n: 71, root: היי, suffix: אל, agrippa: Haiaiel, reuchlin: Haiaiel }
      - { n: 72, root: מומ, suffix: יה, agrippa: Mumiah, reuchlin: Mumiah }
```

```yaml
# schools.yaml: default has no angel dating; "quinaries" is one reading and says so
schema: seshatlas/hebrew-schools/v1
default: default
schools:
  default:
    name: { en: "Common" }
    description: { en: "The Hebrew date of the civil day (day begins at midnight), the Omer count from 16 Nisan, no angel dating." }
    source: "Civil-midnight date as Intl and ICU; Omer from 16 Nisan, the rabbinic reading."
    months: default
    omer: default
    angels: default
    conventions: { day_begins: midnight, angel_dating: none, angel_names: agrippa }
  quinaries:
    name: { en: "72 quinaries from 0 degrees Aries (a reading)" }
    description: { en: "Angel n for the Sun's tropical longitude in [5(n-1), 5n) degrees at the birth instant." }
    source: "Agrippa III.25 says the 72 names are set over the 72 celestial quinaries. The 5 degree width, the 0 degree Aries start, the tropical frame and the index order are this pack's reading; no source read states them."
    months: default
    omer: default
    angels: default
    conventions: { day_begins: midnight, angel_dating: quinaries, angel_names: agrippa }
  # five-day blocks: NOT SHIPPED (no readable source: start, leftover days and assignment are unknown)
```

## 5. Own arithmetic versus Intl
Oracle: Node `v24.22.1`, ICU 78.3, CLDR 48.0; `new Intl.DateTimeFormat('en-u-ca-hebrew', { timeZone: 'UTC', year, month: 'long', day })` at noon UTC of each civil day; map `Tishri Heshvan Kislev Tevet Shevat 'Adar I' 'Adar II' Adar Nisan Iyar Sivan Tamuz Av Elul` to the keys (`Tamuz` to `tammuz`; Intl has no leap flag, so it comes from `adar-i` and `adar-ii`). The test asserts `resolvedOptions().calendar === 'hebrew'` first, so a Node with degraded ICU fails loudly.

| Run (re-run by the consolidator) | Days | Mismatches |
|---|---|---|
| collector's `cross-check.mjs`, 1583-01-01 to 2200-12-31 | 225,720 | 0 (0.35 s) |
| consolidator's code of section 2.1, 1582-10-15 to 2200-12-31, plus civil to Hebrew to civil | 225,798 | 0, 0 round-trip failures |
| same, 2201-01-01 to 3000-12-31 | 292,194 | 0 |
| same, 3001-01-01 to 9999-12-31 | 2,556,332 | 0 |
| same code inside Chromium 156.0.8078.4 and WebKit 27.2 (Playwright, 1582-10-15 to 2200-12-31) | 225,798 each | 0 each (Firefox did not launch: not run) |

All 14 English month names appear in all three engines. The whole 3,074,324 days take about 4 s in Node (1582 to 2200 alone 0.4 s), so CI can run all of it. The browser runs were done once by hand and are not a CI test: nothing at run time reads `Intl`.

**Fixtures** (civil date to AM year, month key, day, leap). CONFIRMED rows were read from the Hebcal converter (`https://www.hebcal.com/converter?cfg=json&gy=Y&gm=M&gd=D&g2h=1`) by the consolidator on 2026-11-24 (or from the Hebcal Rosh Hashana and Pesach list, collector); Hebcal's software is GPL-2.0 and not used, only its output (CC BY 4.0).

| Civil | AM | Month key | Day | Leap | Note | Status |
|---|---|---|---|---|---|---|
| 2026-11-18 | 5787 | kislev | 8 | yes | the plan's lead; 5787 is 385 days (complete leap) | CONFIRMED |
| 2026-09-12 | 5787 | tishri | 1 | yes | Rosh Hashana; next Rosh 2027-10-02 = 5788 tishri 1 (CONFIRMED) | CONFIRMED |
| 2024-02-29 | 5784 | adar-i | 20 | yes | 5784 is 383 days (deficient leap) | CONFIRMED |
| 2024-03-11 | 5784 | adar-ii | 1 | yes | first day after Adar I (30 days: 2024-03-10 is adar-i 30) | CONFIRMED (03-10 COMPUTED ONLY) |
| 2024-03-24 | 5784 | adar-ii | 14 | yes | Purim | CONFIRMED |
| 2023-12-12 | 5784 | kislev | 29 | yes | deficient leap: Kislev 29 | CONFIRMED |
| 2021-09-07 | 5782 | tishri | 1 | yes | 5782 is 384 days (regular leap); next Rosh 2022-09-26 | CONFIRMED |
| 2024-12-01 | 5785 | heshvan | 30 | no | complete common (355): Heshvan 30 | CONFIRMED |
| 2025-12-20 | 5786 | kislev | 30 | no | regular common (354): Kislev 30 | CONFIRMED |
| 2020-12-15 | 5781 | kislev | 29 | no | deficient common (353): Kislev 29 | CONFIRMED |
| 2026-04-02 | 5786 | nisan | 15 | no | Pesach I; `omer` null | CONFIRMED |
| 2026-04-03 | 5786 | nisan | 16 | no | `omer` 1 | CONFIRMED |
| 2026-05-21 | 5786 | sivan | 5 | no | `omer` 49 | CONFIRMED |
| 2027-04-23 | 5787 | nisan | 16 | yes | `omer` 1, leap year | CONFIRMED |
| 2027-06-10 | 5787 | sivan | 5 | yes | `omer` 49, leap year | CONFIRMED |
| 1582-10-15 | 5343 | tishri | 19 | no | lower bound | COMPUTED ONLY |
| 2200-12-31 | 5961 | tevet | 24 | yes | the collector's upper bound | COMPUTED ONLY |
| 9999-12-31 | 13760 | heshvan | 28 | no | upper bound if Q4 option (a) | COMPUTED ONLY |
| -3760-09-07 (proleptic) | 1 | tishri | 1 | no | AM 1 epoch, a Monday; OUT OF RANGE for the provider, for `civilFromHebrew` only | CONFIRMED (Wikibooks, ICU4X test) |

**Year types** (Rosh to next Rosh, all CONFIRMED by Hebcal Rosh dates): 353 days 5781 (2020-09-19 to 2021-09-07); 354 days 5786 (2025-09-23 to 2026-09-12); 355 days 5785 (2024-10-03 to 2025-09-23); 383 days 5784 (2023-09-16 to 2024-10-03); 384 days 5782; 385 days 5787. Heshvan and Kislev are 29/29, 29/30 and 30/30 for the three kinds. Lengths over AM 5343 to 5961 (code): 353 x62, 354 x151, 355 x178, 383 x96, 384 x31, 385 x101.

**Range (recommendation).** Lower bound 1582-10-15 (first Gregorian day, as MM.3a; the 78 days of 1582 pass, so 1583 is not needed). Upper bound 9999-12-31: the rules have no drift, the arithmetic agrees with three engines to 9999, and the other providers read years 1 to 9999. The collector recommended 2200-12-31, the span of the dense test; my own run covers every day to 9999, so the only reason for 2200 is caution (Q4). The independent anchors (Hebcal) cover 2019 to 2030 and the fixtures above; beyond them only agreement with ICU stands, which shows the arithmetic is the calendar's rule, not that a historical date is right before the fixing of the calendar (359 CE). The `sunset` path is not verified outside the ephemeris range (Western uses 1000 to 3000).

## 6. Open questions for the owner
1. **What starts the Hebrew day for `sunset`** (section 2.3 of the contract). (a) `midnight` default plus `sunset` only [recommended]; (b) add `nightfall` with a stated angle (8.5 degrees is the most used; no common value); (c) `nightfall` instead of `sunset`. Otherwise: (b) and (c) change the option set, the kernel call (a threshold crossing), the fixtures and the polar cases (Oslo has no 8.5 degree nightfall at midsummer).
2. **A day with no sunset (polar).** (a) refuse with a typed state and a new code `SUNSET_UNAVAILABLE` (needs `ChartErrorCode`, `ChartReason`, `REASON`, strings; the contract says "existing codes only") [recommended]; (b) refuse with `OPTION_INVALID` and a plain message; (c) fall back to `midnight`, recorded in the payload (a stated rule, but a different result). Otherwise: (c) means the payload must say which day began how.
3. **`approximate` time with `sunset`.** (a) compute, flag it as Western does [recommended]; (b) refuse. An approximate time near sunset can change the date.
4. **Upper bound.** (a) 9999-12-31 [recommended]; (b) 2200-12-31. Only the constant, the error text and the test span change.
5. **Lower bound.** (a) 1582-10-15 [recommended, same as MM.3a]; (b) 1583-01-01.
6. **Angel dating** (section 2.3): (A) names only, `angel` stays `null`, or the key is dropped from the slice and the contract; (B) one school `quinaries`, labelled as a reading, off by default [recommended if the key stays]; (C) wait for a legible source for five-day blocks; (D) both: not recommended. Under B: a date-only birth on one of about 72 days a year gets `angel: null` with a reason (never a guess), and `library` records the ephemeris backend and version.
7. **Latin spellings.** (a) Agrippa 1651 only, all public domain [recommended]; (b) both lists as pack data the person chooses (`angel_names`), which makes the pack `CC0-1.0 AND CC-BY-SA-4.0` for the Reuchlin column; (c) Reuchlin only. The Hebrew roots and endings are unaffected.
8. **Omer schools.** (a) the rabbinic reading only [recommended]; (b) add Karaite and Samaritan as schools: needs a neutral source for the Sunday rule, which was not found.
9. **Pack licence.** `CC0-1.0` as `western-astrology` [recommended], or `CC0-1.0 AND CC-BY-SA-4.0` with Q7(b).
10. **Tab and zh-CN names** of Hebrew terms go to `docs/WORDING-REVIEW.md` for a native reader (contract 5.8); not an owner decision here.

## 7. Contract corrections (proposed text; the files are not edited)
`docs/handoffs/mm-contracts.md` section 6.2:
- **Applicability.** Old: "`requires: ['birth']`, time `'date'`, place optional (needed only for `day_begins: sunset`)." New: "`requires: ['birth']`, time `'date'`, place optional. `CHART_NEEDS` is a static row, so `day_begins: sunset` is checked in `compute`: `requireBirth` (else `BIRTH_TIME_UNKNOWN`) and both `location.lat` and `location.lon` (else `LONGITUDE_REQUIRED`). `chartApplicability` tests `lon` only today (`chart.ts:109`); it must test both."
- **Oracle.** Old: "**with Node's `Intl` Hebrew calendar as the test oracle** over a wide span of dates plus published anchors from the evidence step." New: "**with Node's `Intl` Hebrew calendar as the test oracle** over every civil day from 1582-10-15 to the upper bound (about 4 s to 9999-12-31; the test first asserts `resolvedOptions().calendar === 'hebrew'`), plus the published anchors of `mm-3b-status.md` section 5."
- **Sunset.** Old: "For sunset reuse the existing kernel `rectify/sun/sun.ts` `sunriseSunset` (`:24`, importable via `rectify/index.ts:16-17`); the evidence step states the sunset convention and cites it." New: "For sunset reuse `sunriseSunset` (`:24`, `rectify/index.ts:17`). The window starts at the Sun's upper transit of the civil day (`SearchHourAngle`), never at midnight or noon; take the sunset of the day and of the day before; before the earlier one the date is H(d-1), from the later one H(d+1), otherwise H(d). The instant is the sunset of the upper limb with refraction (centre about -0.83 degrees); nightfall (tzeit) is not offered (owner Q1). A day with no sunset is refused per owner Q2. A `sunset` `date` and `omer` pass `chartsMayLeave` and `chartPlaceMayLeave`; with the place gate closed they are omitted."
- **Angel option.** Old: "`angel_dating` (two conventions as schools; names only)." New (if Q6 B): "`angel_dating` (`none` default, or `quinaries`: the Sun's tropical longitude at the birth instant in 5 degree arcs from 0 degrees Aries, labelled as the pack's reading of Agrippa III.25; the five-day convention is not built, no legible source). The convention needs the birth instant, so it is the one place where the slice reads an ephemeris."
- **Payload.** Old: "`date` (year, month key, day, leap flag), `omer` (day 1 to 49, or null outside the count), `angel` (index 1 to 72 and key, by the chosen convention), `library`, `options`, `pack`." New: "`date` (year, month key, day, leap flag; the month key is the year's own: `adar` only in a common year, `adar-i` and `adar-ii` only in a leap year), `omer` (day 1 to 49, or null outside the count), `angel` (`{ index, key }` by the chosen convention; `null` when `angel_dating` is `none`; `{ index: null, key: null, reason: 'time_needed' }` when a date-only birth falls on a day that holds a quinary boundary), `library` (also the ephemeris backend and version when `angel` was computed), `options`, `pack`."
- **Codes.** Old: "Codes: existing only. Round: R-3b." New: "Codes: existing only, plus `SUNSET_UNAVAILABLE` if the owner accepts Q2 (a). Round: R-3b."
- **Fixtures.** Old: "Fixture leads: 8 Kislev 5787 on 2026-11-18; Omer day 49; a leap year; ICU against the arithmetic over the whole supported range." New: "Fixtures: the table of `mm-3b-status.md` section 5 (all three year kinds, a leap year, Omer 1 and 49 in a common and a leap year, both range bounds), the sunset fixtures of its section 3 (Jerusalem and the Reykjavik case), and ICU against the arithmetic over the whole supported range."

`docs/ideas/more-methods.md` section 6.3b:
- Old: "The date comes from the platform's `Intl` Hebrew calendar (verified here: 2026-11-18 is 8 Kislev 5787 in Node 24). Month names are normalised to keys in code (leap-year Adar I and II)." New: "The date is computed by an own implementation of the calendar's arithmetic in core (2026-11-18 is 8 Kislev 5787; month keys follow the year: `adar` in a common year, `adar-i` and `adar-ii` in a leap year); `Intl` is the test oracle only."
- Old (the next line of the same paragraph): "Risk: ICU data differs between engines, so the evidence step compares Node and Chromium; the Hebrew calendar is arithmetic, so a small own implementation is the fallback." New: "Closed by the evidence step: Node 24, Chromium 156 and WebKit 27.2 agree with the arithmetic on every civil day from 1582-10-15 to 2200-12-31, and no engine's ICU data is read at run time."
- Old: "the 72 birth angels by date (two dating conventions as schools; names only)" New: "the 72 names derived from Exodus 14:19-21 (names only); a dating of a birth to one of them is built only if the owner accepts a stated reading (owner Q6): no source read gives a rule, and by the Sun's longitude about 1 date-only birth in 5 has no single angel".

## 8. What was not verified; licence notes
**Not verified.** Firefox (did not launch). A Chromium parity test as part of CI (the one-off run of section 5 is not a test). A real phone or another OS's ICU. The 1651 print of Agrippa (only the transcription), the 1533 Latin table, Reuchlin 1517 (the Wikipedia list is cited, not the book), Lenain 1823 (illegible). Sefaria halakha numbers against a print; the 4th edition chapter of *Calendrical Calculations*. The Torat Or and Emden printed Omer strings (the Hebcal output was used instead). The accuracy of `sunriseSunset` outside about 1700 to 2200 and at the polar edge (a one-sided result is untested in the repo); the practice of dating a birth after sunset (only search snippets). The Reykjavik and Jerusalem sunset fixtures are COMPUTED ONLY. No browser test, no pack parser, no Docker boot was run (nothing is built).

**Licences and attribution strings** (for `ATTRIBUTION.md` and `docs/ATTRIBUTION-deps.md` when built):
- Exodus 14:19-21 and Leviticus 23:15-16 Hebrew: "Westminster Leningrad Codex as encoded by the Open Scriptures Hebrew Bible project (https://github.com/openscriptures/morphhb); the text is in the public domain. The project's morphology data (CC BY 4.0) is not used."
- Agrippa names and derivation: "H. C. Agrippa, Three Books of Occult Philosophy, English translation of 1651, Book III chapter 25 (public domain); names read in a web transcription and used as facts."
- Reuchlin spellings, only if Q7 (b): "Reuchlin's list of the 72 names (De arte cabalistica, 1517) as tabulated in English Wikipedia, 'Shem HaMephorash' (CC BY-SA 4.0), which cites Goodman's 1993 translation (not used)." Names are facts, but the compilation carries CC BY-SA.
- Calendar rules: Maimonides, Mishneh Torah, Hilkhot Kiddush HaChodesh ch. 6 to 8 (Hebrew, public domain). Formulas cited from Dershowitz and Reingold, *Calendrical Calculations* (Cambridge University Press): cited, no code copied. ICU4X `calendrical_calculations` (Apache-2.0): the epoch constant cited, no code copied. Wikipedia and Wikibooks: pointers only.
- Fixtures and the Omer pairing check: "Dates and pairings checked against output of the Hebcal.com web APIs (Creative Commons Attribution 4.0, https://www.hebcal.com), read 2026-11-24." Its software (GPL-2.0) is not used. The licence line is from the site footer (summary read).
- Intl (ICU 78.3, Unicode licence): test oracle only, nothing shipped. astronomy-engine 2.1.19 (MIT): already a dependency, used for the sunset and the quinary longitude.
- Unclear: the Sefaria English translations (not used), the Wikibooks licence version (facts only), the JewFAQ and Russinoff snippets (not cited).

## 9. Build (2026-11-25)

Decisions and deviations: `docs/adr/0120-mm3b-hebrew-date.md`. SPEC 12.10 is the text built to. The pattern is MM.3a (ADR-0119).

### What exists
| Area | Where |
|---|---|
| Core | `packages/core/src/providers/hebrew.ts` (provider, render, `hebrewVariables`), `hebrew-calendar.ts` (arithmetic), `chart-data-hebrew.ts` (pack parser); `chart.ts` (`SUNSET_UNAVAILABLE`, the `CHART_NEEDS` row), `domain/settings.ts` (group `hebrew`), `api/views/context.ts` (`'hebrew'`, `sunset_unavailable`), registry, pack registration, `docs/CHART-DATA-PACKS.md` |
| Pack | `packages/packs/methods/hebrew-default/` (months, omer, angels, schools, method.yaml, ATTRIBUTION.md); pack folders 25 to 26 |
| Server | the MM.3a wiring plus the place gate for `sunset`: `context/charts.ts` (`PLACE_GATED`), `llm/bundle.ts` (the stored-snapshot filter), `chart-options.ts`, `chart-packs.ts`, `packs/chart-choices.ts` |
| Web | `charts/HebrewChart.svelte`, `payload.ts` (`hebrewPayload`), `fixes.ts`, the Charts form row, Composer variables, 45 keys in en and zh-CN (zh-TW generated, `hant-table.generated.ts` regenerated) |
| Tests | core: calendar vs `Intl`, provider, parser, settings; server: gate matrix (104), switch-off (12), typed states (13), web contract (6); web: tab (23), form (9), Composer (4); `packages/packs/hebrew-pack.test.ts` (13); `e2e/tests/mm-hebrew.spec.ts` (9); `scripts/docker-hebrew-smoke.mjs` |

### Proof
- `corepack pnpm check`: exit 0 (620 test files, 10,155 tests; guard, portability with no new baseline entry, schemas, zh-TW, Biome, every typecheck).
- The arithmetic equals Node's `Intl` Hebrew calendar on every civil day from 1582-10-15 to 9999-12-31 (3,074,324 days, round trips included, about 2.3 s); the published anchors (2026-11-18 is 8 Kislev 5787, the Omer day 49 on 5 Sivan, the Rosh Hashanah dates, the three year types) pass. Four mutations (noon sunset window, `>` for `>=`, UTC date, a missing third case) are each caught.
- Place gate: ten profile cases for each of `midnight` and `sunset` against bundle, variables, copy, file export and MCP; reverting the bundle's stored-snapshot filter fails the one case it protects; the e2e shows the "Not shown" line twice and no date under `pseudonymize` + `keep_birth_data` without `keep_locations`, the date with `midnight`, and the sunset date with `keep_locations`.
- e2e `mm-hebrew.spec.ts`: 9 of 9 on two runs (Chromium only): tab absent while off; on (8 Kislev 5787, the Omer outside the count and Omer 49 of 49); typed states with the exact fix text (no birth, 1500, no place, date-only birth, Tromso at midsummer); sunset against midnight in Jerusalem (16:30 gives 8 Kislev, 16:50 gives 9 Kislev); the angel dating; the gate; five tabs by keyboard, 390 px and axe in light and dark; off again.
- Docker (OrbStack): the full image built in 54 s with `hebrew-default` inside; `docker-hebrew-smoke.mjs` (Jerusalem, 2026-11-18: 8 Kislev 5787 and a leap year; `sunset` still 8 Kislev before local sunset; the dating answered with an angel, 48 of 72, key `mihael`, so the Swiss data files are in the image), and the mesoamerican, guide, chart-style and chart-PNG smokes all exit 0; no container left. The image `seshatlas:mm3b` stays in OrbStack.

### Open and not verified
- **R-3b2:** the seventh payload key `labels` is not in SPEC 12.10 as applied; no amendment is drafted yet (same as R-3a2).
- No glossary, no (i), no Background for this tab yet. The zh names (the month names, the sefirot, the 72 names, 俄梅珥, 七十二名, 闰年/平年 and the dating sentence) are in `WORDING-REVIEW.md` ("MM.3b") for the native reader.
- The angel dating has no source for its rule: the pack declares `quinaries` as its own reading, the option defaults to `none`, and SPEC 12.10 asserts no rule.
- Not run: WebKit and Firefox e2e, 390 px and forced colours by eye, a real phone, a screen reader; sunset accuracy outside about 1700 to 2200; the `keep_locations` copy is checked through the API route, not the dialog.
