# Rectification packs ("Reverse engineer"): a guide for pack authors

A rectification pack is a method pack (`method.yaml`) with `adapter: rectification` and `input_kind: questionnaire`. Its `data:` files hold the
questions the Reverse engineer screens ask, and the named school presets. Several packs can be installed; Settings > Packs > Method packs lets the
person pick the active one (ADR-0045), and every case records which pack (`id@version` and a hash of its files) it was made with. A pack changes
the questions and wording, never the engine. Design: `docs/ideas/mre-reverse-engineer.md` section 7, ADR-0105 (the loader), ADR-0101 (the milestone).

**A pack is data, not code.** Every file is checked by a strict grammar (`packages/core/src/rectify/types.ts`, loader in `rectify/pack/`). There is no
expression, regex, path, URL that is fetched, or script; an unknown key is refused. There is no JSON Schema for the three data files (like the
chart-data packs, ADR-0052); the check is in code and reports one line per problem (at most 40), naming the file and the place.

There is **one** built-in pack, `rectification-default` (`packages/packs/methods/rectification-default/`; since 2026-11-12 the former second pack
`rectification-soft` is folded into it, ADR-0114). It carries the seventeen hard questions (what the twelve hard predicate kinds can do), the ten
dated life-event questions (marriage, divorce, child birth, bereavement, relocation, education, career start, career change, illness or accident,
windfall or loss: soft, so they only re-rank candidate windows and never remove one), the four school presets, and `techniques.yaml` (five soft
techniques, 51 rules). The technique sources are named from memory and not checked; that is said in the pack's source text, its `ATTRIBUTION.md` and
on the screens ("techniques not validated"). No technique is on by default. **Do not edit it.** Copy the folder, give the copy its own `id`, and change
the copy.

**A copy may leave techniques out.** `techniques.yaml` is optional. A pack without it (or with an empty list) loads with zero errors and no
technique: its event questions are still asked and kept in the case, the soft stage has nothing to rank with, and the screens say the pack in use has
no techniques. A soft question that names a technique the pack lacks is a warning, not a refusal (see "What the loader refuses"). A pack may also drop
the event questions and keep only hard ones.

## Files

| File | Holds | Needed |
|---|---|---|
| `method.yaml` | `adapter: rectification`, `input_kind: questionnaire`, `data:` listing the files | yes |
| `questions.yaml` | `questions:` a list, at most 400 | no (a pack may ship any subset) |
| `techniques.yaml` | `techniques:` a list, at most 40, with at most 200 rules in all: the soft rules (events against chart techniques) | no; the default pack has five techniques, a copy may have none |
| `schools.yaml` | `default:`, `margins:` and `schools:` (a map by id) | no |

Files are found by name in any folder. Strings: at most 1,000 characters each; control, direction and line-separator characters are refused (a newline and a tab are fine).
Ids are lower-case letters, digits and `_`, starting with a letter (a question id up to 64 characters, an option or school id up to 40 or 32).

## questions.yaml

```yaml
questions:
  - id: dark_or_light            # unique; becomes the answer key (a repeatable question adds #1, #2, ...)
    category: circumstances      # documents date time_of_day place chart_facts circumstances family events personality
    strength: hard               # hard prunes the feasible time; soft only re-ranks (needs a technique_rule predicate)
    predicate: { kind: sun_state, dark_below_deg: -6, light_above_deg: -0.833 }
    options: [dark, light, dawn_or_dusk]     # only sun_state lists options (a subset of those three)
    applies_when: { place: known }           # closed object: place, range, gender (each `known`), answered: [ids], unanswered: [ids]
    reliability: 0.7             # 0..1: how far memory can be trusted; discounts the question's gain in the ranking
    effort: 1                    # 1 (one tap) .. 5 (find a certificate); divides the gain in the ranking
    text: { en: "...", zh-CN: "...", zh-TW: "..." }
    why:  { en: "...", zh-CN: "...", zh-TW: "..." }
    help: { en: "...", zh-CN: "...", zh-TW: "..." }     # optional
    source: "Where the wording or the rule comes from"   # optional, 300 characters
```

### The hard predicate kinds

The kind decides what the answer can be, what the runner must provide, and how a "think so" answer is widened (the `margins:` table of `schools.yaml`).

