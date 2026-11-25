# MM.3a status (Mesoamerican): evidence step (2026-11-24) and build (2026-11-25)

Written 2026-11-24 by the MM.3a evidence consolidator (Sonnet), after two Haiku collectors. Contract: `docs/handoffs/mm-contracts.md` 6.1; plan: `docs/ideas/more-methods.md` 6.3a.
`SPEC.md`, `README.md`, `schemas/`, `AGENT-RULES.md`, the contract and the plan were not edited. Nothing in `packages/` was written.

## 1. Status
- Evidence step: **done 2026-11-24**. Rounds R-0 and R-3a: **authorised by the owner and applied 2026-11-25** (`spec-edit-log.md`). **Built 2026-11-25: see section 9.** (Sections 1 to 8 are the evidence as it was written; the owner's answers of 2026-11-25 accepted its recommended defaults.)
- Label key: CONFIRMED (source) = read by me in that source; COMPUTED ONLY = derived by my scripts (each value by a day-stepping search and by the closed form, JDN from `datetime`) and no source prints it; NOT CONFIRMED; OWNER? = no common convention.
- Scripts, all `python3 -I`, in the session scratchpad (temporary; the orchestrator may copy them), directory `/private/tmp/claude-501/-Users-kwongtn-seshatlas/e858a69e-a7b4-48d7-9f74-4f72f791e9d8/scratchpad/mm-evidence/3a-work/`: `consolidator_calc.py` (dates; Julian JDN by two methods), `consolidator_published_checks.py` (54 checks of published numbers), `consolidator_sweep.py` (integer JDN formula over 298,847 days, bearer rule, Aztec rule), `consolidator_fixtures.py`, `consolidator_tables.py` (the tables of section 4). The collectors' scripts were not reused.
- The collectors' 12 civil fixtures (3a-calendar.md 4.2: Long Count and Tzolk'in number, both constants; 4.3 lords and groups) all reproduce, checked by a parser over their table. **Superseded:** their year-bearer values (they kept the seating's number and changed only the sign; section 2 shows the number moves) and their remark that the constant does not change the bearer.

### Sources (keys used below)
| Key | Source | Read how |
|---|---|---|
| KH | Kettunen and Helmke, *Introduction to Maya Hieroglyphs*, 17th rev. ed., Wayeb 2020 (Tables VII, VIII, X to XIII; Appendices) | PDF from mesoweb.com, text extracted with macOS PDFKit |
| ST | Stuart, "New Year Records in Classic Maya Inscriptions", PARI Journal 5(2):1-6, 2004 | PDF, same |
| MS | Martin and Skidmore, "Exploring the 584286 Correlation", PARI Journal 13(2):3-16, 2012 | PDF, same |
| KE | Kennett et al., *Scientific Reports* 3:1597, 2013 (ETH copy, CC BY-NC-ND 3.0) | PDF, same |
| NM | Smithsonian NMAI, "The Maya Calendar System" (Living Maya Time) and "Quirigua Stela C Deciphered" | PDFs, same |
| CA | Caso, "Nuevos datos para la correlacion de los anos aztecas y cristiano", *Estudios de Cultura Nahuatl* (UNAM); written after Dec 1955; volume and year not read | PDF, same |
| KR | Kruell, "Un encuentro de calendarios", Noticonquista (UNAM) | PDF, same |
| BO | Bolles, FAMSI report 96072, section 3 | web page; used only for the colonial bearer set |
| WP | Wikipedia (Long Count, Haab', Aztec calendar, Lords of the Night; Trecena and Tonalpohualli via the collectors) | pointer only, no text copied |

## 2. Evidence

### 2.1 Algorithm (all integers; `mod(a,b) = ((a % b) + b) % b`)
```
input   civil date (y,m,d) = the date of birth.datetime read in birth.tz (contract 5.4)
refuse  before 1582-10-15 or after 2400-12-31 -> DATE_OUT_OF_RANGE
jdn     a=floor((14-m)/12); yy=y+4800-a; mm=m+12a-3
        jdn = d + floor((153mm+2)/5) + 365yy + floor(yy/4) - floor(yy/100) + floor(yy/400) - 32045
n       = jdn - C            // C = the correlation constant; a pack row must satisfy 300000 <= C <= 1000000 (keeps n > 0, baktun < 20)
long_count   baktun=floor(n/144000); r=n%144000; katun=floor(r/7200); r%=7200; tun=floor(r/360); r%=360; winal=floor(r/20); kin=r%20
tzolkin      number = mod(n+3,13)+1 ; sign = mod(n+19,20)            // sign index 0 = imix ... 19 = ajaw
haab         p = mod(n+348,365) ; month = floor(p/20) (18 = wayeb) ; day = p<360 ? p%20 : p-360      // 0-based, 0 Pop first
calendar_round   { tzolkin, haab }; repeats after 18980 = 260*365/5 days
thirteen_day_group   P = mod(n+159,260) (P=0 is 1 Imix); group = floor(P/13) (0..19, show +1); first_sign = (13*group)%20; day = P%13+1
lord_of_night   r = n%9 ; g = r==0 ? 9 : r                            // G1..G9
year_bearer(k)  start = n - mod(p-k,365)  // latest day on or before n whose Haab position is k (k = 0, 1, 2)
                number = mod(start+3,13)+1 ; sign = mod(start+19,20)
aztec   row with an anchor (a_jdn, a_number, a_sign): P_a = the x in 0..259 with x%13==a_number-1 and x%20==index(a_sign);
        P = mod(P_a + (jdn - a_jdn), 260); number = P%13+1; sign = P%20 (Nahuatl list); group = floor(P/13); first_sign = (13*group)%20
        row `follow: tzolkin`: P = mod(n+159,260), the same as the Maya count, so it moves with C
```
Checked: the JDN formula equals `datetime` ordinal + 1721425 on every day from 1582-10-15 to 2400-12-31 (298,847 days); the closed forms of the bearer rule equal a day-by-day walk (3 constants, k = 0, 1, 2); the Aztec P method equals the direct one. Anchors are stored as JDN integers, so **no Julian-calendar code is needed**.
**Day boundary.** The provider maps one civil day (midnight to midnight) to one day count. That is a convention: MS show 584285, 584286 and 584287 are one Maya day read over two civil days (Poco Uinic eclipse, sunrise or sunset change), and CA explains 7 Cipactli versus 8 Ehecatl by a noon-to-noon Mexica day. The render says "a calendar day".

### 2.2 Per payload key
| Key | Proposed sub-keys | Status and citation |
|---|---|---|
| `long_count` | `baktun, katun, tun, winal, kin` (linear: baktun is 13 after 13.0.0.0.0) | CONFIRMED units 144,000/7,200/360/20/1 and winal 0-17 (KE, KH conversion table); 9.13.3.7.18 = 1,390,838 (KE) and 9.15.6.14.6 = 1,406,446 (KH) reproduce; 13.0.0.0.0 = JDN 2,456,283 and 14.0.0.0.0 = 2407-03-26 (WP, reproduced). Linear continuation: COMPUTED ONLY, KH calls the count linear; OWNER? (Q11) |
| `tzolkin` | `number, sign` | CONFIRMED: 14 consecutive KH rows (9.8.19.17.14 to 9.9.0.1.4), 4 ST dates, MS 11.16.0.0.0 = 13 Ajaw 8 Xul, KH "possible Haab coefficients" for all 20 signs over a Calendar Round; base 0.0.0.0.0 = 4 Ajaw 8 Kumk'u (NM Stela C, NM calendar) |
| `haab` | `day, month` | CONFIRMED 0-based: "counted from 0 to 19" (NM Table 1), "0 Sotz'" (KH); 18 months of 20 + Wayeb of 5 (NM); Wayeb days 0-4 by arithmetic. Minority view (seating = day 20 of the previous month) not implemented (WP Haab', pointer) |
| `calendar_round` | `tzolkin, haab` (a copy, for the render) | CONFIRMED period 18,980 days (KH) |
| `thirteen_day_group` | `index (1..20), first_sign, day` | Structure CONFIRMED (KH Table VII, arithmetic). Naming a group by its first sign is the Aztec custom (WP Trecena, pointer; the list order `(13*j) mod 20` reproduces 1 Cipactli, 1 Ocelotl, 1 Mazatl, 1 Xochitl, 1 Acatl ...). No Maya name found: NOT CONFIRMED; OWNER? (Q3) |
| `lord_of_night` | `g` (1..9) | CONFIRMED rule `n mod 9`, 0 = G9: KH Table VIII and 14 rows reproduce, G9 on 9.9.0.0.0. Maya names of G1 to G8 are unknown; KH gives designations only |
| `year_bearer` | `offset, number, sign` | Sets and offsets CONFIRMED (ST, MS, KH): see 2.3. Rule CONFIRMED: MS give Landa's 12 K'an 1 Pop as 11.16.13.16.4 = 12 K'an 2 Pop in the Classic count, so the `k = 2` bearer of that year is 12 K'an and its `k = 0` bearer is 10 Ik' (the number moves with the offset); ST's four Seating-of-Pop dates are Ik' set days. The default is OWNER? (Q2) |
| `aztec` | `number, sign, group{index, first_sign}, alignment` | Anchor CONFIRMED: 1 Coatl = 13 August 1521 Julian, "completely firm" (CA); Thompson, quoted in CA, finds it agrees day by day with the Chol, Jacalteca, Ixil, Quiche, Cakchiquel, Mixe and (one day corrected) Maya counts. 8 Nov 1519 is then **7 Cipactli** (CA, KR); most sources name it 8 Ehecatl (KR). The Aztec day does not need the Maya constant (see 2.3) |

### 2.3 Options, schools and rows
| Option | Rows | Default | Evidence |
|---|---|---|---|
| `school` | `default`, `thompson-584285`, `martin-skidmore-584286`, `akbal-set`, `kan-set` (section 3) | `default` | each preset is one disagreement below |
| `correlation` (integer; `OPTION_INVALID` if no pack row has it) | **584283**; **584285**; 584286 | **584283** | MS: "the two most widely accepted correlations are 584285 and 584283" (CONFIRMED). 584283 is the one MS tie to scholars who hold that the highland day keepers' count is unbroken (CONFIRMED as MS's statement; Bricker and Bricker 2011 and Prager and Sachse 2009 not opened). 584285 is the value of Thompson's Landa-based reasoning (MS) and the constant KH 2020 use ("modified GMT"). 584286 is MS's own proposal, also Lounsbury 1978:809 "preferably" (MS). KE: new radiocarbon dates "strongly support the GMT correlation" and the correlation "must remain provisional" without independent corroboration; its worked example adds 584283. The name GMT is used for 584283 (WP), for 584285 (KH) and for the family 584280-584285 (MS citing Lounsbury 1978): so rows are labelled by number |
| `aztec_alignment` | `caso` (anchor above); `caso-1519` (8 Ehecatl on 8 Nov 1519 Julian, one day later than `caso` everywhere); `follows-tzolkin` | `caso` | CA, KR. Under 584283 `caso` and `follows-tzolkin` give the same day (CA's Thompson point, reproduced: 13 Aug 1521 is 1 Chikchan). `caso-1519` is the same correlation read with a noon-to-noon day (CA, after R. Long); OWNER? (Q1) |
| bearer set (school only, no option) | `ik-set` k=0 (Ik', Manik', Eb', Kaban), `akbal-set` k=1, `kan-set` k=2 | `ik-set` | ST: Ik' set on the seating of Pop in the Dresden upper margin, at Naranjo, and among the K'iche', Mam, Ixil and Pokomchi (Tedlock 1982:92, via ST); Ak'bal set in the Dresden lower margin and Thompson's "1 Pop" (ST); K'an set in Postclassic Yucatan (ST, BO). MS: a one-day shift gives the Ak'bal set, "a further shift" the K'an set of Landa's time. KH coefficient table: Ik' falls on Haab day 0, 5, 10, 15; Ak'bal 1, 6, 11, 16; K'an 2, 7, 12, 17 |
| Haab numbering | 0-based (display only) | 0-based | NM, KH (CONFIRMED) |
The correlation changes the bearer of **1,036 civil dates** between 1582-10-15 and 2100-12-31 (1,638 to 2400-12-31); the first is 1583-07-16 (1 Eb' under 584283, 13 Manik' under 584285), because a date within two days after a year start falls in the previous year under the other constant.

### 2.4 Date range
- Lower **1582-10-15** (JDN 2,299,161; 1582-10-04 Julian is 2,299,160): COMPUTED by three methods.
- Upper **2400-12-31** recommended (JDN 2,598,007). Reason: baktun 14 starts 2407-03-26 (584283), 2407-03-28 (584285), 2407-03-29 (584286), so every in-range date keeps baktun at 13 or less; no source in hand gives a display rule for 14 and above (KH: the count is linear but the era is cyclical; WP's note is unsigned). The arithmetic stays exact until 20 baktuns (1.0.0.0.0.0 = 4772-10-13, WP). Other chart providers have no common bound (Western 1000 to 3000, the 八字 and 紫微 libraries their own). OWNER? (Q7)

## 3. Draft pack `mesoamerican-default` (not written to `packages/`)
Layout follows `bazi-default`: `method.yaml` lists `data:` files; each file has `schema:`, a `tables` mapping (or `schools`) and a `source` note per table; names only, no meanings. Data-file `schema:` ids are free labels (no list in `packages/`, `apps/` or `scripts/` validates them). The licence is copied from the hand-written `western-astrology` and `iching` packs (`CC0-1.0` plus a note); the owner rules on it (Q8). The zh-CN text below is mine and goes to `docs/WORDING-REVIEW.md` with every Maya and Nahuatl gloss.

`method.yaml`
```yaml
schema: seshatlas/method/v1
id: mesoamerican-default
version: 1.0.0
name: { en: "Mesoamerican calendars: names and conventions", zh-CN: "中美洲历法：名称与约定" }
description: { en: "The twenty day signs in Maya and Nahuatl names, the Haab periods, the Lords of the Night designations, the correlation constants, the Aztec alignments and the year-bearer sets. Names and conventions only; nothing is interpreted.", zh-CN: "二十日符的玛雅与纳瓦特尔名称、哈布历时段、夜之九主编号、对应常数、阿兹特克对位与年载日组。仅为名称与约定，不作解读。" }
publisher: builtin
license:
  spdx: "CC0-1.0"
  note: "Names, numbers and conventions of the calendars, cited per table; no passage of any source is reproduced."
adapter: mesoamerican
input_kind: chart
data:
  - ./schools.yaml
  - ./day-signs.yaml
  - ./haab-months.yaml
  - ./lords.yaml
```
`day-signs.yaml` (position order; `aka` = other spellings accepted as lookups, `kiche` is the proposed Q10 column)
```yaml
schema: seshatlas/mesoamerican-day-signs/v1
tables:
  default:
    name: { en: "Twenty day signs" }
    source: "Maya names (new orthography) and 16th-century Yukatek spellings: Kettunen and Helmke 2020, Tables X and XI. Nahuatl names and order: Caso, Estudios de Cultura Nahuatl (lists of the day signs); Thomas 1894 p. 206 for variants. K'iche' names: Smithsonian NMAI, The Maya Calendar System, Table 2. Names only."
    maya:
      - { key: imix, name: "Imix", kiche: "Imox", glyph: tzolkin-imix }
      - { key: ik, name: "Ik'", kiche: "Iq'", glyph: tzolkin-ik }
      - { key: akbal, name: "Ak'bal", kiche: "Aq'ab'al", glyph: tzolkin-akbal }
      - { key: kan, name: "K'an", kiche: "K'at", glyph: tzolkin-kan }
      - { key: chikchan, name: "Chikchan", kiche: "Kan", aka: [chicchan], glyph: tzolkin-chikchan }
      - { key: kimi, name: "Kimi", kiche: "Kame", aka: [cimi], glyph: tzolkin-kimi }
      - { key: manik, name: "Manik'", kiche: "Kej", glyph: tzolkin-manik }
      - { key: lamat, name: "Lamat", kiche: "Q'anil", glyph: tzolkin-lamat }
      - { key: muluk, name: "Muluk", kiche: "Toj", aka: [muluc], glyph: tzolkin-muluk }
      - { key: ok, name: "Ok", kiche: "Tz'i'", aka: [oc], glyph: tzolkin-ok }
      - { key: chuwen, name: "Chuwen", kiche: "B'atz'", aka: [chuen], glyph: tzolkin-chuwen }
      - { key: eb, name: "Eb", kiche: "E", glyph: tzolkin-eb }
      - { key: ben, name: "Ben", kiche: "Aj", glyph: tzolkin-ben }
      - { key: ix, name: "Ix", kiche: "I'x", glyph: tzolkin-ix }
      - { key: men, name: "Men", kiche: "Tz'ikin", glyph: tzolkin-men }
      - { key: kib, name: "Kib", kiche: "Ajmaq", aka: [cib], glyph: tzolkin-kib }
      - { key: kaban, name: "Kaban", kiche: "No'j", aka: [caban], glyph: tzolkin-kaban }
      - { key: etznab, name: "Etz'nab", kiche: "Tijax", glyph: tzolkin-etznab }
      - { key: kawak, name: "Kawak", kiche: "Kawoq", aka: [cauac], glyph: tzolkin-kawak }
      - { key: ajaw, name: "Ajaw", kiche: "Ajpu'", aka: [ahau], glyph: tzolkin-ajaw }
    nahuatl:
      - { key: cipactli, name: "Cipactli", glyph: tonalpohualli-cipactli }
      - { key: ehecatl, name: "Ehecatl", glyph: tonalpohualli-ehecatl }
      - { key: calli, name: "Calli", glyph: tonalpohualli-calli }
      - { key: cuetzpalin, name: "Cuetzpalin", aka: [cuetzpallin], glyph: tonalpohualli-cuetzpalin }
      - { key: coatl, name: "Coatl", aka: [cohuatl], glyph: tonalpohualli-coatl }
      - { key: miquiztli, name: "Miquiztli", glyph: tonalpohualli-miquiztli }
      - { key: mazatl, name: "Mazatl", glyph: tonalpohualli-mazatl }
      - { key: tochtli, name: "Tochtli", glyph: tonalpohualli-tochtli }
      - { key: atl, name: "Atl", glyph: tonalpohualli-atl }
      - { key: itzcuintli, name: "Itzcuintli", glyph: tonalpohualli-itzcuintli }
      - { key: ozomatli, name: "Ozomatli", glyph: tonalpohualli-ozomatli }
      - { key: malinalli, name: "Malinalli", aka: [mallinalli], glyph: tonalpohualli-malinalli }
      - { key: acatl, name: "Acatl", glyph: tonalpohualli-acatl }
      - { key: ocelotl, name: "Ocelotl", glyph: tonalpohualli-ocelotl }
      - { key: cuauhtli, name: "Cuauhtli", aka: [quauhtli], glyph: tonalpohualli-cuauhtli }
      - { key: cozcacuauhtli, name: "Cozcacuauhtli", aka: [cozcaquauhtli], glyph: tonalpohualli-cozcacuauhtli }
      - { key: ollin, name: "Ollin", aka: [olin], glyph: tonalpohualli-ollin }
      - { key: tecpatl, name: "Tecpatl", glyph: tonalpohualli-tecpatl }
      - { key: quiyahuitl, name: "Quiyahuitl", aka: [quiahuitl], glyph: tonalpohualli-quiyahuitl }
      - { key: xochitl, name: "Xochitl", glyph: tonalpohualli-xochitl }
```
`haab-months.yaml`
```yaml
schema: seshatlas/mesoamerican-haab-months/v1
tables:
  default:
    name: { en: "Nineteen Haab periods" }
    source: "Kettunen and Helmke 2020, Tables XII and XIII (new orthography beside the 16th-century spelling); 18 periods of 20 days and Wayeb of 5: Smithsonian NMAI, The Maya Calendar System, Table 1. Names only."
    months:
      - { key: pop, name: "Pop", days: 20 }
      - { key: wo, name: "Wo", aka: [uo], days: 20 }
      - { key: sip, name: "Sip", aka: [zip], days: 20 }
      - { key: sotz, name: "Sotz'", aka: [zotz], days: 20 }
      - { key: sek, name: "Sek", aka: [tzec], days: 20 }
      - { key: xul, name: "Xul", days: 20 }
      - { key: yaxkin, name: "Yaxk'in", days: 20 }
      - { key: mol, name: "Mol", days: 20 }
      - { key: chen, name: "Ch'en", days: 20 }
      - { key: yax, name: "Yax", days: 20 }
      - { key: sak, name: "Sak", aka: [zac], days: 20 }
      - { key: keh, name: "Keh", aka: [ceh], days: 20 }
      - { key: mak, name: "Mak", aka: [mac], days: 20 }
      - { key: kankin, name: "K'ank'in", days: 20 }
      - { key: muwan, name: "Muwan", aka: [muan], days: 20 }
      - { key: pax, name: "Pax", days: 20 }
      - { key: kayab, name: "K'ayab", days: 20 }
      - { key: kumku, name: "Kumk'u", aka: [cumku], days: 20 }
      - { key: wayeb, name: "Wayeb", aka: [uayeb], days: 5 }
```
`lords.yaml`
```yaml
schema: seshatlas/mesoamerican-lords/v1
tables:
  maya:
    name: { en: "Nine Lords of the Night (Maya, G1 to G9)" }
    source: "The designations of the glyph series G1 to G9: Kettunen and Helmke 2020, Table VIII. The Maya names of G1 to G8 are unknown; no name is stored for any lord. The cycle rule is code (n mod 9, 0 = G9)."
    lords:
      - { key: g1, name: "G1" }
      - { key: g2, name: "G2" }
      - { key: g3, name: "G3" }
      - { key: g4, name: "G4" }
      - { key: g5, name: "G5" }
      - { key: g6, name: "G6" }
      - { key: g7, name: "G7" }
      - { key: g8, name: "G8" }
      - { key: g9, name: "G9" }
```
`schools.yaml` (the three row groups sit beside `schools`; each row has `source` and is read like a table)
```yaml
schema: seshatlas/mesoamerican-schools/v1
default: default
correlations:
  c584283:
    name: "584283"
    jdn: 584283
    source: "Used by KE 2013 (584283 added to the Long Count) and, per Martin and Skidmore 2012 (PARI 13(2)), favoured by scholars who hold the highland day count unbroken. 13.0.0.0.0 is 21 December 2012 (Smithsonian NMAI)."
  c584285:
    name: "584285"
    jdn: 584285
    source: "The value of Thompson's Landa-based reasoning (Martin and Skidmore 2012) and the constant Kettunen and Helmke 2020 use; with 584283 one of the two most widely accepted. 13.0.0.0.0 is 23 December 2012."
  c584286:
    name: "584286"
    jdn: 584286
    source: "Proposed in Martin and Skidmore 2012 (Poco Uinic eclipse, JDN 2009802 minus 1425516); Lounsbury 1978:809 as quoted there."
aztec_alignments:
  caso:
    name: { en: "1 Coatl is 13 August 1521 (Julian)" }
    anchor: { jdn: 2276828, number: 1, sign: coatl }
    source: "Caso, Estudios de Cultura Nahuatl: 1 Coatl = 13 August 1521 Julian, called completely firm; 8 November 1519 is then 7 Cipactli (Caso; Kruell, Noticonquista)."
  caso-1519:
    name: { en: "8 Ehecatl is 8 November 1519 (Julian)" }
    anchor: { jdn: 2276184, number: 8, sign: ehecatl }
    source: "The day name most sources give for Cortes's entry (Kruell); one day later than the Caso anchor, which Caso explains by a day counted from noon to noon."
  follows-tzolkin:
    name: { en: "Same number and position as the Tzolk'in" }
    follow: tzolkin
    source: "Positions of the two lists correspond (Imix = Cipactli); with 584283 this equals the Caso row (Caso, quoting Thompson)."
year_bearers:
  ik-set: { name: { en: "Ik' set (seating of the first period)" }, offset: 0, source: "Stuart 2004, PARI Journal 5(2); Kettunen and Helmke 2020 (Ik' falls on Haab day 0, 5, 10, 15)." }
  akbal-set: { name: { en: "Ak'bal set (one day later)" }, offset: 1, source: "Stuart 2004 (Dresden lower margin, Thompson 1950); Martin and Skidmore 2012." }
  kan-set: { name: { en: "K'an set (two days later)" }, offset: 2, source: "Postclassic Yucatan: Stuart 2004; colonial set Kan, Muluc, Hiix, Cauac: Bolles, FAMSI 96072." }
schools:
  default:
    name: { en: "Common" }
    description: { en: "584283; Caso's Aztec day; year bearers on the seating of the first period." }
    source: "Section 2.3 of docs/handoffs/mm-3a-status.md."
    day_signs: default
    haab_months: default
    lords: maya
    correlation: c584283
    aztec_alignment: caso
    year_bearer: ik-set
  thompson-584285: { name: { en: "584285" }, source: "As common, with the 584285 constant.", day_signs: default, haab_months: default, lords: maya, correlation: c584285, aztec_alignment: caso, year_bearer: ik-set }
  martin-skidmore-584286: { name: { en: "584286" }, source: "As common, with the 584286 constant.", day_signs: default, haab_months: default, lords: maya, correlation: c584286, aztec_alignment: caso, year_bearer: ik-set }
  akbal-set: { name: { en: "Ak'bal set" }, source: "As common, year bearer one day after the seating.", day_signs: default, haab_months: default, lords: maya, correlation: c584283, aztec_alignment: caso, year_bearer: akbal-set }
  kan-set: { name: { en: "K'an set" }, source: "As common, year bearer two days after the seating.", day_signs: default, haab_months: default, lords: maya, correlation: c584283, aztec_alignment: caso, year_bearer: kan-set }
```
**How the parser models on `chart-data-bazi.ts`** (`providers/chart-data-mesoamerican.ts`, registered in `packs/check-other.ts` and `packs/context.ts`): `FILES = ['day-signs','haab-months','lords','schools']`, `filesByName` finds each file and runs `hostile` (reserved keys, 200,000 values); `entries(doc,'tables',...)` plus `head()` read each table's `name` and `source` (60 tables and 600-character `source` caps; table, row and school ids match `^[a-z][a-z0-9-]{0,39}$`); the lists inside a table are read like bazi's `mapping`, with `plain(x, 40)` on names (no spaces), 20 signs, 19 periods whose `days` sum to 365, nine lords, unique keys and `aka` entries; the three row groups of `schools.yaml` are also read with `entries()`; `schoolsOf(f.schools, o, parseOne)` reads `default` and `schools`, and `parseOne` checks each reference (`day_signs`, `haab_months`, `lords`, `correlation`, `aztec_alignment`, `year_bearer`) against the tables and rows as `refOf` does for bazi (an unknown one is a `CHART_DATA_INVALID` problem; bazi lets a reference be absent, here a school should name all six; a circular reference cannot arise, nothing references a school). `pickSchool(data, id)` returns the named school, the default, `null` or `undefined` (`SCHOOL_UNKNOWN`). `contentHash` is taken over `{ 'day-signs', 'haab-months', 'lords', 'schools' }`. Option `correlation` is an integer matched against the `jdn` of a row, `aztec_alignment` a row id, else `OPTION_INVALID`.

## 4. Golden fixtures
All civil rows: JDN from `datetime` and the integer formula (agree on every day), values by two scripts; **COMPUTED ONLY** unless the Status says CONFIRMED. Key: bearer = `k=0 / k=1 / k=2`; group = 1-based index and first sign.

### 4.1 Published numbers the internal functions must reproduce (not provider inputs; before 1582 or JDN level)
| Anchor | Published value | Source | Status |
|---|---|---|---|
| 13.0.0.0.0 under 584283 | 21 Dec 2012, Friday, JDN 2,456,283, 4 Ajaw 3 K'ank'in | NM, WP | CONFIRMED |
| 0.0.0.0.0 | 4 Ajaw 8 Kumk'u; 11 Aug 3114 BCE (proleptic Gregorian) | NM, KE, WP | CONFIRMED |
| 14.0.0.0.0; 1.0.0.0.0.0 | 2407-03-26; 4772-10-13 (JDN 3,464,283) | WP | CONFIRMED |
| 9.13.3.7.18 + 584283 | 1,390,838 days, JDN 1,975,121 = 6 Aug 695 (proleptic Gregorian) | KE | CONFIRMED |
| 9.15.6.14.6 + 584285 | 1,406,446 days, JDN 1,990,731 | KH | CONFIRMED. KH print "May 2 AD 738"; the exact proleptic Gregorian date of that JDN is **738-05-03** (KH's last step counts 122 days as the 122nd day). Use the JDN only |
| 11.16.13.16.4 | 1,704,204 days; 12 K'an 2 Pop; 16 July 1553 Julian = JDN 2,288,488; difference 584,284 | MS | CONFIRMED |
| 9.17.19.13.16 | 1,425,516 days; 5 Kib 14 Ch'en; eclipse JDN 2,009,802; difference 584,286 | MS (their figure also lists 13 Ch'en for the first half-day) | CONFIRMED |
| 9.14.14.7.2, 9.18.2.5.17, 9.17.9.2.12, 9.15.12.11.12 | 1 Ik', 3 Kaban, 3 Eb, 6 Eb, each on 0 Pop | ST | CONFIRMED |
| 9.9.0.0.0 to 9.9.0.1.4 and 9.8.19.17.14 to .19 | e.g. 3 Ajaw 3 Sotz' G9; 4 Imix 4 Sotz' G1; 7 Kaban 0 Sek G8 (14 rows) | KH appendix | CONFIRMED |
| 13 Aug 1521 (Julian) | JDN 2,276,828 = 1 Coatl = 1 Chikchan under 584283; 8 Nov 1519 Julian = JDN 2,276,184 = 7 Cipactli, a Tuesday | CA, KR | CONFIRMED anchors. The exact span is 644 days (COMPUTED, three methods); the OCR text of CA reads "645 (646 inclusive)": not resolved, and 644 is what yields 7 Cipactli |

### 4.2 Civil dates, correlation 584283
| Date | Long Count | Calendar Round | Group | Lord | Bearer 0 / +1 / +2 | Status |
|---|---|---|---|---|---|---|
| 1582-10-15 | 11.18.3.9.18 | 13 Etz'nab 11 Sek | 6 Kimi | G9 | 13 Manik' / 1 Lamat / 2 Muluk | COMPUTED ONLY |
| 1600-02-29 | 11.19.1.3.4 | 2 K'an 12 Keh | 15 Ak'bal | G1 | 4 Eb / 5 Ben / 6 Ix | COMPUTED ONLY |
| 1900-02-28 | 12.14.5.9.16 | 10 Kib 4 Pax | 3 Manik' | G7 | 5 Eb / 6 Ben / 7 Ix | COMPUTED ONLY |
| 1900-03-01 | 12.14.5.9.17 | 11 Kaban 5 Pax | 3 Manik' | G8 | 5 Eb / 6 Ben / 7 Ix | COMPUTED ONLY |
| 1970-01-01 | 12.17.16.7.5 | 13 Chikchan 3 K'ank'in | 5 Ben | G1 | 10 Ik' / 11 Ak'bal / 12 K'an | COMPUTED ONLY |
| 2000-01-01 | 12.19.6.15.2 | 11 Ik' 10 K'ank'in | 8 Eb | G5 | 1 Eb / 2 Ben / 3 Ix | COMPUTED ONLY |
| 2000-02-29 | 12.19.7.0.1 | 5 Imix 9 K'ayab | 13 Kaban | G1 | 1 Eb / 2 Ben / 3 Ix | COMPUTED ONLY |
| **2012-12-21** | **13.0.0.0.0** | **4 Ajaw 3 K'ank'in** | 13 Kaban | **G9** | 1 Kaban / 2 Etz'nab / 3 Kawak | date, Long Count, Calendar Round CONFIRMED (NM, WP); G9 follows from KH's rule; rest COMPUTED |
| 2012-12-22 | 13.0.0.0.1 | 5 Imix 4 K'ank'in | 13 Kaban | G1 | 1 Kaban / 2 Etz'nab / 3 Kawak | COMPUTED ONLY (linear count, Q11) |
| 2024-02-29 | 13.0.11.6.7 | 9 Manik' 15 K'ayab | 7 Kawak | G1 | 12 Eb / 13 Ben / 1 Ix | COMPUTED ONLY |
| 2026-11-24 | 13.0.14.2.6 | 7 Kimi 19 Keh | 4 Ajaw | G1 | 2 Manik' / 3 Lamat / 4 Muluk | COMPUTED ONLY |
| 2100-02-28 | 13.4.8.8.5 | 12 Chikchan 13 Kumk'u | 2 Ix | G3 | 10 Eb / 11 Ben / 12 Ix | COMPUTED ONLY |
| 2100-03-01 | 13.4.8.8.6 | 13 Kimi 14 Kumk'u | 2 Ix | G4 | 10 Eb / 11 Ben / 12 Ix | COMPUTED ONLY |
| 2400-12-31 (upper bound) | 13.19.13.12.4 | 2 K'an 2 Pop | 15 Ak'bal | G1 | 13 Ik' / 1 Ak'bal / 2 K'an | COMPUTED ONLY |

Year-start boundary under 584283 (all COMPUTED ONLY): bearer `0 / +1 / +2`.
| Date | Calendar Round | Bearer |
|---|---|---|
| 2012-04-01 | 13 Kib 4 Wayeb | 13 Eb / 1 Ben / 2 Ix |
| 2012-04-02 | 1 Kaban 0 Pop | 1 Kaban / 1 Ben / 2 Ix (the +1 and +2 bearers are still the previous year's) |
| 2012-04-03 | 2 Etz'nab 1 Pop | 1 Kaban / 2 Etz'nab / 2 Ix |
| 2012-04-04 | 3 Kawak 2 Pop | 1 Kaban / 2 Etz'nab / 3 Kawak |

### 4.3 Civil dates, correlation 584285 (all COMPUTED ONLY; group and bearer columns are as in 4.2 except where shown)
| Date | Long Count | Calendar Round | Lord | Note |
|---|---|---|---|---|
| 1582-10-15 | 11.18.3.9.16 | 11 Kib 9 Sek | G7 | |
| 1600-02-29 | 11.19.1.3.2 | 13 Ik' 10 Keh | G8 | group 14 Ok |
| 1900-02-28 | 12.14.5.9.14 | 8 Ix 2 Pax | G5 | |
| 1900-03-01 | 12.14.5.9.15 | 9 Men 3 Pax | G6 | |
| 1970-01-01 | 12.17.16.7.3 | 11 Ak'bal 1 K'ank'in | G8 | |
| 2000-01-01 | 12.19.6.15.0 | 9 Ajaw 8 K'ank'in | G3 | |
| 2000-02-29 | 12.19.6.17.19 | 3 Kawak 7 K'ayab | G8 | |
| 2012-12-21 | 12.19.19.17.18 | 2 Etz'nab 1 K'ank'in | G7 | |
| 2012-12-23 | 13.0.0.0.0 | 4 Ajaw 3 K'ank'in | G9 | COMPUTED ONLY (584285 + 1,872,000). Pointers, not confirmations: WP footnote "various sources place this on December 23"; MS: 13.0.0.0.0 is JDN 584285 in one popular correlation |
| 2024-02-29 | 13.0.11.6.5 | 7 Chikchan 13 K'ayab | G8 | |
| 2026-11-24 | 13.0.14.2.4 | 5 K'an 17 Keh | G8 | |
| 2100-02-28 | 13.4.8.8.3 | 10 Ak'bal 11 Kumk'u | G1 | |
| 2100-03-01 | 13.4.8.8.4 | 11 K'an 12 Kumk'u | G2 | |
| 2400-12-31 | 13.19.13.12.2 | 13 Ik' 0 Pop | G8 | year start: bearer 13 Ik' / 13 Etz'nab / 1 Kawak; group 14 Ok |

### 4.4 Aztec day and group (COMPUTED ONLY; the alignment rows are CONFIRMED anchors in 4.1)
| Date | `caso` (default) | `caso-1519` | `follows-tzolkin` under 584283 / 584285 |
|---|---|---|---|
| 1582-10-15 | 13 Tecpatl, group 6 Miquiztli | 1 Quiyahuitl, group 7 Quiyahuitl | same as `caso` / 11 Cozcacuauhtli, group 6 Miquiztli |
| 1600-02-29 | 2 Cuetzpalin, group 15 Calli | 3 Coatl, group 15 Calli | same / 13 Ehecatl, group 14 Itzcuintli |
| 1900-03-01 | 11 Ollin, group 3 Mazatl | 12 Tecpatl, group 3 Mazatl | same / 9 Cuauhtli, group 3 Mazatl |
| 2000-01-01 | 11 Ehecatl, group 8 Malinalli | 12 Calli, group 8 Malinalli | same / 9 Xochitl, group 8 Malinalli |
| 2012-12-21 | 4 Xochitl, group 13 Ollin | 5 Cipactli, group 13 Ollin | same / 2 Tecpatl, group 13 Ollin |
| 2026-11-24 | 7 Miquiztli, group 4 Xochitl | 8 Mazatl, group 4 Xochitl | same / 5 Cuetzpalin, group 4 Xochitl |
| 2100-03-01 | 13 Miquiztli, group 2 Ocelotl | 1 Mazatl, group 3 Mazatl | same / 11 Cuetzpalin, group 2 Ocelotl |
| 2400-12-31 | 2 Cuetzpalin, group 15 Calli | 3 Coatl, group 15 Calli | same / 13 Ehecatl, group 14 Itzcuintli |

### 4.5 Fixtures with no published confirmation (heading for the test file)
Every civil row of 4.2 to 4.4 except one cell (2012-12-21 under 584283: date, Long Count and Calendar Round CONFIRMED) is **COMPUTED ONLY by `consolidator_calc.py`, `consolidator_fixtures.py` and `consolidator_tables.py`; an independent re-derivation matches** (the collectors' scripts agree on the twelve dates they also computed, except for the superseded bearer values). The tests should say so in a comment and carry the 4.1 rows as the cited ones.

## 5. Open questions for the owner
| # | Question | Options | Recommended | Changes otherwise |
|---|---|---|---|---|
| 1 | Maya-Aztec alignment default | `caso` / `caso-1519` (the day name after Caso's) / `follows-tzolkin` | `caso`: the only one with a read primary anchor, and equal to the Maya day under 584283 | `schools.yaml` default; every Aztec fixture in 4.4 |
| 2 | Year-bearer set | `ik-set` / `akbal-set` / `kan-set` | `ik-set`: no extra assumption, the highland K'iche' set | default school; the bearer column of every fixture |
| 3 | Naming a thirteen-day group for Maya dates | index plus first sign key (no Maya name exists) / first sign only / hide for Maya | index plus first sign, labelled "group beginning on 1 `sign`" | `thirteen_day_group` shape and its render |
| 4 | Labels for the constants | number only, source in the note / "GMT" and "Thompson" names | number only (the name GMT is used for 584283, 584285 and a family) | row names, settings strings, WORDING-REVIEW |
| 5 | Key spelling | `chikchan` with `aka: [chicchan]` (K&H new orthography) / `chicchan` first; likewise `quiyahuitl` (Wikipedia) or `quiahuitl` (Caso, Thomas) | new orthography for Maya; for Nahuatl `quiyahuitl` with `quiahuitl` and `cuetzpallin` as `aka` | keys in `day-signs.yaml`; saved options and fixtures use keys, so changing later breaks recorded payloads |
| 6 | Pauahtun for G9 | store no name / store "Pauahtun" | no name: KH Table VIII gives designations only; the identification is WP, citing Foster 2005:259 (not opened) | `lords.yaml`; the guide pack |
| 7 | Upper date bound | 2400-12-31 / 2100-12-31 / 4772-10-12 | 2400-12-31 | `DATE_OUT_OF_RANGE` rule, one test, the 2400 fixtures |
| 8 | Licence handling | facts only, Wikipedia as a pointer (CC BY-SA 4.0 text never copied), pack `CC0-1.0` / a share-alike pack | facts only; KH, ST, MS, NM, CA, KR terms are UNCLEAR, KE is CC BY-NC-ND (numbers only) | `method.yaml` licence, `ATTRIBUTION.md`, `docs/LICENSING.md` |
| 9 | Third constant 584286 and where the rows live | include 584286 / only two; rows in `schools.yaml` / a fifth `correlations.yaml` | include; rows in `schools.yaml` (contract names four files) | pack layout, parser, `OPTION_INVALID` set |
| 10 | K'iche' (Q'ij) names as a column | add as drafted / leave out | add: the living count is K'iche'; spelling to be read by a K'iche' reader | `day-signs.yaml`, one display option, WORDING-REVIEW |
| 11 | Long Count after 13.0.0.0.0, and Haab display | linear (13.0.0.0.1) / restart; day shown 0-based / 1-based | linear; 0-based (NM, KH) | `long_count` fixtures 2012-12-22 on; render |
| 12 | Aztec year and Aztec nine lords | out of 3a / add | out: sources disagree on the year start (CA, Tena, Ochoa per WP) and I found no anchor for the nine-lord cycle on Aztec days | later slice |

## 6. Care note
The 260-day count is still kept today by K'iche' daykeepers in highland Guatemala (Q'ij); this tab is a calendar calculation and says so, gives no day meanings and does not present itself as a practice. Respectful references for the background:
1. Tedlock, Barbara, *Time and the Highland Maya*, University of New Mexico Press, 1982 (rev. ed. 1992): the living K'iche' count and its year bearers (cited by ST; not opened).
2. Weeks, John M., Frauke Sachse and Christian M. Prager, *Maya Daykeeping: Three Calendars from Highland Guatemala*, University Press of Colorado (MS cite "Prager and Sachse 2009"; the year is NOT CONFIRMED, catalogues say 2009, WP says 2013; not opened).
3. Smithsonian National Museum of the American Indian, *Living Maya Time* (the calendar pages read here), which shows the K'iche' and Yucatec day names side by side.
zh glosses of Maya, K'iche' and Nahuatl names go to `docs/WORDING-REVIEW.md` for a native reader (not edited here).

## 7. Contract corrections
Exact old text exists only where quoted. **Real old/new pairs:**
| Where | Old | New (proposal) |
|---|---|---|
| contract 6.1 line 318 | "`correlation` (`584283` default; `584285` second; further rows by pack), `aztec_alignment` (the rows are whatever the evidence step finds and cites; if sources differ, each is a school)" | "`correlation` is an integer matched to a row `jdn` in `schools.yaml` (`584283` default, `584285`, `584286`; else `OPTION_INVALID`); `aztec_alignment` is a row id (`caso` default, `caso-1519`, `follows-tzolkin`); the year-bearer set is a school-only convention (`ik-set` default); the rows sit in `schools.yaml` beside `schools`" |
| contract 6.1 line 319 | "`aztec` (sign key, number, group)", `thirteen_day_group`, `lord_of_night`, `year_bearer` with no sub-keys | sub-keys of 2.2; "`aztec` (number, sign key, group, alignment row id)" |
| contract 6.1 line 317 | "Dates before 1582-10-15 are refused with `DATE_OUT_OF_RANGE` (no Julian handling, no guess)." | add "and dates after 2400-12-31"; "Aztec rows store Julian-date anchors as JDN integers, so the code needs no Julian calendar" |
| contract 6.1 line 321 | "Fixture leads: 2012-12-21 is 13.0.0.0.0, 4 Ahau, 3 Kankin under 584283; one anchor per correlation constant, each from a cited source." | "CONFIRMED (NMAI, WP): 2012-12-21 is 13.0.0.0.0, 4 Ajaw 3 K'ank'in under 584283. Published anchors exist at day-count level before 1582 (KE for 584283, KH for 584285, MS for 584283, 584285, 584286); in-range civil fixtures for 584285 are computed twice and labelled so" |
| contract 5.6 line 233 (same lead) | "2012-12-21 is Long Count 13.0.0.0.0, 4 Ahau, 3 Kankin under correlation 584283 ... are leads to confirm" | the 2012 lead is confirmed; spell Ajaw and K'ank'in |
| contract 6.1 line 320 | "`lords.yaml`, `schools.yaml`. **Names only**; meanings go to the glossary." | add "`lords.yaml` holds the designations G1 to G9 only; no Maya name is stored; `schools.yaml` also holds the `correlations`, `aztec_alignments` and `year_bearers` rows; `day-signs.yaml` may carry K'iche' names (Q10)" |
| plan 6.3a line 192 | "(the Goodman-Martinez-Thompson constant 584283 by default, 584285 as the second in common use, further rows by pack)" | "(584283 by default, 584285 second: MS call them the two most widely accepted; 584286 as a published proposal; rows are labelled by number because GMT names 584283, 584285 and a family)" |
| plan 6.3a line 195 | "plus one anchor per correlation" | as the contract line 321 row |

**Corrections to the collectors' notes and the brief** (their text is not in the repo): Weitzel is 774,078 and Smiley is 482,699 (WP table; not used in the pack). "1 Coatl" is 13 August 1521 Julian (CA), never 1519; the 1519 day is 7 Cipactli by Caso's anchor and 8 Ehecatl in most sources. 584285 is Thompson's value (MS) and is not the "Thompson (Lounsbury)" of WP: Lounsbury 1978 preferred 584286 (MS). The correlation does change the bearer of a civil date. The collectors' year-bearer numbers are superseded.

## 8. What was not verified; licence notes
- Not opened: Thompson 1935 and 1950, Tedlock 1982, Edmonson, Bricker and Bricker 2011, Prager and Sachse 2009, Lounsbury 1978 and 1992 (all via MS or ST), Landa, Thomas 1894 (the collector read a third-party copy; Gutenberg answered 503), Boone 2007, Foster 2005, Caso 1939 and 1967. The Nahuatl order was checked against Caso's lists and the collector's Thomas and WP readings, not against Sahagun.
- WP Trecena, Tonalpohualli and Aztec calendar details come from the collectors' reading; the Aztec calendar page has no Caso anchors (I re-read it).
- Not verified: the year or volume of CA; Kennett's text beyond the numbers used; whether any source names a Maya group; the Aztec nine-lord anchor; Tlaxcala; the NMAI and KH licence terms (a search of KH's extracted text found no licence statement).
- Not run: any TypeScript, `corepack pnpm check`, Docker; the zh text is unreviewed.
- **Attribution strings** for the pack's `ATTRIBUTION.md` (facts only, no text copied): "Kettunen, Harri and Christophe Helmke. 2020. Introduction to Maya Hieroglyphs. 17th rev. ed. Wayeb." / "Stuart, David. 2004. New Year Records in Classic Maya Inscriptions. The PARI Journal 5(2):1-6." / "Martin, Simon and Joel Skidmore. 2012. Exploring the 584286 Correlation between the Maya and European Calendars. The PARI Journal 13(2):3-16." / "Kennett, Douglas J. et al. 2013. Correlating the Ancient Maya and Modern European Calendars with High-Precision AMS 14C Dating. Scientific Reports 3:1597 (CC BY-NC-ND 3.0; numbers only)." / "Smithsonian National Museum of the American Indian. The Maya Calendar System (Living Maya Time)." / "Caso, Alfonso. Nuevos datos para la correlacion de los anos aztecas y cristiano. Estudios de Cultura Nahuatl (UNAM)." / "Caso, Alfonso. 1939. La correlacion de los anos azteca y cristiano. Revista Mexicana de Estudios Antropologicos 3(1)." / "Kruell, Gabriel K. Un encuentro de calendarios. Noticonquista, UNAM." / "Bolles, David. FAMSI report 96072, section 3." / "Thomas, Cyrus. 1897. Day Symbols of the Maya Year. In Sixteenth Annual Report of the Bureau of American Ethnology, pp. 199-266 (public domain; Project Gutenberg eBook #18973)." / "Wikipedia contributors, articles Mesoamerican Long Count calendar, Haab', Lords of the Night, Trecena (CC BY-SA 4.0), used as pointers to the sources above; no text is copied."
- Not used: any commercial astrology API, SDK or site; the GPL `maya-dates` library (GPL-3.0-only, not a source for a permissive pack).

## 9. Build (2026-11-25)

Built on the owner's authorisation of R-0 and R-3a (answers of 2026-11-25, section 1). Decisions and deviations: `docs/adr/0119-mm3a-mesoamerican-calendars.md`. SPEC 12.9 is the text built to. No SPEC, README or schema file was edited by the build (R-0 and R-3a were applied separately and logged).

### What exists
| Area | Where |
|---|---|
| Core | `packages/core/src/providers/mesoamerican.ts` (provider, render, variables), `mesoamerican-calendar.ts` (pure arithmetic), `chart-data-mesoamerican.ts` (pack parser); `chart.ts` (`civilDateOf`, the `CHART_NEEDS` row), `domain/settings.ts` (the `mesoamerican` group, `CHART_SETTING_GROUPS`, `enabledChartIds`), registry, `packs/check-other.ts`, `packs/context.ts`, `methods/pack-choice.ts` |
| Pack | `packages/packs/methods/mesoamerican-default/` (5 YAML files and `ATTRIBUTION.md`); pack folders 24 to 25 |
| Server | the switch through every reader (`context/charts.ts`, `chart-options.ts`, `chart-packs.ts`, `charts-route.ts`, `charts-copy.ts`, `charts-export.ts`, `llm/bundle.ts`, `mirror/export.ts`, `packs/chart-choices.ts`, `settings/routes.ts`) |
| Web | `charts/MesoamericanChart.svelte` and the payload guard, tab label, no-picture handling, the Charts form row and options, the Composer variables, 38 catalog keys plus 9 Composer keys in en and zh-CN (zh-TW generated) |
| Tests | core 3 new files and the switch test; server gate matrix, switch-off, typed states and the web contract (4 files); web 3 new files; `packages/packs/mesoamerican-pack.test.ts`; `e2e/tests/mm-mesoamerican.spec.ts`; `scripts/docker-mesoamerican-smoke.mjs` |

### Proof
- `corepack pnpm check`: exit 0 (608 test files, 9,860 tests; guard, portability with no new baseline entry, schemas, zh-TW, Biome, every typecheck). Re-run once after a stray file in the repo root (a downloaded Hebcal response, not part of this slice, now removed) broke the Biome step.
- Fixtures: 2012-12-21 is 13.0.0.0.0, 4 Ajaw 3 K'ank'in under 584283 (the one published value); the rest are computed on two independent paths in the tests (section 4 lists them and says so). A mutation that read the UTC date instead of the birth-zone date fails 16 tests.
- Gate matrix: nine profile cases against the bundle, the prompt variables, the entity-page copy, the file export and MCP; switch-off: no state, no snapshot read (a spy proves `compute` is not called), no bundle text, no variable, no MCP output, no export, no `derived_charts`.
- e2e: `tests/mm-mesoamerican.spec.ts`, 9 of 9 on two full runs (Chromium only): tab absent while off; on; typed states (no birth, 1500); copy and the export record; the K'iche' option; the chart gate; four tabs by keyboard, axe clean in light and dark, 390 px with no sideways scroll; off again.
- Docker (OrbStack): image built in 42 s from the tree with `/app/server/methods/mesoamerican-default` inside; `docker-mesoamerican-smoke.mjs`, `docker-guide-smoke.mjs`, `docker-chart-style-smoke.mjs` and `docker-chart-png-smoke.mjs` all exit 0; no container left. The image `seshatlas:mm3a` stays in OrbStack.

### Open and not verified
- **Redaction over-reach (owner):** under `pseudonymize` with `keep_birth_data` the phone pattern turns a Long Count such as `12.19.7.8.10` into `[phone]` (bundle and `{{mesoamerican.long_count}}`). It over-redacts and leaks nothing; the shared redactor was not changed.
- **R-3a2:** the 12th payload key `labels` is not in SPEC 12.9 as applied; the amendment is drafted in `mm-spec-proposal.md` and not authorised.
- **No glossary, no (i), no Background** for this tab yet (not in the slice's stop list). The owner signs off the zh names in `WORDING-REVIEW.md` ("MM.3a"); they were not settled by the build.
- **Backup** is a raw database tarball: a dormant snapshot row of a system that is off stays in it until the entity's snapshots are next written; every readable surface filters it out.
- Not run: WebKit and Firefox e2e, 390 px and forced colours by eye, a real phone, a screen reader.
- The evidence caveats of section 8 stand (Wikipedia as a pointer; Thompson, Tedlock and Lounsbury read second hand; Caso's volume and year; the licences of Kettunen and Helmke and the Smithsonian pages).

## 10. Glyphs (2026-11-25, a follow-up the owner asked for)

Decisions: `docs/adr/0122-mm3a-tzolkin-glyphs-and-glyph-sets.md`; format and safety: `docs/GLYPH-SETS.md`. The owner chose the Wikimedia Commons "DaySign" set (public domain) as the default, asked that people can plug in their own sets, and asked for a local plugin for mayankin.com (all rights reserved: never bundled, never fetched by the build, in `.gitignore` and the dockerignore files).
- **Built:** the built-in set `apps/web/static/glyphs/mesoamerican-daysign/` (20 SVGs from Ekwoman's original uploads, each verified public domain on Commons; ATTRIBUTION.md with sha1 per file); core `packages/core/src/glyphs/` (manifest, validator, unsafe-SVG checks: 77 tests) and the two routes `GET /api/glyph-sets` and `GET /api/glyph-sets/:set/:key`; server `apps/server/src/glyphs/` (48 tests, mutation spot checks); web `DayGlyph.svelte`, the select in the Charts form, the credit line; the plugin generator `scripts/glyph-set-mayankin.mjs` (dry run by default; never run); the setting `charts.mesoamerican.glyph_set`.
- **Proof:** `corepack pnpm check` green apart from load flakes in unrelated files that pass alone (one earlier real failure, the auth sample parameter for the new route, is fixed); e2e `mm-glyphs.spec.ts` 9 of 9 on two runs and `mm-mesoamerican.spec.ts` 9 of 9 unchanged; Docker: the full image built in 58 s, the extended `docker-mesoamerican-smoke.mjs` (built-in files served, a valid local set listed and served with the sandbox CSP, a hostile set 404, a bad setting refused with `GLYPH_SET_UNKNOWN`, chart payload identical with and without a glyph set) and the hebrew, western-blocks, guide, chart-style and chart-PNG smokes exit 0; a probe folder `glyph-sets/` in the repo root stayed out of the image.
- **Open:** round R-3a3 (the glyph option and one SPEC bullet) is drafted and not authorised; the service worker precaches the 20 built-in files even while the system is off; the contrast of inverted glyphs in dark mode and forced colours were not seen in a browser; whether Ekwoman's drawings trace an older source was not checked; the mayankin URLs are derived from a pattern (only the first of each set was retrieved), and the site answered a command-line client with HTTP 406.

