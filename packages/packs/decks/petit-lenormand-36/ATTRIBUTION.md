# Attribution: Petit Lenormand (36) deck pack

Pack `petit-lenormand-36`, version 1.0.0, licence `CC0-1.0`. Hand-maintained data (not generated). No images are shipped:
import your own deck.

## What is in it

- **Card names and numbers** (1 to 36, Rider to Cross) are the traditional fixed order. English names and the Simplified
  Chinese names follow SPEC 7.3.
- **Playing-card insets** (`correspondences.inset`, for example `hearts-9`) follow the standard Game of Hope table. Checked
  on 2026-11-05, all 36, against the table in the German Wikipedia article "Lenormandkarten"
  (https://de.wikipedia.org/wiki/Lenormandkarten, column "entspricht im Skatblatt"). That table and SPEC 7.3 agree on every
  card. The insets are 36 distinct cards: 6 to ace in the four suits. Both are facts of an old game (Johann Kaspar Hechtel,
  Nuremberg, 1799), not creative expression.
- **English keyword meanings** (`meanings/en.yaml`) are brief original wording of the traditional senses, written for this
  pack. They are short keyword lists, not prose, and carry no `by_orientation` (Lenormand is not read reversed).

## Known gaps

- `meanings/zh-CN.yaml` has no card entries: the English texts are not machine-translated (SPEC 7.10), so the locale chain
  shows English.
- The Simplified Chinese **names** are the SPEC 7.3 list. Only 骑士, 三叶草 and 船 were approved by the owner by name; the
  other 33 are flagged for the owner's review (see ADR-0038).
- The two extra cards of some decks (a second Man or Woman, `lenormand:28b`) are not included.
