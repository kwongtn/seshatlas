# ADR-0161: I Ching conventions in Settings

Status: accepted, 2026-12-21. The owner asked for the I Ching conventions that differ between traditions to be a person's choice:
how the three hexagrams are arranged and numbered, how a changing line is marked, what 6, 7, 8 and 9 mean, and which line is
entered first. Builds on [ADR-0040](0040-m5-web-entry.md) (the entry form), [ADR-0158](0158-typed-iching-entry.md) and
[ADR-0160](0160-one-typed-field.md) (typed entry) and [ADR-0159](0159-iching-nuclear-in-preview-and-search.md) (the nuclear
hexagram). No SPEC edit, no pack change, no migration.

## Decision
1. **One optional `iching` group in the per-person settings**, six keys, each with the traditional way as its default (an absent
   group or key means the default, so older documents and clients are unchanged, as for `professional`):

   | Key | Values (default first) | What it changes |
   |---|---|---|
   | `hexagram_order` | `king-wen`, `fu-xi`, `mawangdui` | The number shown for a hexagram and the number typed ("11 25"). |
   | `hexagram_sequence` | `primary, relating, nuclear` (any order of the three) | Which hexagram comes first in the live preview and on the reading page. |
   | `hexagram_flow` | `column`, `row` | Stacked, or side by side where there is room. |
   | `changing_mark` | `traditional`, `dot`, `cross` | The mark of a changing line: a ring on yang and a cross on yin, or a dot, or a cross, at the centre of either. |
   | `changing_lines` | `usual`, `reversed`, `none` | What 6 to 9 mean to the person entering a cast. |
   | `entry_from` | `bottom`, `top` | The line the person starts with: the order of the six line choices and of six typed values. |

2. **Settings change what is shown and how a typed or chosen number is read, never what a cast stores.** A cast stays six values
   from 6, 7, 8, 9, bottom line first (SPEC §7.7). So a saved reading, search, export, MCP and a reading entered under another
   choice read the same, and changing a setting never reinterprets a past reading.
3. **What 6 to 9 mean is applied once, at entry** (`storedLine`). `usual`: 6 and 9 change. `reversed`: 7 and 8 change, so a typed or
   chosen 7 is stored as 9, 8 as 6, 6 as 8 and 9 as 7. `none`: no line changes; a number is only yin (6, 8, stored 8) or yang (7,
   9, stored 7), the line choices are yin and yang, and a moving or changing line in a typed cast is refused with its own message,
   not dropped. The trigram and hexagram shapes name the lines that move, so `reversed` does not touch them. The person's numbers
   are shown on the choices and in the preview of what was read; a saved cast shows the stored values.
4. **Hexagram order is computed from the six lines** (`hexagramNumber`, `hexagramBits` in core), never read from a pack, so a pack
   that lists its hexagrams another way cannot change what a typed number means. King Wen is the pack's own table. Fu Xi is
   Shao Yong's binary order (乾 1 to 坤 64): 64 minus the lines as a binary number, bottom line the high bit, yang 1. Mawangdui
   is the manuscript's: eight palaces by the upper trigram (乾 艮 坎 震 坤 兑 离 巽), the pure hexagram first, then the others by
   the lower trigram (乾 坤 艮 兑 坎 离 震 巽). A number that is not King Wen's is shown with its order ("Hexagram 8 (Fu Xi
   order)"). The library's hexagram table, search and exports keep the pack's King Wen number.
5. **The arrangement applies to the preview and the reading page alike.** The reading page now shows the nuclear hexagram as a
   summary like the other two (the row of the derived-facts table is gone), and is stacked by default, as the preview is. With
   `row` the entry's preview takes the full width above the form and is no longer sticky.
6. **A person's settings, not pack settings.** The `iching-cast` spread (`packages/packs/spreads`) has `layout: none` and no
   positions: a spread lays out cards, is shared as a pack, and changing its schema is a SPEC matter. These are the person's own
   conventions across every cast, so they live in Settings.
7. **The mark is drawn from the setting inside `HexagramFigure`** (an optional `mark` prop overrides it for the settings preview),
   so every figure, the line choices and the preview included, follows without threading a prop through four screens.

## Consequences and limits
- Search text and the library table keep King Wen numbers: a person who numbers by Fu Xi still finds "hexagram 11", not Fu Xi's 8.
- Mawangdui: the 乾 and 艮 palaces and the last hexagram (益, 64) were checked against a source; the other palaces follow the
  published rule (李尚信) and are not checked against the manuscript's own list.
- Under `none`, the trigram shape (which needs a moving line) cannot be typed; type the hexagram's number instead.
- A reading saved while a person used `reversed` shows the stored (usual) values on its page, not the numbers they typed.
- Editing a saved cast whose values the setting does not offer (a 6 under `none`) keeps the value until the person picks another
  for that line.
- Not built: a trigram numbering of 后天, per-reading conventions, a different order of the line figure.
