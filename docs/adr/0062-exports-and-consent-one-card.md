# ADR-0062: How a person appears in exports and their consent are one card, above the stories

Status: accepted, 2026-11-06. Amends ADR-0061. Owner request: merge "A client appears as at least a pseudonym… Change it with the
consent below" with the current state and show only what is needed at that time; remove the "In exports" section and move the card
above Stories; the card has Change and History aligned to the right, and everything that comes from them is part of the card.

## Decision

- The person page has no "In exports" section any more. One card (`ExportsCard.svelte`, replacing `InExportsSection` and
  `ConsentStatus`) sits right after About and before Stories. It keeps `id="consent"` and is a `role="group"` named by the status
  badge text, so the header badge link and `#consent` links still land on it.
- Resting state: the status badge on the left, **Change** and **History** aligned right on the same row (they wrap but stay
  right-aligned on a phone; a trashed person has History only), and one line of the current state, "In exports: {profile},
  {what it does}". For a client this line replaces the old "appears as at least a pseudonym" sentence; the client floor is explained
  in the Change form, where it is chosen. The long explanation is shown only when exports are blocked (`missing`, `refused`), together
  with the danger tint.
- Change opens inside the card under a thin divider, with no nested card. A person who is not a client first gets "how they appear in
  exports" (the three choices and Save, recorded as before through the consent endpoint, keeping their answer), then "Record what they
  said" unchanged. A client gets only the second. A successful Save of either closes Change and returns focus to the Change button.
  History opens in the card as the same read-only list. One panel is open at a time; `aria-expanded`, `aria-controls`, Esc and
  Cancel behave as in ADR-0061.
- Arriving at `#consent` (the export dialog's "Record X's consent") opens Change, as before. In-page links (header badge, the chart
  note, which now points at `#consent` instead of `#in-exports`) only scroll.

## Not changed

The API, the schemas, the consent gate and P10 (a record is always a person's own statement). Strings: removed
`entities.exports.client` and `entities.exports.refused` (the single state line and the blocking explanation cover them); added
`entities.exports.now`. `entities.exports.title` (the choice's legend) and `entities.exports.lead` (its hint, also the edit form's)
stay.
