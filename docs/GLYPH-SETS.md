# Glyph sets

A glyph set is a set of pictures for the twenty Tzolk'in day signs on the Mesoamerican chart. The pictures sit beside the
sign names; the names stay the text (a picture never replaces the name, and nothing says what a sign "means").
Glyph sets are a display option only: they never enter the chart payload, its cache key or its provider options.

This is a design note for what the glyph feature builds to (it is not in `SPEC.md` 12.9: an amendment is the owner's
call). Where this file and the code disagree, the code wins; tell the owner.

## What a set is

A folder named by its id, with a manifest `set.yaml` and the image files the manifest names. There are two kinds:

- **The built-in set**, `mesoamerican-daysign`, ships in the web build (`apps/web/static/glyphs/mesoamerican-daysign/`):
  the twenty "DaySign" SVGs from Wikimedia Commons by Ekwoman, released into the **public domain** (Commons template
  PD-self; no attribution is required, one is shown anyway). Its folder holds an `ATTRIBUTION.md`. It is the default.
- **A person's own sets**, folders under `<data dir>/glyph-sets/<set-id>/`. The data directory is the server's
  `SESHATLAS_DATA_DIR` (`.data` in development, `/data` in the Docker image), so a local set is outside the repository and
  outside the image. Sets belong to the instance, not to a user, like the data directory itself.

## The manifest

```yaml
id: mesoamerican-daysign        # ^[a-z][a-z0-9-]{0,39}$, equal to the folder name
name: "Maya day signs (Wikimedia Commons, public domain)"   # 1 to 120 characters
adapter: mesoamerican           # fixed
kind: tzolkin-day-signs         # fixed
licence: "Public domain"        # required, 1 to 200 characters: an SPDX id or a plain statement
attribution: "..."              # optional, up to 500 characters: the credit line to show
source: "https://..."           # optional, up to 300 characters, an https:// address without spaces
monochrome: true                # true: one ink colour, so the dark theme may invert it; false: coloured art, shown as it is
glyphs:                         # exactly the 20 glyph keys of the pack's day-signs.yaml, each mapped to a file in this folder
  tzolkin-imix: imix.svg
  # ... through tzolkin-ajaw
```

- The keys are the `glyph` values of `packages/packs/methods/mesoamerican-default/day-signs.yaml` (`tzolkin-imix`,
  `tzolkin-ik`, `tzolkin-akbal` ... `tzolkin-ajaw`), the same value the chart payload carries in `labels.maya[sign].glyph`.
- Files are `.svg`, `.png` or `.webp`, at most 256 KiB each; file names match `^[a-z0-9][a-z0-9._-]{0,63}$`; no
  subfolders, no symlinks. At most 40 files in a set and 40 sets listed.
- The manifest lists every file that is served. Nothing else in the folder is ever served.

## Choosing a set

Settings, Charts, Mesoamerican, **Day-sign glyphs**: the built-in set (default), one of your local sets, or none. The choice
is stored as `charts.mesoamerican.glyph_set` (absent = built-in, `none` = no glyphs, anything else = a local set id). The
glyphs appear in the Tzolk'in row, the Calendar Round and the year bearer (every Maya day sign; not the Aztec day), and the
chosen set's licence and attribution line is shown under the table.

## Safety rules for a person's sets

The server treats a set folder as untrusted input.

- The set id and every file name are checked against their patterns before any path is built, and paths are joined with the
  repository's `safeJoin`. A symlink is refused.
- The file type is decided by its first bytes (PNG, WebP, SVG), not by its extension.
- An SVG is read as text and refused if it holds `<script`, `<foreignObject`, `<iframe`, a `<style` with `@import` or a `url(`
  to anything but a `#fragment`, `javascript:` (also written with character references), any `on...=` attribute, an `href` or
  `xlink:href` other than a `#fragment`, animation elements (they can set an href), `<embed>` and `<object>`, processing
  instructions, entity references, a DOCTYPE or ENTITY, or an element with a prefix such as `<svg:script>`. A manifest with the
  key `__proto__`, `constructor` or `prototype` at any depth is refused, and an `id` may not be `none`.
