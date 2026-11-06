# ADR-0071: Static chart SVG export (M7.5a, the server)

Status: accepted, 2026-11-06. Step M7.5a of `docs/ideas/m7-chart-svgs.md` (sections 7, 8, 11, 12). Builds on [ADR-0050](0050-chart-copy-record.md)
(the copy record), [ADR-0054](0054-server-chart-choices-and-packs.md), [ADR-0056](0056-m61-review-fixes.md) (N1: the birth place) and the scene core
([ADR-0064](0064-chart-scene-core.md) to [0067](0067-bazi-scene.md)). The export dialog is the next step (M7.5b). SPEC.md and README.md were not touched.

## The route

`POST /api/entities/:id/charts/export` (session, CSRF, own live entity, else `404`). Body, `strictObject`, nothing free-form:
`chart` (`western`, `ziwei`, `bazi-pillars`, `bazi-sky`), `format` (`svg`; `png` is answered with the finding `FORMAT_NOT_AVAILABLE` until M7.6),
`theme` (`light`, `dark`, `print`), `header` (`minimal`, `label`, `full`), optional `as_of`, `language` (`en`, `zh-CN`, `zh-TW`), `preview`, and
`options` (default `{}`): `density`, Western `layers` (nine switches), 紫微 `period`, `layout`, `gods`, `fly_from` (0 to 11), 八字 `order`. An option
of another chart is `422` with the finding `CHART_OPTION_NOT_FOR_CHART`, so the header never claims one that was not used. The client sends no
string that lands in the file, and no style. The route is outside `client.call()` (the answer is a file): a POST with `responseType: 'binary'`,
the one exception the route-table test allows.

## The gates, in this order, failing closed

1. **The entity may leave.** Own, live entity; `resolveProfile(settings.redaction_defaults.file, null, [entity])`. A refusal is `409 CONSENT_REQUIRED`,
   finding `CONSENT_REQUIRED` (as a bundle and the copy). The file destination's default is used, not the clipboard's.
2. **The chart may leave.** `chartsMayLeave(profile, options, coarsen)`, the same function as the copy: `409 CONSENT_REQUIRED`, finding `CHARTS_WITHHELD`.
   All four pictures pin the birth date and time (the planets, 紫微 and 八字 alike).
3. **The place may leave.** `chartPlaceMayLeave(profile, options)`. If not, the Western chart is calculated with `withhold_place` (ADR-0056): planets only, no
   cusps, angles, house numbers, Asc/MC, no angle rows in the grid, and the visible line "the birth place is not part of this picture". After the build the server
   also checks the scene itself (`sceneCarriesPlace`: no `houses` or `angles` layer, no angle, house or Asc/MC key) and answers `500` rather than send one.
   紫微 and 八字 print no place; 八字 never prints the 真太阳时 shift (ADR-0067), and the 紫微 face has no minutes.
4. Then: the one-at-a-time slot (`429`, finding `EXPORT_BUSY`, `Retry-After: 1`), the chart calculation (`422 CHART_NOT_COMPUTABLE` as in the copy), the
   limits, the record. Preview takes every one of these.

## The header

A header is a few lines of plain text above the chart (`withHeader` in core: the chart moves down, the background grows, a `header` layer is added, the
description carries the lines too, because a screen reader skips text inside an image). No scene builder sees a name.
- `minimal`: chart type, the as-of date and the options that shaped the picture (the Western layers are read from the scene, so a layer the place gate removed is not claimed).
- `label`: adds the redacted label, in the first line and the `<title>`. The label is the **pseudonym under every profile that lets a chart leave, `none` included**:
  a file never carries a name (see the decisions below).
- `full`: adds the birth date and time (`createRedactor(...).birth()`, so the redactor's own rules) and the birth place name. It needs the place gate. If the
  place may not leave it is **refused** (`409 CONSENT_REQUIRED`, finding `HEADER_WITHHELD`), never shortened to `label`; the dialog disables it with the reason.
The 紫微 face always draws its own solar and lunar date and 时辰 (that is the chart, ADR-0065), whatever the header; the Western and 八字 faces carry no date.

## Words and languages

The server owns every word (`exportStrings`, core): English next to each scene, Simplified Chinese in `chartviz/export-strings.ts`, Traditional Chinese made from
the Simplified table by the display converter (ADR-0044) with 丑 and 藏干 put back. Language: the request's, else `charts.language` (ADR-0058), whose `auto` is the interface
language. An explicit request language also sets the 紫微 payload language. The descriptions of a file do not say "the tables below".

## Preview and download

`preview: true` runs the same gates and builds the same bytes (no timestamp, no randomness; a test compares preview and download for every chart and header), and
writes no record: the owner's own screen is not an export (ADR-0050). The dialog shows the bytes in an `<img src="blob:...">`.

## The record

One transaction writes `export_records` (`destination: 'file'`, `variant: 'minimal'`, `redaction_profile`, `bundle_hash` = `sha256:` of the bytes, `bytes`, `chart_ref`) and
the audit event `entity.chart_export`. No migration: `destination` is free text, `chart_ref` JSON. `ChartRef` gained, all optional, `format`, `view` (the chart kind), `style`
(`default`), `text_mode` (`live`), `theme`, `header`; `providers` is the providers drawn from (`bazi-sky` uses `bazi` and `western-astrology`). Neither row holds the picture, a name, a
place or birth data. If the write fails, nothing is returned (tests inject a failing trigger on each table). The entity page lists these records with the others; its
wording is "Copied" for any record with a `chart_ref`, which the dialog step should word by `destination` and `format`.

## The answer

`200`, `image/svg+xml; charset=utf-8`, `Content-Disposition: attachment; filename="seshatlas-<western-wheel|ziwei-chart|bazi-pillars|bazi-sky>-<as-of>-<6 hex of the export
id>.svg"` (`...-preview.svg` for a preview), `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` and the API CSP of `http/security.ts`. No name, date of birth or place in the name.

## Limits and refusals

5,000 nodes, 2 MB, one export at a time per process, 10 seconds (checked between the steps; the calculation is raced against the clock). Plain findings, no new error code:
`422 EXPORT_TOO_MANY_NODES`, `422 EXPORT_TOO_LARGE`, `503 EXPORT_TIMEOUT`, `429 EXPORT_BUSY`, `422 EXPORT_SCENE_REFUSED` (a text the closed serialiser would not print; the code is logged, never the text).
`exportLimits` in `charts-export.ts` holds the numbers so a test can lower them.

## Decisions for the owner to know

- Under `none` the file still carries the pseudonym, not the name (the plan's wording said "already redacted" and "a file never contains a name"; the stricter one wins).
- The file profile (`redaction_defaults.file`) decides, not the clipboard's.
- A `full` header is refused where the place may not leave, even for a person with no place recorded (the rule does not depend on the data).
- shortcut: 紫微 option values print as stored (`algorithm: default`); zh-TW is converted, not hand-set.

## Not done

PNG and outlined text (M7.6), style packs (M7.7), the self-contained HTML export (later), the export dialog and its copy (M7.5b). MCP has **no image tool** and `get_entity_chart`
is unchanged; pictures are not prompt variables.

## Tests

`context/charts-export.test.ts` (34): the matrix (three profiles x `keep_birth_data` x `keep_locations` x four charts x three headers, expected answers written out from the rules, 144
requests), the closed-vocabulary grep and the person grep on every file let out, preview equals download, the record and audit rows, the failing write, 404s, consent, limits, unknown keys,
the three locales, no 真太阳时 minutes, MCP without an image tool. `chartviz/export.test.ts` (13): header, strings, request and record schemas.
