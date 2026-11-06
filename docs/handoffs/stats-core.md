# Stats and providers handoff (M3 core: `providers/`, `stats/`)

For the server and web agents. Everything is exported from `@seshatlas/core`, pure and browser-safe
(no clock, no I/O). Decisions: [ADR-0015](../adr/0015-context-providers.md) (providers),
[ADR-0016](../adr/0016-statistics.md) (statistics). Reference: `packages/core/README.md` § Providers and
statistics.

## 1. Context providers (SPEC §12.1–12.3)

```ts
interface ProviderInput { occurred_at: string /* RFC 3339 + offset */; tz: string /* IANA */; location?: Location | null }
interface ProviderOptions { late_zi_next_day?: boolean }          // lunar only; default false
interface ContextProvider<P> { id; version; appliesTo; requires;
  compute(input, opts): Promise<P>; render(payload: P, locale): string; cacheKey(input, opts): string }

parseProviderList(env.SESHATLAS_PROVIDERS): string[]   // unset -> ['lunar','moon']; '' -> []; unknown id -> RangeError
getProvider(id): ContextProvider | undefined
computeSnapshot(provider, input, opts, { now, locales? }): Promise<ContextSnapshotDraft>  // = ContextSnapshot minus id
inputHash(provider, input, opts): 'sha256:<hex>'
snapshotContextText(snapshot, localeChain): ContextText | null  // for BundleInput.calendar
lunarFacts(input, opts?): LunarPayload        moonFacts(input): MoonPayload        // sync, for previews
renderLunarBody(payload, locale), renderMoonBody(payload, locale)                  // body line, no footer
```

### Server: attach snapshots on the reading write path (IMPLEMENTATION §5.3)

At startup: `const enabled = parseProviderList(process.env.SESHATLAS_PROVIDERS)` (fail on RangeError).
On create, and on any revision that changes `occurred_at`, `tz` or `location`:

```ts
const input = { occurred_at: reading.occurred_at, tz: reading.tz, location: reading.location };
const opts = { late_zi_next_day: settings.late_zi_next_day ?? false };
for (const id of enabled) {
  const p = getProvider(id)!;
  const keep = stored.find((s) => s.provider_id === id && s.provider_version === p.version
    && s.input_hash === inputHash(p, input, opts));
  snapshots.push(keep ?? { id: newId(), ...(await computeSnapshot(p, input, opts, { now: toOffsetTimestamp(Date.now(), settings.tz) })) });
}
```

- `as_of` is `occurred_at` as written; `created_at` is `now`; `rendered_text` has `zh-CN` and `en`.
- Each `rendered_text` value is one body line plus the SPEC footer line
  (`Computed by lunar v1.0. This is a calculation, not an interpretation.`).
- Recompute ("refresh context") is safe at any time: same input + version gives the same payload and hash.
- **Contract change needed:** `Settings` has no `late_zi_next_day` yet (SPEC §12.2 calls it a setting).
  Until the contract agent adds it (boolean, default false), pass `{}`.
- Lunar and moon need only `datetime`; `location` is recorded on the snapshot but unused.

### Server: bundles

`BundleInput.calendar = ['lunar', 'moon'].flatMap((id) => { const s = snapshots.find((x) => x.provider_id === id); const t = s && snapshotContextText(s, localeChain); return t ? [t] : []; })`.
The footer is stripped because the bundle prints one combined footer.

### Web

Show `resolveI18n(snapshot.rendered_text, chain)` as stored (it already ends with the footer). For a live
preview while the person edits the time, call `lunarFacts`/`moonFacts` + `renderLunarBody`/`renderMoonBody`
with the reading's `tz` (never the browser's).

Payloads (snake_case JSON):

- `LunarPayload`: `civil_date`, `date { year, month, day, leap_month, month_name, day_name }`,
  `ganzhi { year, month, day, hour }`, `zodiac`, `shichen { index 0..11, branch }`,
  `solar_term { current { name, at }, next { name, at } }`, `options { late_zi_next_day }`.
- `MoonPayload`: `phase_angle` (deg), `illumination` (0–1), `phase` (one of `MOON_OCTANTS`),
  `previous_new`, `next_new`, `previous_full`, `next_full` (RFC 3339 in the reading tz),
  `moon_longitude`, `moon_sign` (`ZODIAC_SIGNS`, tropical).

## 2. Statistics (SPEC §5.14, §8.5)

```ts
computeStats(readings: StatsReading[], filter?: StatsFilter, opts?: { granularity?: 'month' | 'iso_week' }): StatsReport
// Or one metric at a time on selectReadings(readings, filter):
selectReadings, cardFrequency, orientationDistribution, tarotBalance, timeSeries, categoryTrends,
lenormandStats, interpretationQuality, binomialTwoSidedP
```

