# Attribution: Elder Futhark deck pack

Pack `elder-futhark`, version 1.0.0, licence `CC0-1.0`. Hand-maintained data (not generated). No images are shipped.

## What is in it

- **24 runes** in the usual order, grouped in three aettir (`freyr`, `hagal`, `tyr`), with Unicode glyph, name and
  transliterated sound in `correspondences`. Checked on 2026-11-05 against the Elder Futhark article on English Wikipedia
  (https://en.wikipedia.org/wiki/Elder_Futhark): the glyph order is identical, and the sound column follows its
  transliteration row. The rune names are the reconstructed Proto-Germanic names in common use.
- **Nine runes cannot be reversed** (`reversible: false`): Gebo, Hagalaz, Nauthiz, Isa, Jera, Eihwaz, Sowilo, Ingwaz and
  Dagaz. This is the list in SPEC 7.5. It is also the set of nine "immutable" runes that look the same turned 180 degrees,
  as given in the tradition that follows Thorsson (checked on 2026-11-05 against
  https://blottytinesrunemagic.blogspot.com/2010/01/runes-and-reversals.html, which lists exactly these nine). Othala looks
  different upside down, so it stays reversible.
- **The blank rune** (`blank`, "Blank (Wyrd)") is optional and **not part of the historic alphabet**: it is a modern
  addition found in many commercial rune sets. It is tagged `optional`, has no number, no glyph and no meaning, and sits in
  `structure.extras`.
- **English keyword meanings** (`meanings/en.yaml`) are brief original wording of the modern divinatory senses, written for
  this pack. Rune divination itself is a modern practice and authors differ, merkstave most of all; treat these as one
  reasonable starting point. The nine symmetric runes have an upright text only.

## Known gaps

- English only (`locales: [en]`, as in SPEC 7.5). No Simplified Chinese names or meanings.
- Younger Futhark and Anglo-Saxon runes are not included.