- Files are served with the type from the magic bytes, `X-Content-Type-Options: nosniff`,
  `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`, `Cache-Control: private, max-age=3600`
  and `Content-Disposition: inline`, and only to a signed-in session.
- Nothing about a person's sets (no set name, no file name) is written to the logs.

## The mayankin plugin

**Licence warning. Read this before you do anything.** The artwork at <https://mayankin.com/daily-tzolkin/> is
**all rights reserved** (the site's footer says so, and no licence is given for the images). The site's Terms of Service
(<https://mayankin.com/terms-of-service/>, section 2) bar reproducing, duplicating, copying, selling, reselling or
exploiting any part of the service without express written permission (read the Terms yourself). So:

- Seshatlas does not bundle it, does not fetch it, and never ships it. Nothing in the build, the tests or the Docker image
  touches that site, and no mayankin image is, or may ever be, in this repository. Do not commit, publish or share it.
- The plugin is a generator you run yourself, on your own machine. It only ever writes into **your own data folder**
  (`<data dir>/glyph-sets/mayankin/`), which is not in git (`.gitignore`) and not in the Docker image (`.dockerignore`).
- Whether to download the images at all is **your decision and your responsibility**. The script will not do it unless you
  type the flag `--i-accept-the-site-terms-and-take-responsibility`. The clean route is to ask the site's owner for written
  permission first. No project code fetches the images for you.

**Dreamspell is a modern renaming, not Maya tradition.** The art shows the twenty Dreamspell "seals" (Red Dragon, White Wind,
Blue Night ...). The plugin maps them to the twenty Tzolk'in day signs **by position only** (seal 1 to Imix, seal 2 to Ik'
... seal 20 to Ajaw). The names do not correspond and the plugin says nothing about meaning.

### Running it

From the repository root (it needs only Node):

```sh
node scripts/glyph-set-mayankin.mjs                          # dry run: prints the notice, the target and the 20 URLs; writes and fetches nothing
node scripts/glyph-set-mayankin.mjs --write-manifest         # writes only set.yaml and README.txt into <data dir>/glyph-sets/mayankin/
node scripts/glyph-set-mayankin.mjs --fetch --set B \
  --i-accept-the-site-terms-and-take-responsibility          # also downloads the 20 PNGs (A = 75 px, B = 100 px; default B)
```

- `--out <dir>` chooses another target. The folder must be named `mayankin`.
- The target must be safe or the script refuses before it writes anything. Outside the repository is always fine. Inside it,
  git must ignore the folder, git must track nothing in it, and the folder must be excluded by every ignore file a Docker
  build reads: `.dockerignore` and `deploy/Dockerfile.dockerignore`. The patterns are `/glyph-sets/` and
  `**/glyph-sets/mayankin/` (the default `.data/...` folder is covered by `.data`).
- `--fetch` also refuses when `CI`, `DOCKER` or similar environment hints are set, or inside a container.
- Each download must be a PNG (checked by its first bytes) of at most 256 KiB. Files are created with exclusive writes, so
  nothing is ever overwritten (delete a file to replace it). The script never follows a redirect, waits a second between
  requests, and sends a plain `User-Agent` that names no person and no project data. If the site declines the request
  (for example HTTP 406, which a collector saw for command-line clients), the script stops; it does not disguise itself.
- Only the first image of each sprite set (the Dreamspell "Red Dragon", position 1) was seen to exist when this was written;
  the other 38 URLs are built from the same pattern. A missing file (HTTP 404) is reported and the rest continue.
- With Docker, copy the finished folder into the data volume at `/data/glyph-sets/mayankin`; never into the image.

To remove the plugin, switch the setting back to the built-in set, then delete the `glyph-sets/mayankin` folder.
