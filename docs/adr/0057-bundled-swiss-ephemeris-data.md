# ADR-0057: Bundled Swiss Ephemeris data files

Status: accepted, 2026-11-06. Owner request: "The data files for Swiss Ephemeris should be automatically downloaded on the first run, or have
a link there that is clickable. You may include them in the server too actually." Decided with the owner's brief: bundle the standard files,
add the link, keep the data-folder override, do not download at run time. SPEC.md and README.md were not touched.

## Context

ADR-0051 made the Swiss Ephemeris the western chart's backend. Its built-in Moshier mode needs no files, but Chiron, Ceres, Pallas, Juno and Vesta
need `seas_18.se1`, and the better planet and Moon precision needs `sepl_18.se1` and `semo_18.se1`. Until now the owner had to find them, download
them and put them in `<data dir>/ephemeris/` (ADR-0054); the chart settings greyed Chiron and the asteroids out until then. Most people never would.

## Decision

1. **The three standard files ship with the server**, in `apps/server/ephemeris-data/`: `sepl_18.se1` (planets, 484,061 bytes), `semo_18.se1` (the Moon,
   1,304,771 bytes), `seas_18.se1` (Chiron, Pholus, Ceres, Pallas, Juno, Vesta, 223,004 bytes). 2,011,836 bytes (about 1.9 MiB) in all, years 1800 to 2399
   (a file spans 600 years). They are pinned: fetched on 2026-11-06 from commit `cae9ecd4b201544d85e411aced17660932514d43` (2026-05-29, "latest DE441 se1 and
   se3 files with small fixes at file transitions") of <https://github.com/aloistr/swisseph>, folder `ephe`, byte-identical to the master branch that day.
   `SHA256SUMS`, a `README` (provenance, licence, how to refresh) and `LICENSE-SWISSEPH` (the repository's licence notice at that commit, to be preserved on
   copies) sit beside them. `apps/server/src/ephemeris/bundled.test.ts` fails when a byte changes. The header of each file reads "Created for Astrodienst
   in Switzerland 2026/05/26, based on JPL Ephemeris DE441"; the 2.10.03 library in `sweph` 2.10.3-8 reads them (Chiron at J2000 = 251.617624 degrees, as
   the earlier optional-file test already expected). The repository's readme says the rebuilt files "remain compatible with all older SE versions at least
   back to release 1.67 of March 2005".
2. **Search order**: the owner's `<data dir>/ephemeris/` first, then the bundled folder (`swe_set_ephe_path` takes a list). So the owner's folder extends the
   years or asteroids, and a file of the same name there wins (a test proves the order with a damaged file). A rejected owner folder (empty, linked or oversized
   file) is skipped as a whole, as before, but the bundled set still runs. If the library cannot read the owner's files at all (they pass the checks but are not
   Swiss data), the server retries with the bundled set only and the status marks the owner's files `rejected: unreadable`; before this, such a file took the
   whole Swiss backend down to astronomy-engine.
3. **Outside 1800 to 2399**, the planets and the Moon fall back to Moshier for that call (the existing behaviour: the answer carries `mode: moseph`), and Chiron and
   the asteroids, which have no fallback, are `unavailable` with the reason `out_of_range` (it was `needs_data_files`, which would now be wrong). A missing
   bundled folder (a broken install) degrades to Moshier with `needs_data_files`, visibly.
4. **No run-time download.** Reasons: P7, a diary server makes no outbound request the owner did not ask for, and "first run" is exactly when the owner has not
   chosen anything yet; a mutable remote (a branch or a CDN) decides what bytes the server reads, so the same chart could come out differently after a
   re-download, and a pinned URL would still need a hash list in the code and a failure path; a fetch on boot is an SSRF and supply-chain surface in a
   process that holds the diary, and fails on air-gapped hosts, read-only images (the image runs with `read_only`, uid 1000, `cap_drop: ALL`, writes only
   `/data`) and Kubernetes network policies. Two megabytes do not justify any of that.