### Filter

`StatsFilter = { method?, deck? (deck id), canonical?: string[] (all must appear among included
placements), querent? ('self' | 'anonymous' | entity id), date_range?: { from?, to? } (from inclusive,
to exclusive, instants), tags?: string[] (all), include_roles?: PlacementRole[] (default ['position']) }`.
The server may pre-filter in SQL (reuse the reading-list filters); core applies the filter again, so a
looser SQL query is fine and a stricter one is not.

### What the server assembles (one `StatsReading` per non-deleted reading)

| Field | From |
|---|---|
| `id`, `method`, `occurred_at`, `tz`, `question_category`, `tags` | the reading |
| `deck_id` | `parsePackRef(reading.deck_ref).id`, null without a deck |
| `querent` | `'self'`, `'anonymous'`, or the entity id |
| `placements[]` | every placement (core drops roles not asked for): `role`, `card_ref`, `orientation_key` (stored cache); `deck_id` and `deck_size` of the effective deck (`deck_override ?? deck_ref`; size = cards in that installed version, extras included); `canonical` (card's canonical key or null); `card` = `{ arcana, suit, rank, element }` from the deck card and its resolved `correspondences.element`, or null when the card is missing; grid spreads only: `row`, `col`, `house` from `expandSpread` for the placement's `position_key` |
| `interpretations[]` | accepted and not deleted: `{ id, status, author: { type: 'human' } \| { type: 'llm', provider, model }, prompt_ref: { template_id, template_version } \| null, rating }` |
| `followups[]` | not deleted: `{ interpretation_id: prediction_id ? that prediction's interpretation_id : null, outcome }` |

Rejected and pending interpretations must not be sent (core also ignores any status but `accepted`).

### Results (`StatsReport`)

- `readings`, `placements`, `filter` (with `include_roles` filled in).
- `card_frequency`: `{ heuristic: true, rule: { min_count: 2, min_ratio: 2, alpha: 0.05, test }, groups[] }`;
  a group is a pool (`key_space` canonical per method + deck size, or card_ref per deck) with `n`, `p`,
  `expected`, `deck_ids`, `caveats` (`multiple_comparisons` always, `small_sample` when n < deck size) and
  `cards[] { key, card_refs, count, share, expected, ratio, p_value, recurring }` (observed cards only).
- `orientation[] { deck_id, n, orientations: CountRow[] }`.
- `tarot_balance { n, majors, minors, courts, unknown, majors_ratio, court_ratio, suits, elements }`.
- `time_series { readings, iso_week[], month[], lunar_month[] { key, lunar_year, month, leap, count },
  moon_phase[8], weekday[7] }`, on the reading's own wall clock.
- `categories { granularity, periods, categories: TrendRow[], tags: TrendRow[] }`.
- `lenormand { grid_readings, adjacent_pairs[] { a, b, count }, houses[] { key, house, count } }`.
- `interpretation_quality { accepted, by_author[], by_prompt[] }`, each group with `interpretations`
  (sample size), `rated`, `ratings[1..5]`, `followups`, `outcomes[happened, partly, did_not, unclear]`.

All rows are sorted deterministically (counts descending, then code-unit key order; time keys
chronologically). Same input in any order gives the same report.

### Which results need which providers

`time_series.lunar_month` uses `lunarMonthOf` (the lunar provider's library) and `time_series.moon_phase`
uses `moonOctantAt` (the moon provider's octants), computed from `occurred_at` + `tz` directly: stored
snapshots are not read, so the server needs nothing extra. If an owner disables a provider in
`SESHATLAS_PROVIDERS`, the web may hide the matching series. Everything else needs no provider.

### UI must label (SPEC §5.14, IMPLEMENTATION §7)

- Recurring cards: "heuristic", show `count`, `expected`, `n` and the caveats; never "the cards are
  telling you". `multiple_comparisons`: about 1 in 20 cards can pass by chance.
- Every group shows its sample size (`n`, `interpretations`, `rated`, `followups`); small numbers stay
  visible rather than hidden.
- Ratings and outcomes are "your own judgement".

### Contract work (not done here)

A `GET /api/stats` route needs a Zod response schema mirroring `StatsReport` in `src/api/views/` and a
query schema for `StatsFilter` + `granularity` (contract agent). Cost: about 0.2 s for 10 000 readings /
100 000 placements on a laptop; cache per filter if the dashboard is hit often.

## Change outside `providers/` and `stats/`

`packages/core/src/packs/meta.test.ts` (engine agent): `lunar-typescript` and `astronomy-engine` added to
the browser-safe import allow-list. Both packages import nothing (checked in their ESM builds) and use no
Node globals; without the entry `corepack pnpm check` fails on the new providers. Engine owner: please
review.