| `predicate.kind` | Parameters | Answer value | Margin unit | Needs |
|---|---|---|---|---|
| `pillar_equals` | `pillar`: `year` `month` `day` `hour` | a 干支 | days | pillars, civil time |
| `hour_branch_in` | none | one or more 时辰 | minutes | pillars, civil time |
| `sun_state` | `dark_below_deg`, `light_above_deg` (the sun's altitude) | a choice among `options` | minutes | sun, civil time |
| `weekday` | none | a weekday | days | civil time |
| `lunar_date` | none | 农历 month, day, optional year, leap flag | days | pillars, civil time |
| `zodiac_animal` | none | a branch (生肖) | days | pillars, civil time |
| `yun_age` | `sect`: 1 or 2 (the method of the 起运 source) | years, months, days | 起运 days | pillars, civil time |
| `moon_sign` | none | a sign (tropical) | degrees | astronomy ephemeris |
| `asc_sign` | none | a sign | degrees | angles, civil time |
| `mc_sign` | none | a sign | degrees | angles, civil time |
| `clock_between` | none | a clock time, or both ends of a span | minutes | civil time |
| `date_between` | none | a date range, a year range, or an age on a day | days | none |

A question whose kind the active runner cannot provide is listed as unavailable with the reason; it is never dropped silently. Several questions may use the
same kind (the default pack has four pillar questions and two clock questions); variations of one kind are how a pack words the same fact for different sources.

## schools.yaml

```yaml
default: common                   # optional: the preset selected for a new case
margins: { clock_between: 15 }    # by kind: how far a "think so" answer widens, in the unit above; a kind left out uses the engine default
schools:
  common:
    name: { en: "Common", zh-CN: "...", zh-TW: "..." }
    source: "..."                 # optional
    conventions: { late_zi_next_day: true, true_solar_time: false, year_divide: lichun }
    margins: { clock_between: 30 }   # optional: overrides the table above for this school
```

The three conventions are all the engine reads for pillars: whether the late 子 hour (23:00 to 24:00) counts to the next day, whether clocks are read as true solar
time, and where the year changes (`lichun` or `lunar_new_year`). The chart schools of SPEC 12.8 are not these presets.

## Wording and the P2 rule

The app computes and never writes interpretation (SPEC principle P2). Wording is pack data, so the rule is on the author:

- `text` asks for a fact. `why` states the **arithmetic** of the question ("a weekday repeats every 7 days, so it keeps one day in seven") and nothing about
  what a date, a pillar or a sign means. `help` says how to enter the answer.
- Write impersonally ("Birth time written on a document"): the case may be about the owner or about someone else. The P2 word lists (`packages/core/src/guides/p2-words.ts`:
  second person, predictive modals, value words, in English and Chinese) are run over the built-in pack by its test; run `p2Findings` over a pack of your own.
- A soft rule that maps an event to a house, a palace or a 十神 is a rule the person selected, not a meaning. It carries a `source`, and the screens show only "rule of pack X
  (source Y): held / not held", with "techniques not validated". A table with no citable source is not shipped.
- English (`en`) is the fallback. Wording missing in `zh-CN` or `zh-TW` is a counted warning, not a refusal. zh-CN is written by hand; the built-in zh-TW was converted
  from zh-CN once with OpenCC `s2twp` and says so in each question's `source` (machine converted, not reviewed).
- Personality questions are accepted by the loader (category `personality`) so that a separate optional pack can carry them; the built-in packs ship none.

## What the loader refuses

An unknown key; an unknown predicate kind; a value kind the predicate does not take; an option outside the kind's options, or `options` on a kind that takes none; a duplicate question
id; an `applies_when` reference to an unknown question; a `strength` that does not match the predicate (`soft` needs `technique_rule`); a technique `kind` whose prefix is not its `tradition`;
a `requires` outside the capability list; more than 400 questions, 40 techniques or 200 rules; a string over 1,000 characters or with a control or direction character. A soft question that names a
technique or rule the pack lacks is only a warning. The full list is in `rectify/pack/pack.test.ts` and `fixtures/packs/invalid/rectify-*`.

## Checking a pack

`seshatctl pack validate <folder>` runs the same loader as the installer. In code: `rectifyDataIssues(files)` for problems and warnings, `buildQuestionPack(ref, files)` for the pack the engine reads.
The built-in pack is tested in `packages/packs/rectification.test.ts`.
