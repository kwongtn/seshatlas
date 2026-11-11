# ADR-0102: MRE kernels - interval algebra and sun windows (MRE.0, brief K0)

Status: accepted, 2026-11-12. The kernels of the Reverse engineer milestone are small, pure, isomorphic functions under `packages/core/src/rectify/`; this ADR records the rules every kernel folder follows and the
decisions of the first two (`interval/`, `sun/`). The other kernels (civil K1, pillars K2a, calendar K2b, angles K3) append their own decisions to their status files. Contract: `docs/handoffs/mre-contracts.md`
sections 3, 4.5 and 11.7; plan: `docs/ideas/mre-reverse-engineer.md` 6.4. Builds on [ADR-0101](0101-mre-contract.md). SPEC.md, README.md and `schemas/` were not touched.

## Decisions

1. **One value, one normal form.** Every kernel answers "at which instants is this fact true" as an `IntervalSet`: half-open `[start, end)` of UTC epoch ms, sorted, disjoint, and *not touching* (adjacent intervals are
   merged). `normalize` is the only function that accepts unordered or empty input; the others take and return normal form, so a result never needs checking. Touching merges because `[a, b)` and `[b, c)` are one
   stretch of time, and a window id (`<start>-<end>`) must not depend on how a stretch was assembled.
2. **No dependency beyond the library each kernel mirrors.** `interval/` imports only `types.ts`. `sun/` imports `astronomy-engine` (already a core dependency, already used by the Moon and 紫微 providers) and
   `interval/`. Neither imports `node:`, reads a clock, or uses randomness; `Intl` stays in `civil/` (contract 11.7).
3. **Sun edges are root-found, not gridded.** `sunriseSunset` is `SearchRiseSet` (upper limb, with refraction) over the 24 h from the given instant. `sunStateIntervals` finds the crossings of an altitude with
   `SearchAltitude` (Sun's centre, no refraction, the convention `HourAngle`/`Horizon` use) and alternates rise and set from the altitude at the start of the range. The tests check every cut against sampled altitude
   and require a sign change inside +-1 s (`PARITY.root_found_tolerance_ms`). `light` is "above `light_above_deg`", `dark` is "not above `dark_below_deg`", `dawn_or_dusk` is the part above the first and not the
   second; with `dark_below_deg <= light_above_deg` the three partition the range (tested). A pack that inverts them makes `dawn_or_dusk` empty and lets `dark` and `light` overlap, which is what it asked for.
4. **Polar is a property of a 24 h window.** `polar` is `'day'` or `'night'` only when neither a rise nor a set occurs in the window; the Sun then keeps one side of the horizon and one altitude sample says which.
   There is no latitude cut-off (70 N is simply where the tests look). A grazing winter noon (70 N in December: maximum altitude about -3.4 degrees) gives no `light` and a twilight stretch around noon.
5. **The margin is a widening of the exact set**, applied once, then clipped to the range. `widen` rounds its width up to a whole ms so an interval stays integer.
6. **Long ranges are the caller's to chunk.** A sun call costs about 0.2 ms per day per threshold (Node 24, one machine, one run: 20 years in 1.5 s for `dark` or `light`, 2.9 s for `dawn_or_dusk`), so it can
   exceed the 100 ms checkpoint of contract 7.2. E2 splits the range by dates, calls with `marginMin: 0`, unions the pieces and widens once.

## Alternatives not taken

- *Sampling the Sun's altitude on a minute grid and bisecting the sign changes*: simpler to reason about, but one altitude evaluation per step makes it slower by the number of steps per day, and it can miss a grazing stretch shorter than the step (not measured).
- *A closed-form hour-angle solution per day*: faster, but it needs the Sun's declination model and breaks at the polar boundary, which `SearchAltitude` already handles.
- *`variantKey` in `interval/`*: the file map of the contract mentions it for K0, but section 3 and brief E2a put it in `engine/`; it is not here (two exports of one name would make the `rectify` barrel ambiguous).

## Risks and shortcuts

- `SearchAltitude` is documented as unreliable *at* an extremum of the altitude. The library's own caveat: a polar edge where the Sun only just touches a threshold may be off by more than the 1 s the tests hold elsewhere (not
  measured). The pack's margin widens such an edge; nothing here claims second-level accuracy at 70 N and above.
- The 0.2 ms per day figure is one run on one machine; R3's benchmark measures the real kernels on the device and the estimate uses that, not this number.