5. **A clickable link** in Settings, Charts, Western chart (the ephemeris status block): "Get more years and asteroid files from the Swiss Ephemeris site"
   to <https://www.astro.com/ftp/swisseph/ephe/>, `target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"`, https only. That page is the authors'
   own "Download location of files": it points to the repository folder (and a Dropbox area for the numbered and long asteroid sets). One sentence says where to put
   the files (the data folder's `ephemeris/`, then restart). It is a plain link the person follows; the server never calls it.
6. **The status says what is loaded** (`GET /api/ephemeris`): per file its name, `source` (`bundled` or `data_folder`), the years from its Swiss name, and
   `used`, `ignored` (with `overridden`) or `rejected`; and `planet_years` and `asteroid_years` as merged ranges. The block shows them, and that Chiron and the
   asteroids are available inside those years and not outside.

## What the licence says (read 2026-11-06)

Source: the `LICENSE` file of <https://github.com/aloistr/swisseph> (identical at commit `cae9ecd` and on master; `LICENSE.TXT` points to it) and
<https://www.astro.com/swisseph/swephinfo_e.htm>. The `ephe` folder has no licence file of its own; the files are part of the Swiss Ephemeris. The
notice, in the authors' words:

- "Swiss Ephemeris is made available by its authors under a dual licensing system. The software developer, who uses any part of Swiss Ephemeris in his or her
  software, must choose between one of the two license models, which are a) GNU Affero General Public License (AGPL) b) Swiss Ephemeris Professional License"
- "The choice must be made before the software developer distributes software containing parts of Swiss Ephemeris to others, and before any public service
  using the developed software is activated."
- "If the developer choses the AGPL software license, he or she must fulfill the conditions of that license, which includes the obligation to place his or her
  whole software project under the AGPL or a compatible license."
- "The License grants you the right to use, copy, modify and redistribute Swiss Ephemeris, but only under certain conditions described in the License. Among
  other things, the License requires that the copyright notices and this notice be preserved on all copies."
- "The names of the authors or of the copyright holder (Astrodienst) must not be used for promoting any software, product or service which uses or contains the
  Swiss Ephemeris."
- The repository readme on the free edition: "Depending on your application the free edition under the Public License may apply, or you may have to acquire a
  professional license for a fee."

Seshatlas already chose the AGPL option (owner decision 25, `docs/LICENSING.md`), so shipping the data files in the repository and the image adds nothing new in
kind: they are covered by the same choice and, being in the repository, are part of the source offered under AGPL section 13. Consequences taken: the licence notice
travels with the files (`LICENSE-SWISSEPH`, and reproduced in `THIRD-PARTY-NOTICES.txt` by `apps/server/scripts/notices.mjs`, which fails the build without it); the
About page's Swiss Ephemeris credit now reads "Swiss Ephemeris, including its data files" (holder Astrodienst AG, licence AGPL-3.0); `docs/ATTRIBUTION-deps.md` and
`docs/LICENSING.md` say so. The credit states a fact and a licence; it does not promote. This is a reading, not legal advice.

## Alternatives considered

