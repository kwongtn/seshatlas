# ADR-0005: Built-in packs (sources, pins and deviations)

Status: accepted, 2026-11-01

`packages/packs` holds the RWS 1909 deck, the SPEC 7.9 spreads and the default prompt pack as committed files, written by
`scripts/generate-packs` (SPEC 7.10 items 1, 6, 7). Lenormand, runes, playing cards and I Ching are deferred.

## Sources and pins

- **English meanings:** Tarotoo Tarot Card Meanings dataset, tag `v2.0.1`, commit `83202267973950eb5bf034f144b9405db9cb1e7e`,
  MIT. The build checks the pinned SHA-256 of `LICENSE` and `data/cards.json` and the MIT wording, and fails if either changes.
  Its README says the text was first generated with AI and then edited by Tarotoo; `ATTRIBUTION.md` says so too.
- **Images:** Wikimedia Commons, "Rider-Waite tarot deck (Roses & Lilies)": 78 scans of an original 1909 deck, each tagged
  `{{PD-old-70-expired}}`. URL, SHA-1, size and upload date are pinned in `scripts/generate-packs/sources.lock.json`.
- **Rejected:** the `metabismuth/tarot-json` release scans that SPEC 7.10 suggests. Every card we inspected (seven, across the
  majors and all four suits) carries "(c) 1971 U.S. Games" on its edge, so the set is the 1971 recolouring, not public domain.
- Names and Golden Dawn correspondences are fixed tables in the generator (Book T, cross-checked against Book T's own
  tables and, for the decans, against Tarotoo). zh-CN names follow the SPEC anchors and the Chinese Wikipedia list.

## Deviations from SPEC

- **Licence:** `CC0-1.0 AND MIT` instead of `CC0-1.0`, because the English meanings are MIT and the notice must travel with
  the pack. One line in `deck.ts` to change if the owner disagrees.
- **Images:** WebP, so `images.pattern` is `{key}.webp` and the back is `images/back.webp` (SPEC excerpt: `.jpg`). Faces are
  cropped to the printed frame (after levelling by up to 1 degree), scaled to 346 x 600 and stripped of metadata; 4.6 MB in
  all. The back is an original geometric pattern drawn from trigonometry.
- **Spread layout on disk:** `spreads/<id>/spread.yaml`, one pack directory per spread (SPEC 6.1 requires a manifest named
  by kind at the pack root; the 7.9 file names are `<id>.yaml`).
- **Review flags:** `needs_owner_review: true` is a field of the spread schema (A.5), so `horseshoe-7` and `cross-6` carry it
  in their manifests, with a YAML comment; no separate `review-flags.json`. The UI reads the field.
  *Superseded 2026-11-05 (ADR-0053): the owner confirmed both spreads; the flag and the UI note are gone, the schema field stays.*
- **`celtic-cross-10`:** coordinates are verbatim, but at the default card width (0.12) the four staff cards overlap and the
  top and bottom ones leave the layout. Every position gets `w: 0.095`, which `geometry.ts` verifies.
- **`grand-tableau-8x4-4`:** SPEC 7.9 describes it in prose. It is a 4 x 8 grid (32 generated positions) plus four explicit
  positions `r5c3..r5c6` (orders and houses 33 to 36) that lie beyond the grid. The engine's `expandSpread` already appends
  such positions (36 in all), and `packs.test.ts` asserts it.
- **Prompt pack:** context blocks carry only a `toggle` (as in SPEC 6.7). Output blocks end "exactly as specified below" because
  the bundle renderer appends the trailer request after them (Appendix B).

## Known gaps

- `meanings/zh-CN.yaml` has no card entries: the Tarotoo texts are not machine-translated (SPEC 7.10), so the locale
  chain falls back to English. The owner can fill it through an overlay.
- Court cards and aces carry only the suit's element; the Golden Dawn court attributions use other court titles.
- Owner decision (2026-11-01): Page is 侍从 and The Hermit is 隐士 (the SPEC 7.1 example still shows 侍者; SPEC is not edited).
- WebP bytes depend on the `sharp`/libvips version; the YAML does not.
