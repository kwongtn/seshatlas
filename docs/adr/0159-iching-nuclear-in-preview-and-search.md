# ADR-0159: The nuclear hexagram (互卦) in the cast preview and in search

Status: accepted, 2026-12-21. The owner asked for 互卦 to be shown in the live preview and found by search. Builds on
[ADR-0037](0037-method-adapters.md) (the adapter already derives it: lines 2-4 are the lower trigram, 3-5 the upper),
[ADR-0039](0039-m5-server.md) (the cast's search text) and [ADR-0040](0040-m5-web-entry.md) (the entry form). No SPEC edit,
no pack change, no schema change, no migration.

## Decisions
1. **The preview shows the nuclear hexagram whenever all six lines are set**, after the primary and the relating hexagram, in the
   same summary (figure, number, name, trigrams). Unlike the relating hexagram it does not depend on a changing line: the
   primary's own lines make it. It is derived by `describeCast`; nothing is stored.
2. **Search indexes it like the relating hexagram:** `castSearchText` adds `nuclear hexagram <n> 第<n>卦 <names>` to the `card`
   field. "hexagram 64" and "Not yet across" now also find a reading whose 互卦 is 64, as they already find one whose 之卦 is. No
   label is added for 互卦, 本卦 or 之卦 themselves (a word every reading holds finds nothing).
3. **No help (i) on the new summary.** The wizard's I Ching screen is at five of the six hints ADR-0084 allows at 390 px; a sixth
   would use the last one for a word the reading page has already dropped. The glossary has *nuclear hexagram*.
4. **The preview is sticky only on a window tall enough to hold it** (`min-height: 54rem`). With three hexagrams it is about 50rem
   high; a sticky box taller than the window hides its lower part until the form ends.

## Consequences and limits
- A reading saved before this change has no 互卦 in its search text until it is saved again or the index is rebuilt
  (`rebuildSearch`, run after `seshatctl db import` and `db migrate`). There is no migration for it.
- The nuclear hexagram of the relating hexagram, 错卦 and 综卦 are not shown or indexed.