- **Download on first run** (the owner's first suggestion): rejected, see 4. Also the largest code: a fetcher, a hash list, a retry and failure UI, a writable path.
- **Link only**: kept as a complement (5), not enough alone: Chiron stays greyed out until a person does the download, which is what the owner wanted gone.
- **Bundle a larger set** (several 600-year files, or all of DE441's roughly 13,000 BC to 17,000 AD): hundreds of megabytes for years nobody charts; the owner can add
  them with the link. 1800 to 2399 covers living people and any chart of interest for the next 370 years.
- **Git LFS or a separate download step in the Docker build**: a second network dependency at build time and a moving target; two megabytes are fine in git.
- **A data package on npm**: none official; a third party's would add a supply-chain hop for the same bytes.

## Repository and image size

About 2 MB of already compressed binary data in git (it does not delta-compress), once; each future refresh of the set adds about 2 MB to history. The image grows by
the same 2 MB (`dist/ephemeris-data`). Nothing in `deploy/Dockerfile` changed: it already copies `dist` whole, and `deploy/Dockerfile.dockerignore` does not exclude
`*.se1`.

## Determinism (the point to know)

The files and the built-in Moshier mode agree to about 0.01 degree but not in the last printed digit: on the golden chart (born 1990-07-01, as of 2026-11-05) 4 of 31 longitudes
(North Node, South Node, both Lilith positions) differ by 0.01 degree after rounding and some 40 aspect orbs by 0.01 degree. So:

- Tests pin the mode: every test that needs fixed numbers builds the backend with `createSwissBackend({})` (no folders = Moshier), so the golden files
  (`fixtures/providers/golden/western-swiss.*.md`) are unchanged. `initEphemeris` takes `bundledDir: null` for the same purpose. One test computes the same chart in both
  modes and asserts that they agree within the 0.01 degree rounding step and that the payload and cache key say which was used.
- The payload records the data: `ephemeris.data` (`swieph+seas` or `moshier`), `ephemeris.modes` (per answer, so a chart born in 1700 shows `moseph`) and the new
  `ephemeris.files` (the Swiss file names that could answer). The Markdown "Ephemeris" line adds the names when there are any, so a copied chart is reproducible. The web
  page's "Options used" still shows `swieph+seas`; the names are in the stored payload and the copy.
- The cache key (`westernCacheKey`) gets the file names appended only when there are some, so astronomy-engine and Moshier keys are unchanged. Stored snapshots made with
  Moshier are therefore stale after this change and recompute on the next read; a snapshot already attached to a reading keeps its own payload.
- Limit: a file's identity is its name. An owner who replaces `sepl_18.se1` with a different build of the same name is not detected; the bundled set is pinned by hash and
  by release.

## Consequences and risks

- The build must copy `ephemeris-data/` to `dist/` (`apps/server/scripts/build.mjs`); an earlier release crashed on a missing pack folder, so `bundled.test.ts` checks the
  copy list and the lookup from a `dist`-shaped folder, and the Docker check below ran the real image.
- `SWISS_DATA_NAME` now accepts three-digit spans (`seas_102.se1`) and `fileYears` reads the years from the name (an `m` name counts back from year 0).
- A file the owner adds to a folder whose name is also bundled replaces it; the status shows the bundled one as `ignored (overridden)` and the page lists both (the list
  key is source plus name; it was the name alone, and the same name twice made the settings page fail with `each_key_duplicate`).
- The new sentence in Settings is English, zh-CN and zh-TW; the zh-TW text is generated.
- Docker check (OrbStack, 2026-11-06, `deploy/Dockerfile` unchanged, `WITH_WEB=0`): the image (475 MB, of which 2 MB the files) was run with `--read-only --tmpfs /tmp --cap-drop ALL
  --security-opt no-new-privileges --user 1000:1000`. The boot log says `ephemeris ready` with `data: swieph+seas, files: 3`; `GET /api/ephemeris` answers `mode: files`,
  `asteroids_available: true`, years 1800 to 2399 and the three files as `bundled, used`; the western chart of the fixture birth (Ayrton, 1960-03-21 02:35 -03:00) holds
  Chiron at 29.68 degrees Aquarius in house 1 (329.68 degrees), `modes: [swieph]`. `THIRD-PARTY-NOTICES.txt` in the image carries the Swiss Ephemeris notice. The container and
  the image were removed afterwards.
- Security: the bundled files are fixed bytes verified by hash, read natively by the library as before, never executed, and no network is involved. The open item of the security
  review (a real `.se1` file with a valid header and a damaged body was never tried) now concerns the owner's folder only.
