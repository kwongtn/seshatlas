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
   2. **Two trigrams and a moving line:** exactly three words, whatever they are (owner, 2026-12-21: "if 3 numbers are given,
      take it as upper, lower, moving line"). The trigrams are numbers 1 to 8, names or symbols; the moving line is 1 to 6 and is
      required here.
   3. **A hexagram and its changing lines:** a number first, alone or with one more word that holds the changing lines together:
      `11`, `11 25`, `12 3456`. The hexagram is 1 to 64, the lines are 1 to 6, each once, and may be left out.
   Anything else is `shape` ("not one of the three ways"), for example `11 2 5 3`.
2. **Structure, not success, decides.** A reading that fails does not give way to the next shape: `9 5 2` is a trigram pair with
   an upper trigram that does not exist, not hexagram 9 with changing lines 5 and 2. A misread that happens to be valid would be
   silent; a refusal names the shape and the field. So `11 2 5` is a trigram pair with an upper trigram that does not exist;
   a hexagram with changing lines is two words, `11 25` or `9 52`.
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

## Amendment 2026-12-21: the field open by default, the button on its right, the explanation in a toggletip
Owner's word, 2026-12-21. Web only: `castFromTyped`, the typing rules, the settings and every message are as above.
1. **The field is visible by default.** The "Type the cast instead" disclosure is gone; the box sits between the technique and
   the lines, where the closed disclosure was. Hiding the one fast way in behind a click made it easy to miss.
2. **"Set the lines" is to the right of the box**, on the same row (`Field` with the box and the button in its control slot, so
   the label stays above and the hint and the problem stay full width below). The box takes the width the button leaves
   (`flex: 1 1 0; min-width: 0`) and the button keeps its size, so nothing scrolls sideways down to 320 px, in English and
   Traditional Chinese (e2e). Only Enter or the button still calls `onapply`; the problem still waits for a try (Enter, the
   button or leaving the box with text) and a failed Enter still refocuses the box and says the problem aloud.
3. **The explanation is in a toggletip beside the label** (the intro, the three shapes with their examples, the trigram numbers):
   a small (i) button that opens a box on click, tap, Enter or Space; Esc, the close button or a click outside closes it.
   "Reading as: ..." and the problem stay on the page, because they answer what was just typed.
   - `Hint` could not carry it as it was: it draws nothing with Beginner mode off, resolves a glossary term from lazily loaded
     catalogs and carries `data-hint`, which the tests count against the density budget of [ADR-0084](0084-tradition-hints.md) and
     expect to be absent with the mode off. These are the screen's own instructions (WCAG 3.3.2), not a glossary term, so they
     must be there for everyone. `Hint` therefore has a second mode: given `children` and a `name`, it is the same toggletip
     (the Popover API, the computed placement, the bottom sheet below 40rem, the 24 px target, the status announcement) around
     those words, drawn in every mode, with `data-toggletip` and no `data-hint`, and its close button named from the eager
     `common` catalog. Nothing else of `Hint` changed.
   - **Budget:** the I Ching wizard has five (i) at 390 px with the mode on (two app hints, three tradition terms); this is a sixth
     (i)-shaped button, so the screen is at the limit of six. The density test does not count it (it counts `data-hint`), and it is not a Beginner hint.
     Do not add another tradition term to that screen without removing one.
   - The (i) sits in `Field`'s label row beside the label, never inside the `<label>`, so the box is still named "Your cast".
     Tab order is now: technique, (i), box, "Set the lines", line 1.
4. Strings: `iching.typed.label` (the disclosure) is gone; `iching.typed.help` ("How to type your cast") names the (i) and its box;
   the intro no longer says "in the box below". en, zh-CN and zh-TW.
