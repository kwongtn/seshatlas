# ADR-0076: M7 review fixes (the place name, the style ref, outlined numbers, the sample's policy)

Status: accepted, 2026-11-07. Findings O1 to O4 of the independent M7 review (`docs/security-review.md`, "M7 chart images"); O5 to O10 are left open and listed below.
Builds on [ADR-0071](0071-static-chart-svg-export.md), [ADR-0074](0074-outlined-text-and-png-export.md), [ADR-0075](0075-chart-style-packs.md) and
[ADR-0031](0031-redact-unlinked-names-in-owner-exports.md). No owner decision was reversed. SPEC.md, README.md and docs/IMPLEMENTATION.md were not touched.

## What was fixed, and why

1. **The birth place name in the `full` header is redacted like text in a bundle (O1, MEDIUM).** The redactor's `birth()` hands the place back as stored. The
   header, the `<title>` and the `<desc>` then carried a name, a phone number or an email written into it ("Alexa's flat"), under a profile whose point is that
   none of those leave. The place now goes through `redactor.text` (the bundle's `f.line`: one line), and, while a profile applies and `redact_unlinked_names` is
   on (owner decision 13), through the bundle's relevant-strangers matcher too ("Lin Mei's house" loses Lin Mei). Under `none` the text stays as written.
   `nameOnlyEntities` in `llm/bundle.ts` is exported for this; nothing else there changed.
2. **`ChartRef.style` accepts every pack ref (O2, MEDIUM).** The field allowed `[a-z0-9._@-]{0,95}`; a pack ref is `[publisher/]id@semver`. A style with a
   publisher in its id, an upper-case pre-release or build metadata exported fine, and then every read of the person page failed its response schema (500),
   for good, because records cannot be removed. The field is now `'default'` or the installer's own `PackRef`, so a ref the installer can produce is always
   a ref the record can hold.
3. **Outlined text takes the numbers live text takes (O3, LOW).** `x`, `y + dy` and `size` pass `num()` (finite, at most 1e5) before the outliner runs, so
   `NaN`, `Infinity` and `1e+30` cannot reach path data. Unreachable today; the two text modes now refuse alike.
4. **The style sample carries the API policy (O4, LOW).** The route set `default-src 'none'; style-src 'none'`, which replaced the policy every other `/api`
   answer gets and dropped `sandbox` and `frame-ancestors`. It sets no header now.

## Contracts

- `ChartRef.style` is looser (every `PackRef`) and one pattern stricter (`x@1.0` is no longer a style). Old records (`default`, `chart-style-print@1.0.0`) parse as before.
- A line break in a birth place name no longer makes a `none` export fail (422 `EXPORT_SCENE_REFUSED`): it becomes a space, as in a bundle.
- The Appearance sample answers with the API CSP (a superset of what it said).
- Nothing else: the route, its body, its findings, the record and the audit event are unchanged.

## What was checked and found clean (details in the review)

Two people who differ only in their birth place give byte-identical files where the place may not leave: 76 pairs over every picture, option, theme and language, in SVG
(outlined and live) and PNG, also under a style that asks for houses and angles. The gates, their order and their source (the file default, not the clipboard's), the
bearer token (401), 15 tampered bodies (422), hostile labels (escaped, refused, or drawn as shapes), the slot, the limits (sharp's pixel limit bites on SVG), 12 hostile
YAML files and 13 hostile style zips, the corners of every layout number, the glyph state around a build, the web's blob and storage handling, and the licence texts.

## Left open

- **O5** a pack `version` has no length cap (a 3,000-character one makes the import answer 500; a long id makes the sample 422): the cap is in the SPEC-derived manifest schema.
- **O6** a preview is the download's bytes and writes no record (by design, ADR-0050); **O7** the hour pillar follows the longitude when 真太阳时 is on (N9, owner question);
  **O8** the one-at-a-time slot is process-wide (a per-user key when multi-user is built); **O9** the web does not re-check `#rrggbb` (the server sends only checked colours);
  **O10** the print view shows the name and says so.

## Tests

`apps/server/src/context/charts-export-review.test.ts` (18): the place name (four cases), the style refs (three), the sample's policy, byte-identical files for two places
(default style, a greedy style, PNG), hostile labels, the file/clipboard sources, the bearer token, tampered bodies. `packages/core/src/chartviz/review-o.test.ts` (6):
outlined numbers, the record's style ref, the glyph state (restored after an exception, nested), the layout corners. Each fix's test fails without the fix.
