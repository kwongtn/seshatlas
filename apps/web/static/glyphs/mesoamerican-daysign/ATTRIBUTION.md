# Attribution: the glyph set `mesoamerican-daysign`

Twenty drawings of the Tzolk'in day signs, one per sign, for the Mesoamerican tab (the pictures beside the sign names). Nothing here says what a sign
means. Files are named by the glyph keys of the built-in pack (`tzolkin-imix` to `tzolkin-ajaw`, in the Tzolk'in order) and listed in `set.yaml`.

## Author and licence

- **Author:** Ekwoman, a Wikimedia Commons contributor ("Own work" on every file page; uploaded 2008-11-14 to 2008-11-23).
- **Licence:** **Public domain**, the Commons template `PD-self` on every one of the twenty file pages: "I, the copyright holder of this work, release this
  work into the public domain. This applies worldwide." and, as a fallback, a licence "without any conditions, unless such conditions are required by law".
  The Commons API reports the licence short name `Public domain`, `Copyrighted: False` and `AttributionRequired: false` for each file.
- **Attribution:** not required; given anyway (this file, `set.yaml`, and the line the chart shows).
- **Read:** 2026-11-25, on each file page (page wikitext, the `PD-self` template) and through the Commons API (`prop=imageinfo`, `extmetadata`, the full upload history).
- **Source of the drawing:** the file pages name none ("Own work", with a description such as "Mayan Day Sign Imix. Day-Sign Number 1; Trecena Number 1"). Whether
  the drawings follow an older Maya source was not checked.

## Which revision is shipped, and why

The file history of each page was read. **Every file in this folder was made from Ekwoman's own first upload** (2008), and from nothing else, because that is the
revision that the dedication on the page is certain to cover. The current Commons file differs from that upload in two ways:

- **10 files** (imix, akbal, kimi, manik, ok, eb, men, kib, kaban, kawak): the current Commons file is Vanisaac's 2022 repair of the same drawing
  ("Removing Invalid SVG elements", "Trying to eliminate SVG error", "Preserve white BG"). The path data (the `d` attribute of every path, in order) was compared with Ekwoman's upload and is identical, so these two are the same drawing.
- **10 files** (ik, kan, chikchan, lamat, muluk, chuwen, ben, ix, etznab, ajaw): the current Commons file is a **redrawing by Kilom691** ("better svg", "better svg, with
  transparent background", "round face", "smoother look"; 2011 and 2021; much smaller files). The path data is entirely different (a new drawing). A version uploaded by someone else is not a statement by the author, so, as a precaution (the file page still carries
  `PD-self` for the whole file), these are **not used**; the author's own upload is used instead.

Because of this, the files here are **not byte-for-byte the files Commons serves now**, and their sha1 is not the Commons sha1. The tables give both.

## What was changed in each file (the same for all twenty)

Ekwoman's uploads are Adobe Illustrator SVG exports (about 190 KB each, most of it the editor's private data). Only this was done, by one script, to each file:

