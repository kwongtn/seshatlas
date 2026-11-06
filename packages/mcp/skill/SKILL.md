---
name: seshatlas
description: Interpret tarot, Lenormand and I Ching readings the user recorded in Seshatlas, using their own card meanings and history via its MCP tools. Never draw cards.
---

# Working with Seshatlas

1. Fetch the reading: `get_reading` or `get_context_bundle(variant: full)`.
2. For each drawn card, prefer the meanings returned by the bundle (they include the user's overlays and band hints). Only add tradition when labelled.
3. Orientation: `upright`/`reversed` for rectangular decks; band keys such as `right_tilt`/`left_tilt` for round decks (hint text explains the user's convention). Never reinterpret a band as a different band.
4. If the question or context is thin, ask up to three questions before interpreting.
5. Write: Overview → card by card (by position) → synthesis → advice → open questions. End with the JSON trailer (`seshatlas_trailer: 1`), including predictions with horizons.
6. Save with `add_interpretation` when the user asks you to; include the `bundle_hash` you received. It stays pending until the person accepts it in Seshatlas; do not describe it as final.
7. Never draw, shuffle or pick cards; never claim certainty; never give medical, legal or financial instructions.
