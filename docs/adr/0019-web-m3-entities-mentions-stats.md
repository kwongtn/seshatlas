# ADR-0019: Web M3 screens: mentions, birth data, consent gate and statistics in the PWA

Status: accepted, 2026-11-01

- **`@` mentions on text areas.** The question, notes, story and summary fields stay `textbox`es (a
  multi-line `combobox` is not an ARIA pattern); the suggestion list is tied to them with
  `aria-autocomplete="list"`, `aria-controls` and `aria-activedescendant`, and announced in a polite live
  region. Arrows move, Enter or Tab inserts `@Name`, Esc closes for that `@`. While an input method
  composes (`isComposing`, keyCode 229, `compositionstart`…`compositionend`) every key is left to it, and
  suggestions follow the committed text. A bare `@` has nothing active, so Enter stays a newline.
  Mentions are also chips (add by name, remove); a chip removed while `@Name` is still written is
  re-linked by the server on save, and the UI says so.
- **No calendar or ephemeris library in the browser.** The wizard's 农历/moon preview and the birth
  form's live conversions call `GET /api/context` (nothing stored). 农历 to 公历 is a binary search over
  civil days through that route (about 9 requests, debounced, aborted on change); the server converts
  and validates for real on save (`LUNAR_DATE_INVALID`). Context payloads are read through type-only
  imports with shape checks, so `lunar-typescript` and `astronomy-engine` never reach the bundle.
- **Entity names by id** (`lib/mentions/names.svelte.ts`): filled by suggestions, otherwise one
  `GET /api/entities/:id?limit=1` per id (the contract has no batch lookup; `shortcut:` noted). Cleared
  when the session ends.
- **Querent as a radio group** (Self, recent entities, Anonymous): one tab stop keeps the 7-card
  keyboard path short; recent querents are a per-device list under `recent:` (removed on logout).
- **Ctrl/Cmd+Enter saves the wizard** in the capture phase, so it works from any field and the card
  chooser never reads that Enter as "place".
- **Drafts across session expiry** (owner's choice, E2E findings "For the owner"): the wizard writes its
  pending draft when it unmounts; an expired session keeps drafts, an explicit logout removes them after
  the screens unmount (`await tick()` in `logOut`).
- **Consent gate in the export screen:** the effective profile is explained in one line (the choice,
  the destination default or the entity whose consent raised it); `CONSENT_REQUIRED` names each
  blocking entity with a link to its consent form, disables Copy and Download, and says nothing was
  exported or recorded. There is no "export anyway"; consent is recorded only on the entity's page.
- **Statistics** are computed by the server; the dashboard is hand-built SVG/HTML (no chart library), one
  series per chart in the accent colour with the expected count as a labelled ink line, each chart
  `role="img"` with a summary and a "Show as table" alternative. It lives in its own route chunk, so the
  first load of `/` does not carry it.
