# Attribution: Playing cards (52 + jokers) deck pack

Pack `playing-cards-52`, version 1.0.0, licence `CC0-1.0`. Hand-maintained data (not generated). Card names and structure
only: no images and no meanings are shipped.

## What is in it

- 52 cards (`hearts-a` ... `spades-k`, ranks `a 2 ... 10 j q k`) and two optional jokers (`joker-red`, `joker-black`).
- English names ("Ace of Hearts") and Simplified Chinese names (红心A, 方块10, 梅花K, 黑桃Q; 鬼牌（红）, 鬼牌（黑）) as in SPEC 7.6.
  The suit names 红心, 方块, 梅花 and 黑桃 are the usual ones; flagged for the owner's review (see ADR-0038).
- Canonical keys `playing:<suit>:<rank>` and `playing:joker:<red|black>`. The Petit Lenormand deck's `inset` values refer to
  these card keys.

## Known gaps

- **No meanings.** Cartomancy systems disagree card by card (a nine of hearts or a king of spades means different things in
  different traditions), and no single source was verified. Both `meanings/*.yaml` files are empty on purpose. Write your own
  in a personal overlay (SPEC 6.4). The `playing-cards` prompt block tells the reader to say so when a card has no meaning.
- Orientation is `none`, as most cartomancers do not read reversals.
