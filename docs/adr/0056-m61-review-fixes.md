# ADR-0056: M6.1 review fixes (the birth place in a chart, hostile ids, notices)

Status: accepted, 2026-11-06. Findings N1 to N8 of the independent M6.1 review (`docs/security-review.md`, "M6.1 independent review").
No owner decision was reversed. SPEC.md and README.md were not touched.

## 1. Houses and angles follow `keep_locations`, not only `keep_birth_data` (N1)

The Ascendant and the Midheaven, with the birth time that is already allowed out, give the latitude and longitude of the birth place to
about 0.01 degree (a kilometre): the review recovered London, Singapore, Tokyo and Sydney from two angles printed to 0.01 degree
(`docs/security-review.md`, N1). `keep_locations` is the owner's switch for places (default off), and the redactor already drops the place
name under it; ADR-0049's chart gate looked only at `keep_birth_data`. So:

- core `chartPlaceMayLeave(profile, options)` = profile `none`, or the owner's `keep_locations`. It sits beside `chartsMayLeave`; both must hold for a
  chart to carry houses.
- A western chart that passes the first gate but not the second is computed with the new option `withhold_place`: planets, nodes, aspects and
  transits as before; the houses are `unavailable` with the reason `place_withheld`, so no angles, no cusps, no house numbers, and the render says in
  its own words that the birth place is not part of this export. The option is in the cache key only when true (every other key is unchanged).
- Applied at the four egress sites: the bundle `charts` section and `{{western.*}}` variables (`llm/bundle.ts`; the stored western snapshot is
  left out and the place-free one takes its place), the chart copy (`context/charts-copy.ts`), MCP `get_entity_chart`. The owner's own screens,
  mirror and backups are unchanged. `get_astro_context` has no birth and no houses.
- The `get_entity_chart` note no longer says "houses and lunar nodes are not computed" (stale since ADR-0051).

Not changed (open, N9): with `true_solar_time` on, the ziwei and bazi renders print the shift in minutes, which tells the longitude to about a
quarter of a degree. Owner question in the review.

## 2. Reference ids are looked up as own keys (N2)

`ref in table` is true for `constructor`, and `constructor` passes the id pattern (lower case letters). A school naming `brightness: constructor`
(or a rule with `from: constructor`, `step: constructor`, or `default: constructor`) was accepted by the pack validator and then threw a bare
`TypeError` when a chart was computed, which is a 500 on every chart screen. The five lookups use `Object.hasOwn`. Keys named `constructor`,
`prototype` or `__proto__` were already refused by the reserved-key walk.

## 3. `THIRD-PARTY-NOTICES.txt` (N6)

esbuild's linked legal comments keep only `@license` and `/*!` comments, so the MIT, BSD and Apache notices of iztro, lunar-typescript, dayjs, zod,
hono and others never reached the image. `apps/server/scripts/notices.mjs` reads the build's metafile (the files that went into the bundle) and writes
each package's licence file, or the licence header of its main file when the package ships none (astronomy-engine), into `dist/THIRD-PARTY-NOTICES.txt`;
the image copies `dist` whole. 34 packages in the build checked. `build-copies-notices.test.ts` runs the generator on a small bundle.

## 4. Smaller hardening

- Swiss backend: a NaN or null from the library is `ok: false`, never a position (N3).
- `SESHATLAS_SOURCE_URL` is parsed (credentials in `https:/u:p@h` and `https:\\u:p@h` were missed by the pattern), capped at 2048 characters and
  stored in canonical form (N5).
- The placeholder secret of `deploy/kubernetes/secret.example.yaml` (42 characters) is refused at boot (N7).
- `deploy/kubernetes/networkpolicy.yaml`: optional, denies all egress (the server makes no outbound connections) and allows the Ingress controller in (N8).
