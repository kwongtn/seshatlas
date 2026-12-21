# ADR-0158: Typing an I Ching cast instead of choosing each line

Status: accepted, 2026-12-21. The owner asked for the cast to be enterable "directly using text box and numbers (1 representing
乾一, 2: 兑二 etc.)" and confirmed 乾一, not 坤一. Builds on [ADR-0040](0040-m5-web-entry.md) (the entry form) and SPEC §7.7. No SPEC
edit, no pack change, no schema change, no migration. Decision 2 and the forms of decision 5 are replaced by [ADR-0160](0160-one-typed-field.md) (one field).

## Context
The entry form took six radio groups of 6, 7, 8 and 9 (the keys 6 to 9 move up a line). A person who already holds the result as
`789867`, as two trigram numbers and a moving line (梅花易数: 上卦, 下卦, 动爻) or as a hexagram number with its changing lines had to
translate it line by line.

## Decisions
1. **A cast is still six values.** Typed input is only a quicker way to set `cast.lines`; the stored cast, `cast_schema`, the
   adapter and every derived fact (本卦, 互卦, 之卦) are unchanged. A moving yang line becomes 9, a moving yin line 6, the rest 7 and 8.
2. **Three shapes, each its own small form, never guessed from the content** (a 3-digit and a 6-digit entry could be confused):
   six values (`789867`, `7 8 9 8 6 7`, `七八九八六七`); upper trigram, lower trigram and an optional moving line; a King Wen number
   1 to 64 with optional changing lines. Full-width digits and commas and the numerals 一 to 九 are read as plain ones.
3. **Trigram numbers are the Early Heaven (先天) numbers: 乾一 兑二 离三 震四 巽五 坎六 艮七 坤八.** They are the position in
   `TRIGRAM_BITS` (`methods/iching-data.ts`, the same table the pack loader checks against), not a field of the pack and not the
   order of the rows of a pack, so no pack, overlay or personal name can change what a typed 3 means. A trigram may also be typed
   as its name (乾, 兑 or 兌, 离 or 離, ...), its pinyin key (`qian`) or its symbol (☰). Later-Heaven (后天) numbers are not offered.
4. **Nothing is picked, reduced or filled in (P1).** A number outside 1 to 8 is refused, never taken modulo 8 or 6 (the person does
   that arithmetic); an unreadable field changes nothing and takes the focus with its error; the technique is not chosen by typing
   (for a 梅花 cast the person picks "Other", the technique enum is unchanged).
5. **Where it lives.** `castFromValues`, `castFromTrigrams` and `castFromHexagram` in core (`methods/iching-input.ts`, pure, tested
   against the hexagram table), `IChingTyped.svelte` in the entry form between the technique and the lines (a closed disclosure, so
   the tab order gains one stop). Strings in `en` and `zh-CN` (`zh-TW` converted).

## Consequences and limits
- The numbers a person typed are not stored (only the six values they make); a note can say how the cast was found.
- A moving line left empty means no changing line; a 梅花 cast always has one, so leaving it empty is the person's choice.
- Not built (assessed in chat on 2026-12-21): 之卦's own 互卦, 错卦 and 综卦, 互卦 in the live preview and the search text, a
  filter by hexagram, and any pattern table. This entry is the web form only.