1. removed the XML comment `Generator: Adobe Illustrator ...`;
2. removed the `DOCTYPE` with its `ENTITY` declarations, and the three namespace declarations that used them (`xmlns:x`, `xmlns:i`, `xmlns:graph`);
3. removed Illustrator's private data: the `<switch>` with its `<foreignObject>`, and the `<i:pgf>` block (base64 data), with the `i:extraneous` attribute; the drawing inside is kept as it was;
4. put `fill="#000"` on the root `svg` element, so the ink colour is explicit (the default was black; nothing changes on screen);
5. a `viewBox` would have been added where there was none; every file already had `viewBox="0 0 81 81"`, so none was added.
6. (added 2026-11-25, after the sha1 below were first recorded) a `<title>` element right after the root `svg` tag, `Tzolk'in day sign: <the sign's Maya name>`, so that a file opened on its own has an alternative text (the repository's lint requires one); in the app the picture is decorative (`alt=""`). The sha1 below are those of the files with the title. The path data of every file is unchanged.

No path, shape, size or colour of the drawing was changed, and nothing was redrawn. Every file draws on a white 81 x 81 square (an opaque white `rect`) with black ink; a dark theme can
invert the picture (`monochrome: true`). One stray path in Imix (two copies of the same path) is filled `#FDFB00` (yellow) as drawn; it is a sliver too thin to see.

## The files

Order of the Tzolk'in. "Commons file" is the page on Wikimedia Commons; every row: author Ekwoman, licence Public domain (`PD-self`), read 2026-11-25.

| # | Sign | File here | Commons file page | Author | Licence | Read |
|---|---|---|---|---|---|---|
| 01 | Imix | `tzolkin-imix.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Imix.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 02 | Ik' | `tzolkin-ik.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Ik.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 03 | Ak'bal | `tzolkin-akbal.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Akbal.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 04 | K'an | `tzolkin-kan.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Kan.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 05 | Chikchan | `tzolkin-chikchan.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Chiccan.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 06 | Kimi | `tzolkin-kimi.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Cimi.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 07 | Manik' | `tzolkin-manik.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Manik.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 08 | Lamat | `tzolkin-lamat.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Lamat.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 09 | Muluk | `tzolkin-muluk.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Muluc.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 10 | Ok | `tzolkin-ok.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Oc.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 11 | Chuwen | `tzolkin-chuwen.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Chuen.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 12 | Eb | `tzolkin-eb.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Eb.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 13 | Ben | `tzolkin-ben.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Ben.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 14 | Ix | `tzolkin-ix.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Ix.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 15 | Men | `tzolkin-men.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Men.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 16 | K'ib' | `tzolkin-kib.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Cib.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 17 | Kab'an | `tzolkin-kaban.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Caban.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 18 | Etz'nab' | `tzolkin-etznab.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Etznab.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 19 | Kawak | `tzolkin-kawak.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Cauac.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |
| 20 | Ajaw | `tzolkin-ajaw.svg` | <https://commons.wikimedia.org/wiki/File:DaySign_Ahau.svg> | Ekwoman | Public domain (PD-self) | 2026-11-25 |

The checksums (SHA-1). "Made from" is Ekwoman's upload that the file here was made from. "Commons now" is the file Commons serves today (the "published file"), and who made that version.

| File here | sha1 of the file here | Made from (Ekwoman, date, sha1) | Commons now: sha1, version by |
|---|---|---|---|
| `tzolkin-imix.svg` | `2850a1b6d3ad8b72f9de6b3e9e2a7fa1a9a49a39` | 2008-11-14, `76b4bb8e9e90970ef8146f9e2667ed3ca7acde35` | `716ad9586e76c5010a5b096013ef3003f924aa11`, Vanisaac 2022-12-18 (Removing Invalid SVG elements) |
| `tzolkin-ik.svg` | `5b0254b107356531acebb6ad7e9b1e24edec6725` | 2008-11-23, `2e1c5226162507c2092a16532353c0a3f6459fab` | `d26eac9ca3ff2c8d58322b16ef8b79b633b9412a`, Kilom691 2011-02-05 (better svg) |
| `tzolkin-akbal.svg` | `e2be9b21709e6b4f951653f189fe8bd13294cd19` | 2008-11-23, `86295ebc8a570cf9a3fd478ecb62d2f40555e3e2` | `526875a151e9e9832bad40f993cc5f4b657e01ed`, Vanisaac 2022-12-18 (Trying to eliminate SVG error) |
| `tzolkin-kan.svg` | `e7b05e1718675309dd69418ae8964e008f105104` | 2008-11-23, `15ad0bff15c2bcef7fd9f4b43b5b5a80c1877568` | `09ef0f57afa367cdab316d15800b5a10c36638b6`, Kilom691 2011-08-26 (better svg, with transparent background) |
| `tzolkin-chikchan.svg` | `ed5b7dadee95f9b9bc34e2b516034923cddd896a` | 2008-11-23, `5c65c22af1265feee0d45e163ee777213e8b66ed` | `3cd53ec74c9fc2ae2346e5687a69e0434a2cf06e`, Kilom691 2011-02-05 (better svg) |
| `tzolkin-kimi.svg` | `d7f3d9b14fc6d1797483a540b505feb1bf934515` | 2008-11-23, `13274f4f7cbc6a764c1a12dc4f93e3967f051518` | `871dcdf3abdd33036bd0dd295679e7f7f09851af`, Vanisaac 2022-12-18 (Removing Invalid SVG elements) |
| `tzolkin-manik.svg` | `ca203dbc5765e6261113f9c2b7f5bd764a9990c9` | 2008-11-23, `7b87eb4ecd20e53ceecccc043e32cb78b6f7e6f0` | `26579440945b6df834bafb6107be62fdf8b4ed01`, Vanisaac 2022-12-18 (Removing Invalid SVG elements) |
| `tzolkin-lamat.svg` | `9510f36beafbbe8ec5cac0b39fb098d8aec22005` | 2008-11-23, `d86c5b02038f992e6f98db364848f970d7ffa032` | `862085e38441c8e638c1903d6d68f109c7aa67cb`, Kilom691 2011-02-11 (better svg) |
| `tzolkin-muluk.svg` | `c4aa36c3695f7abcc143c121e0a9635a1fafc0e4` | 2008-11-23, `62781c7cb05f2a6b230901ef4f55b9252d08900b` | `b37c97eff1a7b4f678f997846d31bcdabbf2f20d`, Kilom691 2011-01-26 (better svg) |
| `tzolkin-ok.svg` | `353bf672fe6df5dbfcf5109940e24d3db8097b46` | 2008-11-23, `25c0e7d6ae79134dda9c0c19bcdfd9388eb88876` | `686cf5511c086a55289f17cfc14a5b585e4dd5c6`, Vanisaac 2022-12-18 (Removing Invalid SVG elements) |
| `tzolkin-chuwen.svg` | `cdccf7c208eb5b49b1617590a37509699de8127b` | 2008-11-23, `a6769308339f1b6ca4e7d382e8033ac7789c05be` | `a36c92d974821f5ed44f318317b119fa91cd6183`, Kilom691 2011-02-28 (better svg) |
| `tzolkin-eb.svg` | `d77e69f37253e4983df81e66682e858a380ca44f` | 2008-11-23, `bf1e06e58531d7729568a9de284958ed652c8ac2` | `1f98e749ae2be6258f41877181e5ca41ba981993`, Vanisaac 2022-12-18 (Removing Invalid SVG elements) |
| `tzolkin-ben.svg` | `615d711fbf02c85df39b5bc58c5d4e581718f771` | 2008-11-23, `73c99bd52061b966e5aad7652464cfe6d66b7d4c` | `0ec0efd050a97e96f5c21333d3da8d9df5a37c4d`, Kilom691 2021-06-26 (smoother look) |
| `tzolkin-ix.svg` | `35ee6c10bc0c93b5e2065c139076219818f2001f` | 2008-11-23, `e1d983b06c867a38fbd0b3c71b5931cfb75e22ed` | `4f13e388e96fe10b7a7c807c5307a9c6f3fce2c6`, Kilom691 2011-08-26 (better svg, with transparent background) |
| `tzolkin-men.svg` | `8a636b305110044f37abed0854c7346c33976ea5` | 2008-11-23, `cf2a1f68a7039bc5b95b2b170b82dfd72fa0d475` | `9ec4463c8c3c4d550bc72a9abaed2ac0b3b0c099`, Vanisaac 2022-12-18 (Removing Invalid SVG elements) |
| `tzolkin-kib.svg` | `ffdfd0f6fb5ea6ce64b589c9f48fd4f6ac996548` | 2008-11-23, `ce4439d05ea0c09762256ac3552b93a2541b0634` | `99bb25492446d7e2d7f7e9a50c8a9e7fdec99e54`, Vanisaac 2022-12-18 (Removing Invalid SVG elements) |
| `tzolkin-kaban.svg` | `8b42c5574b1b4aee2d5ec5cffe899fb290deefd0` | 2008-11-23, `a0e1c335303c5f56eecdd10563b692afe21ddbaf` | `84e2e9b2506f8122c1ba29ac11f2a6bc8bb79148`, Vanisaac 2022-12-18 (Preserve white BG) |
| `tzolkin-etznab.svg` | `874cf6ce25b27f285057b8e56096285157f5eb14` | 2008-11-23, `9a967b228c6380059812b9a98ca50533e630930f` | `7ee73a05de104317c12aeb3de38f283b4bc401ef`, Kilom691 2021-06-26 (smoother look) |
| `tzolkin-kawak.svg` | `c35244f13654a4349539f44dc520b8f1ea7b646b` | 2008-11-23, `0f596a109258cb1b0a7ac2089748eada4b27a700` | `5dbedddd87f9b839f9637e127f2457272691fd89`, Vanisaac 2022-12-18 (Preserve white BG) |
| `tzolkin-ajaw.svg` | `64788e18d9486400b3edd83b3c21967b6efc17d2` | 2008-11-23, `8bea67955f1fb87c75e453004e07ef6f67870a7c` | `d39b5bf830022bffbc6b4b7f25c783c62d9c42b1`, Kilom691 2011-11-20 (round face) |

## Not used

- The glyph images of mayankin.com: all rights reserved, never bundled (see `docs/GLYPH-SETS.md`).
- The Commons family `MAYA-g-log-cal-D01` to `D20` (Bluebalam, `CC BY-SA 4.0`; `CC BY 2.5` for Ok): share-alike, and the public-domain family above covers all twenty signs.
