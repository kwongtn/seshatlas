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
  outside the image. Sets belong to the instance, not to a user, like the data directory itself. An administrator can put a
  set there by uploading its zip ("Installing a set by upload" below) or by copying the folder by hand; both end in the same
  folder and pass the same checks.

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

## Installing a set by upload

An administrator installs, reviews and deletes sets through three routes, so nobody has to copy a folder into the data
directory (the contract is `packages/core/src/api/routes-glyphs.ts`; the web screen for them is in Settings > Charts >
Mesoamerican > "Add a set of your own pictures", for an administrator only; the routes can also be called directly, for example `curl` with the CSRF header). All three are `access: 'admin'`: a member gets 403
`ADMIN_ONLY`, a caller with no session 401. Sets stay instance-wide: once installed, every account lists and sees them.

| Route | What it does |
| --- | --- |
| `POST /api/glyph-sets/validate` | Multipart, field `file` (the zip). Validate only: **writes nothing**. Answers 200 with the review. |
| `POST /api/glyph-sets` | Multipart: `file`, `ack=true`, and optionally `replace=true`. Installs the set; 201 `{ id, replaced }`. |
| `DELETE /api/glyph-sets/:id` | Deletes the set's folder; 200 `{ id, deleted: true }`. |

**The review** (`GlyphReview`): `ok`, the manifest's `id`, `name`, `licence`, `attribution` and `source` (null while the
manifest does not parse), `files` and `bytes` (what the zip holds, uncompressed), `findings` and `needs_ack: true`. A refused
zip is still a 200: the findings say why. A finding is `{ code, file, detail }`: a code from a fixed list
(`GLYPH_FINDING_CODES`), a fixed sentence, and the file name only when it is a plain name (`file` is null for a hostile
one). **No finding ever holds what a file says.** The credits are shown so that the importer can read them before agreeing.

**The acknowledgement.** Installing needs `ack=true`, the importer's agreement to this sentence: *"the importer is
responsible for having the right to use and store it"* (`GLYPH_ACK_SENTENCE`). Without it the install answers 422
`VALIDATION_FAILED` (pointer `/body/ack`) and reads no zip. The install does not trust that the validate route ran: it reads
and checks the zip again, the same way. A set that has findings answers 422 `VALIDATION_FAILED` with the findings as `errors`.

**The id.** An id that is already installed answers 422 `GLYPH_SET_EXISTS` (pointer `/body/replace`) unless `replace=true`.
The id of the built-in set is refused (`ID_RESERVED`) and the built-in set cannot be deleted (422 `GLYPH_SET_BUILTIN`).
Deleting a set that people chose leaves their setting as it is; the page shows no pictures until they choose another.

**The audit event** (`GET /api/audit-events` of the administrator who did it): action `glyph_set.install`,
`glyph_set.replace` or `glyph_set.delete`, target type `glyph_set`, target id the set id. For an install or a replace the
details are exactly `{ set_id, licence, sha256, acknowledged: true }`, the sha256 being the hash of the uploaded zip.
A delete holds `{ set_id }`. The row is written in the same transaction as the swap, so there is no install without its row.

**How it is written.** The files go into a staging folder (`<data dir>/glyph-sets/.incoming-<id>/`, never listed) with the
server's `writeAtomic`, then one synchronous rename puts the folder in place (a replace moves the old folder aside first and
puts it back if the rename fails). Only `set.yaml` and the pictures the manifest lists are written.

### What a zip may hold

A flat zip made from the files themselves (select the files and compress them, not their folder).

- **Names:** every entry matches `^[a-z0-9][a-z0-9._-]{0,63}$` and has no `..`. So no folder entry, no slash, no backslash,
  no drive letter, no leading dot, no capital letters. This also refuses the `ATTRIBUTION.md` and `__MACOSX/` entries that a
  zipped folder usually carries: remove them. (A deliberately strict reading; the owner may relax it.)
- **Kinds:** `set.yaml`, `.svg`, `.png`, `.webp`, nothing else. A file the manifest does not list is refused, and so is a
  listed file that is missing.
- **No symbolic links**, no duplicate names, no encryption, no Zip64, no multi-part archive, no overlapping entries, CRC-32
  checked (the pack reader's checks, `readZipEntries`).
- **Limits** (`GLYPH_LIMITS` and `GLYPH_ZIP_LIMITS`): the upload and the files together at most 6 MiB, 40 files, a picture at
  most 256 KiB, `set.yaml` at most 16 KiB; a file of 64 KiB or more, and the files together above 256 KiB, may not expand
  more than 100 times (a zip bomb guard, decided from the declared sizes before anything is inflated).
- **Each file** is checked as the folder route checks it (`glyphFileFindings`): its bytes must be what its name says (PNG,
  WebP or SVG by the first bytes), and an SVG must pass the reject-list below.
- The manifest is parsed with the safe YAML and must hold exactly the twenty keys, as for a hand-copied set.

### The SVG check is a reject-list, not a sanitiser

A picture is only ever shown through `<img>` under `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`
and `X-Content-Type-Options: nosniff` (the file route sends both, and the type from the magic bytes). The upload refuses an
SVG that holds a script, `foreignObject`, an `on...=` attribute, an `href` or `xlink:href` (or a `url()`) that is not a
`#fragment`, an entity or DOCTYPE, an `@import`, `javascript:`, animation elements or a processing instruction (the list in
"Safety rules"). It **never rewrites, strips or parses** a file into shapes: a file that fails is refused whole, a file that
passes is stored byte for byte. Address strings such as `xmlns="http://..."` are not links and are allowed (real art has them).

### Still by hand

- **The web screen**: Settings > Charts > Mesoamerican > "Add a set of your own pictures" (administrators only: review, install with the acknowledgement, replace after a confirm, delete). The routes stay the interface for scripts.
- **The mayankin plugin** writes into the data folder itself, as before (and its `README.txt` stops it being uploaded as it is).
- **The folder copy** still works, and is the only way to put a file in a set that the upload refuses (for example a credits file).
- A replaced set keeps its picture addresses, and a picture is cached for up to an hour (`max-age=3600`): after a replace a
  page may show the old pictures until the cache expires or the page is reloaded without cache.
- Sets are not backed up or mirrored (unchanged): after an upload the zip is the backup.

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
