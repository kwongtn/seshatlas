# ADR-0061: Consent is a status line with Change and History, not a section

Status: accepted, 2026-11-06. Owner request: "For consent, no need to make it a section of its own. The 'Agreed to LLM export'
section should have `change` and `history` buttons that expand / show accordingly." Builds on ADR-0017 (consent) and ADR-0024
("In exports").

## Decision

- The person page no longer has a "Consent" section. The status line (the badge text, the one-sentence explanation and the minimum
  redaction) lives at the end of **In exports**, the section about what leaves the system about the person. It is a real
  `role="group"` named by the status text, so assistive tech reads "Agreed to LLM export" as text, not only as a coloured badge.
- Two buttons, **Change** and **History**, are disclosure buttons (`aria-expanded`, `aria-controls`, the panel stays in the page
  with `hidden` while closed). Opening one closes the other. Change is the former record-consent form unchanged (answer, minimum
  redaction, when, note; client floor, date validation and error focus as before) plus **Cancel**; History is the former record
  list, read only, with one calm line when nothing is recorded. A trashed person has History only.
- Keyboard: opening Change moves focus to its first field; **Esc** (focus inside), **Cancel** and a successful save close it and
  return focus to the Change button. Cancel discards the draft. No motion is added, so reduced-motion preferences hold.
- The anchor `#consent` now points at the status line. A page reached through `#consent` (the export dialog's "Record X's
  consent") opens Change, because that link asks to record consent. Links from inside the page (the header badge, the chart
  note) only scroll to the line.

## Not changed

Every API call, the consent gate, P10 (a record is always the person's own statement with a human origin), the export dialogs,
the composer and the People list. Removed string: `entities.consent.title` ("Consent", the old section heading). Added:
`entities.consent.change`.
