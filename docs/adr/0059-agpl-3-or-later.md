# ADR-0059: Licence is AGPL-3.0-or-later

Status: accepted, 2026-11-06. Owner decision: "AGPL-3.0 or later". Supersedes the `AGPL-3.0-only` choice recorded in
[ADR-0051](0051-swiss-ephemeris-and-western-options.md) and `docs/LICENSING.md` of 2026-11-05 (which wrote the owner's "AGPL-3.0"
as "only" and asked to be told if "or later" was meant). Everything else about the licence stays: source offer (AGPL section 13,
`SESHATLAS_SOURCE_URL`, `GET /LICENSE`), the Swiss Ephemeris used under its AGPL option, packs under their own licences.

## What changed

- SPDX `AGPL-3.0-or-later` in every `package.json`, `AboutInfo.license` (`GET /api/about`, a `z.literal`), the OCI label
  `org.opencontainers.image.licenses`, `THIRD-PARTY-NOTICES.txt` (`apps/server/scripts/notices.mjs`), comments in `deploy/`, the
  About page (en, zh-CN, zh-TW) and the docs. The About text now reads "either version 3 of the License, or (at your option) any
  later version".
- `LICENSE` is unchanged: the unmodified text of AGPL version 3. "Or later" is expressed by notices, as the FSF's "How to Apply
  These Terms" does; the licence text is never edited (a test pins its sha256).
- Old ADRs, handoffs and review logs keep their dated wording ("-only"); only a pointer line was added to ADR-0051 and to the
  answered rows G-4 and S-3 of `docs/OPEN-QUESTIONS.md`. `SPEC.md` and `README.md` (owner files) were not touched: they still say
  "AGPL-3.0-only" and need the owner's edit.

## The Swiss Ephemeris wording (checked 2026-11-06)

Source: <https://github.com/aloistr/swisseph>, file `LICENSE` (the same text heads every source file) and the `sweph` 2.10.3-8
package in `node_modules`.

- Astrodienst: "Swiss Ephemeris is made available by its authors under a dual licensing system ... a) GNU Affero General Public
  License (AGPL) b) Swiss Ephemeris Professional License" and "If the developer choses the AGPL software license, he or she must
  fulfill the conditions of that license, which includes the obligation to place his or her whole software project under the AGPL
  or a compatible license. See https://www.gnu.org/licenses/agpl-3.0.html". No version number, no "or any later version"; it links
  version 3 and the repository ships `agpl-3.0.txt` (Version 3, 19 November 2007). Treated as **AGPL version 3, no "or later"**.
- `sweph` (third-party binding): `package.json` says `(AGPL-3.0-or-later OR LGPL-3.0-or-later)`; its `LICENSE` file says "GNU AFFERO
  GENERAL PUBLIC LICENSE 3.0" and its README "AGPL-3.0" from 2.10.1. That is the binding's own code; it cannot give more than
  Astrodienst gave for the Swiss Ephemeris source inside it.
- The only other copyleft production dependency is libvips (`@img/sharp-libvips-*`, `LGPL-3.0-or-later`, loaded dynamically by
  `sharp`); it combines with the AGPL through GPLv3 section 13 and has "or later" itself. Checked with `pnpm licenses list --prod`:
  57 production packages, no other GPL, MPL, EPL or unknown licence.

## Consequence for the combined work

The Seshatlas files are "version 3 or later"; the Swiss Ephemeris inside the build is, at best, "version 3". AGPL version 3 allows
combining code under the same version, and the combined work can only be passed on under terms that every part allows: **version 3
of the AGPL**. So a build or image that contains the Swiss Ephemeris is, in effect, under AGPL version 3 today. "Or later" still
means something: Seshatlas' own files may be taken and used under a later version in a build or fork without the Swiss Ephemeris,
and the combination follows automatically if Astrodienst ever adds "or later". No promise to users depends on a later version
existing. This is a plain-language reading, not legal advice; the licence texts decide.

## Alternatives

- Keep `AGPL-3.0-only`: simplest, matches the Swiss Ephemeris wording exactly, but closes the door on a future AGPL version. Not chosen:
  the owner asked for "or later".
- Ask Astrodienst whether their AGPL option means "or later": not needed now; revisit if the project wants to ship a later AGPL.
