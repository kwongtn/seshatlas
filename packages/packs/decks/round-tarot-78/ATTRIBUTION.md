# Attribution: Round Tarot (tilt reading) deck pack

Pack `round-tarot-78`, version 1.0.0, licence `CC0-1.0`. Hand-maintained data (not generated). No images are shipped.

## What is in it

- **78 cards** with the keys of the Rider–Waite–Smith pack (`major-00` to `major-21`, `wands-01` … `pentacles-king`) and
  the standard `canonical` keys, so statistics line up with every other tarot deck. Strength is 8 and Justice 11.
  Names, the Golden Dawn correspondences and the `zh-CN` names are copied from `rws-1909/deck.yaml` (CC0, see its
  `ATTRIBUTION.md`).
- **Orientation by tilt** (`orientation_model.type: banded`, the shape of SPEC 7.2): the angle of the card, clockwise from
  the top, falls in one of four bands: `upright` [345, 15), `right_tilt` [15, 165), `reversed` [165, 195) and
  `left_tilt` [195, 345). A band without a text uses its `fallback` (`right_tilt` → `upright`, `left_tilt` →
  `reversed`). Change the bands in an overlay or a copy of the pack and every past placement re-derives (SPEC P3).
- **English meanings** (`meanings/en.yaml`): for each card a keyword list, one general sentence and one sentence for each
  of the four bands. Right tilt reads the card's energy turned outward (emerging, visible, active) and left tilt turned
  inward (private, receding, being processed). The texts are **original brief wording drafted by an agent** (Sonnet 5.5)
  from traditional tarot symbolism. They are drafts until the owner has reviewed them
  (`docs/WORDING-REVIEW.md`, "Round Tarot meanings").

## Where it does not come from

No image, no card name and no sentence is taken from Motherpeace or any other published round deck, from a guidebook or
from a dataset. The court cards keep the plain Page, Knight, Queen and King. The search for a public-domain round tarot
set to use as images (Wikimedia Commons and the open web, 2026-11-18) found none, so the pack has no `images` block: the
card is shown by its name and the dial. Import your own scans as a personal pack if you want pictures.

## Known gaps

- **Simplified Chinese meanings are empty** (`meanings/zh-CN.yaml` has no card entries): the English texts are not
  machine-translated (SPEC 7.10), so the locale chain shows English. Write your own through a personal overlay.
- The band hints are English only.
- Four bands are coarse: the upright and reversed bands are 30° wide and each tilt band 150°. A finer reading needs your
  own pack with more bands.
