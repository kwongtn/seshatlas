# ADR-0015: Context providers `lunar` and `moon` (libraries and calendar conventions)

Status: accepted, 2026-11-01

## Libraries

- **`lunar-typescript` 1.8.6** (6tail, MIT, no dependencies) rather than `lunar-javascript` 1.7.7 (same
  author, same algorithms, released the same day). The TypeScript port ships ESM and type declarations;
  the JavaScript one is CommonJS without types. About 420 kB unminified ESM; browser-safe as long as we
  never call `Solar.fromDate`/`Lunar.fromDate` (they read the machine's local time) or `Solar.fromBaZi`
  (reads the clock). We always pass explicit wall-clock fields.
- **`astronomy-engine` 2.1.19** (Don Cross, MIT, no dependencies, pure TypeScript, last release
  2023-12; stable). Measured against the 50 USNO principal phases of 2026: largest difference 1.3 min.
- Both pinned exactly: a library upgrade can change output, which must come with a provider `version`
  bump. Licences recorded in `docs/ATTRIBUTION-deps.md`.

## Conventions (where SPEC §12.2 leaves a choice)

- **农历 date, day 干支, 时辰** follow the reading's local civil date and clock in its own `tz` (a reading
  at 20:00 on 除夕 in New York is 腊月廿九 although China has reached 正月初一). No true-solar-time
  correction in v1.
- **Year 干支** is the 农历 year's (正月初一 boundary), matching SPEC's test fixture (2025-01-29 → 乙巳;
  by 立春 it would still be 甲辰). **Month 干支** changes at the exact 节 instant, compared as absolute
  instants with the library's UTC+8 节气 table; the month stem uses the 立春 year. **节气** `current` is the
  latest term at or before the instant, `next` the first after it; both carry RFC 3339 times in the
  reading's tz, to the second as computed, shown rounded to the minute.
- **`late_zi_next_day`** (default false) moves only the day 干支 to the next day for 23:00–23:59
  (lunar-typescript `getDayInGanZhiExact` vs `Exact2`). The hour 干支 of 23:xx is always the next day's
  子 hour (the 60-hour cycle is continuous and 子 starts at 23:00), and the 农历 date stays civil.
- **Moon octants** are 45° wide and centred on the principal phases (`new` = [337.5°, 22.5°)), lower bound
  inclusive. Previous events are at or before the instant, next ones strictly after. Payload numbers are
  rounded (angles to 0.01°, illumination to 1e-4) so engines that differ in the last bit of `Math.sin`
  agree. The moon sign uses the ecliptic of date (tropical), so it is always available.
- **Snapshots**: `cacheKey` includes provider id and version, the instant (epoch ms), the zone and the
  options that change output; `input_hash` is its SHA-256. `rendered_text` keeps SPEC's footer line;
  `snapshotContextText` strips it for the bundle, which writes one combined footer.
