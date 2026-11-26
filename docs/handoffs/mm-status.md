# MM status index (more chart methods on the entity page)

Written 2026-11-24. **Read first:** the contract `docs/handoffs/mm-contracts.md` (binding), the plan `docs/ideas/more-methods.md`, the rounds in `docs/handoffs/mm-spec-proposal.md`. `SPEC.md`, `README.md` and `schemas/` are not edited by the build (contract 2.2) and were not edited. The plan's 24 questions are open: the contract takes their defaults as assumptions (contract 2.1).

## Where it stands
| Slice | State | Status file | ADR | Round |
|---|---|---|---|---|
| MM.0 groundwork | **built**, `check` green, committed | `mm-0-status.md` | 0118 | none needed |
| MM.3a Mesoamerican | **built 2026-11-25** (R-0 and R-3a applied on the owner's authorisation), `check` green, e2e 9 of 9, Docker smokes pass | `mm-3a-status.md` (section 9) | 0119 | R-0, R-3a applied; R-3a2 (the `labels` key) applied 2026-11-26 |
| MM.3a glyphs (follow-up) | **built 2026-11-25** at the owner's request: built-in public-domain day-sign glyphs, pluggable glyph sets, a local mayankin plugin (not run); `check` green but for load flakes, e2e 9 of 9, Docker smokes pass | `mm-3a-status.md` (section 10) | 0122 | R-3a3 applied 2026-11-26 |
| MM.3b Hebrew date | **built 2026-11-25** (R-3b applied on the owner's authorisation), `check` green, e2e 9 of 9, Docker smokes pass | `mm-3b-status.md` (section 9) | 0120 | R-3b applied; R-3b2 (`labels`, the withheld shape) applied 2026-11-26 |
| MM.4b Western extra blocks | **built 2026-11-25**, and **the fixed stars built 2026-11-26** (R-4b E3a and E4a applied on the owner's authorisation, E3b and E4b on the owner's "Go ahead"; ADR-0124; `check` green but for the outline guard, regenerated; e2e 40 of 40 for the spec; Docker smokes pass), `check` green but for one load-flaky timing test, e2e 13 of 13, Docker smokes pass | `mm-4b-status.md` (section 9) | 0121 | R-4b applied (E3a, E4a) |
| MM.4a Western timing | **built 2026-11-25** (R-4a applied on the owner's authorisation; an on-demand view, off until switched on), `check` green (exit 0, 10,820 tests), e2e 16 of 16 and the whole Chromium suite 901 passed (four known failures: three `m85-perf` budgets, one load flake), Docker smokes pass | `mm-4a-status.md` (section 10) | 0123 | R-4a applied |
| Owner review stop (contract 4.1) | **reached 2026-11-25**: the section "For the owner review" below is the review. Nothing past MM.4a is started | this file | | |
| MM.6 Human Design | **built 2026-11-26** (R-6 applied on the owner's authorisation; ids and numbers only; an off-by-default tab): the 130 cells of five test vectors match 130 of 130 on Swiss, server area 2,237 and web area 1,009 tests green, e2e 9 tests (18 of 18 twice, the neighbour specs 33 passed), Docker smokes pass on `seshatlas:mm6`; the full `check` ran under heavy load (78 minutes, 42 timeouts in 8 files, all green when run alone) | `mm-6-status.md` (section 14) | 0125 | R-6 applied |
| MM.5a Vedic core | **built 2026-11-26** (R-5a applied on the owner's authorisation; both licence stops answered; an off-by-default tab with a place gate): server area 2,387 and web area 1,088 tests green, e2e 11 tests (22 of 22 repeated), the neighbour specs and the Docker smokes pass on `seshatlas:mm5a` | `mm-5a-status.md` (section 14) | 0126 | R-5a applied |
| MM.7 Feng Shui | **built 2026-11-26** (R-7 applied on the owner's authorisation, with `schemas:sync`; 7.1 the entity `property`, 7.2 Kua and Eight Mansions, 7.3 Flying Stars and the annual stars; an off-by-default tab; annual target in Settings): server area 2,561 tests, e2e 13 tests (39 of 39 repeated), the Docker smokes pass on `seshatlas:mm7` | `mm-7-status.md` (section 15) | 0127 | R-7 applied |
| MM.3c Numerology and gematria (with the entity field `spellings`) | **built 2026-11-26** (R-3c applied on the owner's authorisation, with `schemas:sync`; 3c.1 the entity `spellings`, 3c.2 numerology, 3c.3 gematria; off-by-default tabs; the personal cycles in a browser panel; the name-derived egress rule): server area 2,941 tests, e2e 14 tests (28 of 28 repeated), the Docker smokes pass on `seshatlas:mm3c` | `mm-3c-status.md` (section 15) | 0128 | R-3c applied |
| MM.5f Square layouts (North and South Indian pictures of `vedic`: two kinds `vedic-north` and `vedic-south`, one style family `vedic`) | **built 2026-11-26** on the owner's "Go ahead" (both stops answered: the two chart-style probes renamed, `ChartRef.view` widened; no SPEC edit): commits `0d4fcaa` (core), `bed2e15` (server, 41 gate tests), `4cadb65` (web). **e2e** `mm-vedic-pictures.spec.ts` 27 tests (54 of 54 repeated, Chromium, one worker) and the seven neighbour specs 66 passed, 4 skipped; the one flip by design is in `mm-vedic.spec.ts` (the Print view link and Save as a picture are on the tab now). **Docker** on `seshatlas:mm5f` (read-only, caps dropped): PNG smoke 8 of 8 tuples, style smoke and Vedic smoke OK with the new kinds, the ten regression smokes OK. zh strings for a native reader are in `docs/WORDING-REVIEW.md` ("MM.5f"). Not built: the East Indian layout, house numerals, a rashi glossary, a card picture | `mm-5f-status.md` (section 16) | 0131 | no SPEC edit needed |
| MM.5d Ashtakavarga and rule-held lines (two blocks inside `vedic`, not a new chart id) | **built 2026-11-26** with 5b (R-5d applied on the owner's authorisation; the pattern names never shown; reductions and pindas not built); e2e and Docker done with 5b | `mm-5d-status.md` | 0130 | R-5d applied |
| MM.5c KP (Krishnamurti Paddhati, `kp`, its own chart id and switch) | **built 2026-11-26** (R-5c applied on the owner's authorisation; the 249-part table derived and checked; ruling planets and Swiss mode 45 not built; an off-by-default tab with a place gate): server tests 120 new, e2e 12 tests (24 of 24 repeated), the Docker smokes pass on `seshatlas:mm5c` | `mm-5c-status.md` (section 14) | 0129 | R-5c applied |
| MM.5b Divisional charts (vargas D1 to D60: one block inside `vedic`, option `vargas`, not a new chart id) | **built 2026-11-26** with 5d (R-5b applied on the owner's authorisation): server 122 new tests, byte-identical with the block off; e2e 14 tests, Docker smoke 76 checks on `seshatlas:mm5bd` | `mm-5b-status.md` | 0130 | R-5b applied |

## For the owner review (contract 4.1)
**Paused 2026-11-26 at the quota reset, after MM.6 was built** (the owner authorised R-6, R-5a, R-7 and R-3c that day; the next build is MM.5a). The first stop of contract 4.1 was reached on 2026-11-25. MM.5 (Vedic and KP) is the largest single investment (plan section 1).

### What shipped (all committed on `main`, nothing pushed)
| Slice | What a person gets | Switch | Where to look |
|---|---|---|---|
| MM.0 | Nothing visible: one registration list per layer, exhaustive dispatch and guards, so a new system cannot be half-added | none | ADR-0118 |
| MM.3a Mesoamerican | A tab with the Maya Tzolk'in, Haab', Calendar Round, Long Count and the Aztec count, names only, three correlation constants; the Tzolk'in day-sign pictures (a built-in public-domain set, your own sets pluggable, a local mayankin generator that has never been run and that fetches nothing unless you ask) | `charts.mesoamerican.enabled`, off | ADR-0119, ADR-0122, `docs/GLYPH-SETS.md` |
| MM.3b Hebrew | A tab with the Hebrew date (own arithmetic, `Intl` as the test oracle), the Omer day and an angel of the 72 by the pack's declared reading (off by default); `sunset` is place-gated | `charts.hebrew.enabled`, off | ADR-0120 |
| MM.4b Western blocks | Three optional blocks inside the Western tab: Arabic lots (Fortune, Spirit), aspect patterns, declination parallels. **Fixed stars** (a fourth block: the royal four or the Behenian fifteen, conjunctions with a body, positions and orbs only; the star file is bundled). With the blocks off the chart is byte-identical | `charts.western.lots` / `patterns` / `parallels`, absent = off | ADR-0121 |
| MM.4a Western timing | A Timing panel at the end of the Western tab: solar, lunar and planetary returns, secondary progression, solar arc, profection, for a year or date you type (no default). Computed when you press Compute; never stored, bundled, copied, exported or sent to MCP | `charts.western_timing.enabled`, off | ADR-0123 |

### What each switch does and how to see it
Settings, Charts: a group per system (Mesoamerican, Hebrew, Western timing) with its switch; Western's three blocks are three switches in the Western group. While a switch is off the system is not computed, shown or sent anywhere (stored snapshots of an off system are filtered at read). The tab strip shows only enabled systems. `docs/TRYING-IT-OUT.md` was not updated for MM (it is your manual-test narrative); the e2e specs `mm-*.spec.ts` are the executable version.

### What the evidence steps found that you should know
- **Nothing in MM names a meaning.** Every provider returns names, numbers and facts; the P2 lint runs over every render in three languages.
- Several fixtures are **computed on more than one path, not published values** (all of MM.4a's but the USNO solar returns; MM.4b's patterns; the angel dating). The tests say so by name.
- Sources are mostly public-domain texts (Ptolemy in Ashmand's translation, Leo, Lilly) and facts; Wikipedia only as a pointer; the Swiss Ephemeris stays under the AGPL option you allowed. The mayankin artwork is all rights reserved: nothing of it is in the repository or the image.
- The Hebrew and Mesoamerican code is own arithmetic checked against `Intl` (3,074,324 days) and published correlation fixtures.

### Decisions and amendments waiting for you
| Item | State |
|---|---|
| R-3a2, R-3b2, R-3a3 (SPEC amendments: the `labels` key of 12.9 and 12.10, the glyph option) | **applied 2026-11-26** on your "Apply all three as drafted" (`spec-edit-log.md`) |
| R-4a2 (12.11 `labels.rulership_set` and `labels.year_length`) and R-4b2 (one sentence in 12.8: the server ships `sefstars.txt`) | **applied 2026-11-26** on your "good to go" (`spec-edit-log.md`) |
| The redactor turns a Long Count `12.19.7.8.10` into `[phone]` under `pseudonymize` + `keep_birth_data` | you said leave it; recorded in ADR-0119 |
| zh wording | `docs/WORDING-REVIEW.md` lists the Maya, Hebrew, Western block and timing names for a native reader (the two ambiguous drafts were renamed 2026-11-26: 西方小限 and 重合点) |
| The western pack's `license.note` | extended 2026-11-26 with the lot, pattern and star sources (for your reading) |
| Plan questions | the 24 plan questions are still open as written; the contract took their defaults |

### Before you merge anything
**Final gates, 2026-11-26 evening, quiet tree at `c32aca7` (all of MM built through 5f):** `corepack pnpm check` green (790 test files, 14,024 tests passed, 4 skipped, exit 0, 9 minutes). Full Chromium e2e (2 workers, 50 minutes): 1,008 passed, 23 skipped, 4 failed: the three `m85-perf` 4x-CPU frame budgets (they fail at the commit before any MM work too) and `orientation.spec.ts` "a newer build refreshing its built-in round deck", a race in the test itself (it stopped the server under the offline warm-up fetch; 8 of 12 failures at `abf3b82`, 10 of 12 at HEAD), fixed in `2d51e7b` (12 of 12 pass); the full suite was not run again after that one-line test fix. Not run anywhere: Firefox, WebKit, a real phone, a screen reader.

## What the owner has to do next
1. **Done 2026-11-25:** the rounds R-0, R-3a, R-3b, R-4a and R-4b (E3a, E4a) were authorised by name and applied (`spec-edit-log.md`), and MM.0, MM.3a (with glyphs), MM.3b, MM.4b and MM.4a are built.
2. **Decide when you have time:** the zh wording (`docs/WORDING-REVIEW.md`), and whether the redactor should stop turning other providers' instants into `[phone]` under `pseudonymize` + `keep_birth_data` (found by MM.6; the Long Count of ADR-0119 is the same class).

## Apply order
The rounds chain: **R-0, R-3a, R-3b, R-4a, R-4b** (R-3b and R-4a anchor on lines the earlier round inserts; SPEC sections 12.9, 12.10, 12.11). Each was validated on a copy in that order: every `old` string and anchor unique, `validate_spec_blocks.py` 0 problems, P2 word scan 0 hits.

**To re-validate after the owner's answers change a round** (the edits are parsed from `mm-spec-proposal.md`, so what is checked is what the owner reads; R-0 and R-3a are applied and skipped by default, `MM_ROUNDS_APPLIED` changes that):
`MM_ROUNDS_WORK=/tmp/mm-rounds MM_ROUNDS_PYTHON=<a python with pyyaml and jsonschema> python3 -I docs/handoffs/mm-apply-rounds.py R-4b` (the argument is the last round to apply; `SKIP=R-4b:E3b,R-4b:E4b` leaves edits out). It only reads the real SPEC.md and README.md.

## Choices made by the drafting, for the owner to check
- R-3b: sunset and angel dating limited to the years 1000 to 3000 (the Western span) while the date itself runs 1582-10-15 to 9999-12-31 (R-3b drafting choice 2).
- R-4a: `requires: ['birth']`; a profection shows the natal chart with the profected house; the shape of the `technique` block (R-4a drafting choices 2 to 4).
- R-4b: declination is computed in core from the tropical ecliptic coordinates of date and the mean obliquity, so `BodyResult` does not change; the option names `lot_set`, `sect_rule` and `star_set` are proposals.

## Corrections to the contract and the plan
The consolidators checked what the collectors claimed against the actual files and proposed exact old and new text for the ones that are real; they are in section "Contract corrections" of each status file. **None is applied** (the contract is an agent-owned file; the plan is the owner's reading). Claims by collectors that the files do not contain (a Ptolemy chapter citation, a Brady title, a translator name, a royal-star list, a Lilly attribution) were dropped as phantom.

## Not verified anywhere yet
MM.0, MM.3a, MM.3b, MM.4b and MM.4a are built. Much of the evidence for 3a rests on Wikipedia as a pointer (facts only, no text copied) and on second-hand reads of Thompson, Tedlock and Lounsbury. The angel dating, the aspect pattern thresholds, the lots other than Fortune and Spirit, and every Western timing fixture except the USNO equinox and solstice times are not confirmed by a published value; the profection rule's Ascendant start and birthday change rest on a practitioner's teaching, not a read primary text. Details and the lists of what could not be read are in each status file's "What was not verified". The helper scripts of the evidence steps were scratchpad files; the fixture values are written into the status files.
