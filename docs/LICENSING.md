# Licensing

Owner decision, 2026-11-05: **the project is AGPL-3.0**. The SPDX identifier used everywhere is `AGPL-3.0-only`
(the literal reading of "AGPL-3.0"; choosing `AGPL-3.0-or-later` instead is an owner decision, see the end).
The licence text is [`LICENSE`](../LICENSE), the unmodified text from <https://www.gnu.org/licenses/agpl-3.0.txt>.

## What is under which licence

| Part | Licence | Where it is declared |
|---|---|---|
| Seshatlas code (server, web app, CLI, core, MCP, scripts) | `AGPL-3.0-only` | `LICENSE`; `"license"` in every `package.json` |
| Built-in pack data (decks, spreads, methods, prompts) | what each manifest says, `CC0-1.0` for the built-ins, `CC0-1.0 AND MIT` for the deck | `license.spdx` in each pack manifest (an SPDX expression) |
| Packs you or someone else import | whatever the manifest declares; it can be anything | the manifest; the **importer** is responsible for having the right to use and store it |
| Your journal (readings, notes, photos) | yours; Seshatlas claims nothing | not applicable |
| Third-party libraries | their own licences, all AGPL-compatible as of 2026-11-05 | [`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md) |

Pack data is data, not code: importing a pack under another licence does not change the licence of the program,
and the program's licence does not change the pack's.

## What AGPL section 13 means if you run the server for other people

Running Seshatlas for yourself, on your own machine or your own server, asks nothing of you beyond the usual
terms. The AGPL differs from the GPL when **other people use your running copy over a network** (a family
server, a small group, a hosted service):

- If you **modified** Seshatlas, your running version must **prominently offer every user who interacts with it
  remotely a way to get the Corresponding Source of your version**, your changes included, at no charge
  (section 13). That is a network download link, not a letter on request.
- If you run an **unmodified** release, the obligation to offer source is not triggered by section 13. The
  project nevertheless treats the offer as the rule for every server (the About page says so when no link is
  set), because it is cheap, it keeps you honest when you later change one line, and it is what users expect.
- If you **distribute** the software or the Docker image to others (not only run it), sections 4 to 6 apply:
  keep the licence, pass on the source (or a written offer), and license your changes under the AGPL too.
- Private modifications that nobody else uses or receives owe nothing to anyone.

How the app supports this:

1. Set `SESHATLAS_SOURCE_URL` to an **https** URL where the source of **the version you run** can be
   downloaded: your fork, a tag or release archive. It is validated at boot (https only, no user or password in
   it). The About page then shows a "Source code" link. Keep the link pointing at what you actually run: tag
   what you deploy, and update the link when you deploy a change.
2. With no value the About page says plainly that the person running the server has not published a link and
   owes one to its users. The project does not invent a repository URL for you.
3. The licence text is served at `GET /LICENSE` (plain text) and `GET /api/about` reports the licence, the
   source link, the version and (when the build knows it) the commit. Build the image with
   `--build-arg SESHATLAS_COMMIT=$(git rev-parse HEAD)` and `--build-arg SOURCE_URL=<url>` to fill the commit
   and the `org.opencontainers.image.source` label; the image always carries
   `org.opencontainers.image.licenses=AGPL-3.0-only` and `/app/LICENSE`.

This is a plain-language summary, not legal advice. The licence text decides.

## Swiss Ephemeris

The Western chart houses (M6, ADR-0051) use the Swiss Ephemeris (Astrodienst AG) through the `sweph` npm package
(2.10.3-8, a dependency of `@seshatlas/server`). The Swiss Ephemeris is dual-licensed by Astrodienst: the **GNU AGPL**, or the paid Swiss Ephemeris
Professional License. Seshatlas uses it **under the AGPL option**, which is compatible with the project's own
AGPL-3.0-only. Consequences:

- Credit: "Swiss Ephemeris, (c) Astrodienst AG, <https://www.astro.com/swisseph/>". Add it to
  [`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md) and the About page credits when the houses code ships (the
  chart workstream owns that; this note only records the requirement).
- Do **not** pin `sweph` to 2.10.0 or earlier: those releases were GPL-2.0, which cannot be combined with the
  AGPL-3.0. The 2.10.1 and later releases are AGPL-3.0 (or LGPL-3.0 for holders of a professional licence).
- Swiss Ephemeris **data files** (`*.se1`, `*.sef` and so on, which the package does not include) are covered by
  the same dual licence, so an AGPL deployment may ship them but must then offer them as part of the source. The
  repository ships none today.
- A fork that wants to be non-AGPL (for example a closed hosted service) would need the Astrodienst professional
  licence **and** would have to replace the project's own AGPL terms, which only the copyright holders can do.

## Third-party dependencies

The production dependency inventory (npm, as installed on 2026-11-05) is in
[`ATTRIBUTION-deps.md`](ATTRIBUTION-deps.md), section "Licence inventory 2026-11-05". Result: **no production
dependency is under a licence that is incompatible with the AGPL-3.0**. Watch list when a dependency is added:
GPL-2.0-only (without "or later"), SSPL, BUSL, "Commons Clause", any "non-commercial" or "no derivatives" clause
(CC-BY-NC, CC-BY-ND), proprietary or unlicensed packages. Permissive licences (MIT, ISC, BSD, Apache-2.0, CC0,
BlueOak) and weak copyleft (LGPL-3.0, MPL-2.0) are fine. Reproduce the inventory with:

```sh
for p in server cli web mcp core; do corepack pnpm --filter @seshatlas/$p licenses list --prod --json; done
```

The Docker image also contains Debian and Node.js packages under their own licences; they are not part of the
Seshatlas program and are not listed here.

## Owner decision left open

`AGPL-3.0-only` or `AGPL-3.0-or-later`. "Only" keeps the project on version 3 forever unless the owners change
it; "or later" lets users follow the FSF to a future version. To switch: the `"license"` fields, the About text,
the OCI label and `AboutInfo.license` in `packages/core/src/api/views/about.ts`.
