# MRE F4: compare view builds the chart flow (status)

Done. Fix for T2 finding 5 (`docs/handoffs/mre-T2-status.md`).

## Cause
`Pictures.svelte` (C1) drew the 紫微 picture from `scenePayload(flow, item, null, false)`: the natal chart with a `horoscope` that holds only
`lunarDate` and `solarDate`. The M7 `ZiweiChart` reads `horoscope.decadal.index`, `.age`, `.yearly`, `.monthly`, `.daily` (the server's
`ziweiFacts` payload, which the person page uses, always has all six). The `as unknown as ZiweiPayload` cast in `scenePayload` hid the gap.
The route was fine: the flow item carries all six layers; they were just not put into the payload. No M7 component was edited.

## Change
- `lib/rectify/compare/ziwei-payload.ts` (new): `ziweiPayload(flow)` takes the first item, resolves each of the six flow layers with the
  learners' `resolveLayer` and puts each into `horoscope` with `scenePayload`. A layer that does not exist at the moment gives `null`
  (the picture is left out, not drawn half).
- `Pictures.svelte` uses it.
- Test (`compare.svelte.test.ts`): two windows ticked, `console.error` spied, no picture falls back to the boundary's line (it did before: 2).
- `e2e/tests/mre-a11y.spec.ts`: the `two windows compared` entry is gone from `KNOWN`. Run in Chromium: 5 passed (all modes).
- `routes/rectify/rectify.test.ts`: already checks `[data-compare]` (the real component), no S3 stub marker; unchanged.

## Checks
vitest `lib/rectify/compare` + `routes/rectify` 47 passed; biome clean on my paths; `apps/web` typecheck 0 errors.

## Contract changes needed
None.
