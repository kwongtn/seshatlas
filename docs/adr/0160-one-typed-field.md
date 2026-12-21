# ADR-0160: One field for the typed I Ching cast, its shape told from what is typed

Status: accepted, 2026-12-21. The owner found three forms less intuitive than one box that works out what was typed, shows what
it decided and says what is wrong. Replaces decision 2 of [ADR-0158](0158-typed-iching-entry.md) ("never guessed from the
content") and the three forms of its decision 5; everything else there stands (still six values, the 先天 numbers, no
modulo, nothing set until Enter). No SPEC edit, no pack change, no schema change, no migration.

## Decisions
1. **One field, `castFromTyped` in core (`methods/iching-input.ts`).** Words are split at spaces and commas (full-width ones and
   the numerals 一 to 九 are read as plain ones). The shape is decided by the **structure**, in this order, and the first that
   fits is the answer, whether or not it then reads:
   1. **Six line values:** six digits in all, if they are all 6 to 9 in any grouping (`789867`, `7 8 9 8 6 7`, `78 98 67`), or
      six digits typed bare or one by one (so `123456` is refused as values, not read as something else).
   2. **Two trigrams and a moving line:** exactly three words, unless the first is a number of two digits or more (which cannot
      be a trigram). The trigrams are numbers 1 to 8, names or symbols; the moving line is 1 to 6 and is required here.
   3. **A hexagram and its changing lines:** a number first. `11`, `11 25`, `11 2 5`, `12 3456`; the hexagram is 1 to 64, the lines
      are 1 to 6, each once, and may be left out.
   Anything else is `shape` ("not one of the three ways").
2. **Structure, not success, decides.** A reading that fails does not give way to the next shape: `9 5 2` is a trigram pair with
   an upper trigram that does not exist, not hexagram 9 with changing lines 5 and 2. A misread that happens to be valid would be
   silent; a refusal names the shape and the field. `11 2 5` is a hexagram because 11 cannot be a trigram; hexagram 9 with two
   changing lines is typed `9 52` (two words; three single digits are always a trigram pair).
3. **The field shows the shape and what it read, live:** "Reading as: Two trigrams and a moving line: upper trigram 3 ☲ 离,
   lower trigram 5 ☴ 巽, moving line 2". A problem shows after Enter or after leaving the field with something in it (not while
   the person is still typing), with the shape it looked like; after that it follows each keystroke. A failed Enter says the
   problem aloud (a polite live region), because the field already has the focus. Only Enter or the button sets the lines.
4. **Two small losses against ADR-0158:** the trigram form needs its moving line (a 梅花 cast always has one), and a hexagram
   needs at least its number. A static pair of trigrams is typed as the hexagram's number.

## Consequences and limits
- The core readers `castFromValues`, `castFromTrigrams` and `castFromHexagram` remain in the module for `castFromTyped` and its
  tests; the package exports only `castFromTyped` and its types.
- Six digits typed with a slip (`78986` is five) are not guessed into another shape: they are a hexagram number that is too
  large, and the message says which shape they were taken for.
