# Rules proposal for SPEC.md: rule packs and I Ching regrouping

Drafted 2026-12-22 for the owner. Source: `docs/ideas/rules-packs.md`, with the decisions made after it (the `regroup` key, a list for `prediction.status`,
matches worked out in the browser). Exactly four edits. The `rule:` key of the reading filter and statistics over matches are **not** part of this round.
No schema is edited by hand: `schemas/` and the generated files come from Appendix A.

Each `Old` block occurs exactly once in SPEC.md; `New` replaces it. An edit with several parts has several pairs. Fences use four backticks.

## Edit 1: section 6.6, the adapter `rules`

Place: section 6.6 "Method pack": the adapter list sentence, two lines that list the input kinds, and a new paragraph after "Rectification packs.".

Old:

````text
and a `chart-diagram` pack draws a picture of its own from a template (§12.18).
````

New:

````text
and a `chart-diagram` pack draws a picture of its own from a template (§12.18). The adapter `rules` is built: it carries a person's own rules that flag readings, calculates nothing and has `input_kind: none` (rule packs, below).
````

Old:

````text
# cards | cast | chart | freeform | questionnaire
````

New:

````text
# cards | cast | chart | freeform | questionnaire | none
````

Old:

````text
  inputKind: 'cards' | 'cast' | 'chart' | 'freeform' | 'questionnaire';
````

New:

````text
  inputKind: 'cards' | 'cast' | 'chart' | 'freeform' | 'questionnaire' | 'none';
````

Old:

````text
a rule table is shown only as "rule of pack X held or not".
````

New:

````text
a rule table is shown only as "rule of pack X held or not".

**Rule packs.** A method pack with `adapter: rules` and `input_kind: none` carries, in one data file listed in `data`, rules that the person or another author wrote to flag readings: each rule has an id, a label and a condition on the reading, its I Ching cast and its predictions. The pack calculates nothing at import. Its rules are evaluated at read time against the reading that the person has open. Unlike the other method packs there is no active pack and no choice: every installed and enabled `rules` pack runs, because rules add up and do not replace each other. The data file is checked in code like that of the other data-only adapters (unknown keys and values refused), with at most 200 rules in a pack, a condition at most 4 levels deep and lists of at most 64 entries; the key tables are in the authors' guide, `docs/RULES-PACKS.md`. A match is a derived fact (P3) and is never stored. A rule label is a name that the author wrote and never a meaning (P2). The built-in set ships no rules. Import is admin-only and instance-wide, as for every pack, so the labels of an imported pack are visible to every account.
````

## Edit 2: Appendix A.9, `input_kind`

Place: Appendix A.9 `method.v1.json`: the `input_kind` enum and the end of the paragraph below the schema.

Old:

````text
    "input_kind": { "enum": ["cards", "cast", "chart", "freeform", "questionnaire"] },
````

New:

````text
    "input_kind": { "enum": ["cards", "cast", "chart", "freeform", "questionnaire", "none"] },
````

Old:

````text
are checked in the same way; `adapter` stays an open pattern, so only the new `input_kind` value is a schema change.
````

New:

````text
are checked in the same way, and so is the data file of a rules pack (`adapter: rules`, `input_kind: none`, §6.6); `adapter` stays an open pattern, so only the new `input_kind` values are schema changes.
````

## Edit 3: section 10.5, rule matches do not leave

Place: section 10.5 "Redaction and audit", a new paragraph before "Every export (clipboard, file, MCP tool response ...".

Old:

````text
Every export (clipboard, file, MCP tool response that includes reading or entity content) writes an ExportRecord.
````

New:

````text
**Rule matches stay in the browser.** A match of a rules pack (§6.6) is worked out in the browser from a reading that the person has open. Nothing about a match is stored, exported, copied, bundled, mirrored or returned over MCP. The data of the rules pack itself is served like the data of any pack.

Every export (clipboard, file, MCP tool response that includes reading or entity content) writes an ExportRecord.
````

## Edit 4: section 7.7, regrouping (半相重组)

Place: section 7.7 "I Ching", after the "Derived facts" paragraph.

Old:

````text
English line texts are left to the user (overlay) or Legge.
````

New:

````text
English line texts are left to the user (overlay) or Legge.

**Regrouping (半相重组).** For a cast with at least one changing line, the reading page shows six further hexagrams made from one half of the lines, the 用卦: the lower half (lines 1 to 3) or the upper half (lines 4 to 6), whichever holds the changing lines. Three trigrams are taken from that same half: T1 of the primary hexagram, T2 of the nuclear hexagram of the primary and T3 of the relating hexagram. They are paired in the order 12, 21, 13, 31, 23, 32, where the first trigram of a pair is the upper one and the second the lower, as a hexagram's name reads. For the cast `[7,7,8,7,7,6]`, bottom line first (primary 58, nuclear 37, relating 10), the six are 28, 61, 43, 10, 9 and 44. When there are changing lines in both halves the app picks neither (P1): the block is unavailable until the person names the half on the reading page, and that choice is not stored. With no changing line there is no block. The hexagrams are given by King Wen number and name only (P2).

A rule (§6.6) reads the six through the key `iching.regroup`, a number or a list of numbers: it matches when any of the six is that number or is in the list. It needs a changing line and, when both halves change, the half that the person named on the page.
````
