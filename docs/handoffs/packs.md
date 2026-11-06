# Handoff: built-in packs (packages/packs)

For the engine, server, web and LLM-core agents. Decisions are in `docs/adr/0005-builtin-packs.md`.

## Engine (`packages/core`)

- Every built-in pack passes `validatePack()` with zero errors and zero warnings (checked in `packages/packs/packs.test.ts`).
- **`grand-tableau-8x4-4`** declares `layout: { type: grid, cols: 8, rows: 4 }` and four explicit positions `r5c3..r5c6` with
  `order` 33 to 36 and `house` 33 to 36 (a fifth, partial row). `expandSpread` already yields 36 positions with houses 1 to 36;
  `packs.test.ts` asserts it, so keep that behaviour.
- `deck.license.spdx` is the SPDX expression `CC0-1.0 AND MIT`; do not treat it as an unknown id.
- `deck.yaml` has no per-card `number` for minors and `rank` is a string (`"01"`, `queen`), as in SPEC 7.1.

## Server (`apps/server`)

- Built-in packs are on disk: import `decksDir`, `spreadsDir`, `promptsDir` from `@seshatlas/packs` (Node only; each holds one
  sub-directory per pack: `decks/rws-1909`, `spreads/<id>`, `prompts/default-prompts`). The module resolves paths from its own
  file with `import.meta.url`: keep the package external to the server bundle, or copy the three folders next to it.
- Card images are **WebP**, 346 x 600: `images/<card-key>.webp` and `images/back.webp` inside the deck (`images.pattern` is
  `{key}.webp`). Serve with `image/webp` and long-lived cache headers keyed by pack version.
- Install the built-ins through the normal pack path (`readPackDir` then validate then install), so they are pinned as
  `rws-1909@1.0.0`, `<spread-id>@<version>` and `default-prompts@1.0.0` like any other pack.

## Web (`apps/web`)

- `horseshoe-7` and `cross-6` no longer carry `needs_owner_review` (confirmed by the owner 2026-11-05, ADR-0053); the field stays in the spread schema but the UI shows no note.
- Free layouts: `x, y` are the card centre as fractions of the layout width and height; `aspect` is width / height; `w` is the card
  width as a fraction of the layout width (default 0.12); card height = `w * 600 / 346` layout widths. `rotation` is visual only. The
  crossing card (`rotation: 90`) sits on the same centre as its partner, which is the one intended overlap
  (`packages/packs/geometry.ts` has the same model and can render each spread to SVG).
- `lenormand-box-9`, `grand-tableau-*`: grid layouts; only the centre cell of the box has an explicit override.
  `lenormand-line` and `iching-cast` have no explicit positions (generated at save time, or no layout).
- zh-CN card meanings are empty on purpose; the fallback chain shows English. Show an empty-state hint pointing to personal overlays.

## LLM-core (`packages/core/src/prompts`, `bundle`)

- Prompt pack `default-prompts@1.0.0`. Context blocks carry only a `toggle` (`deck_meanings`, `spread_meanings`,
  `orientation_hints`, `querent`, `entities`, `history`, `astro`, `charts`); templates set their defaults.
- Output blocks end with "Then finish with the JSON trailer, exactly as specified below." They assume the renderer appends the
  trailer request after the output body, as in SPEC Appendix B.
- Guardrails mention trailer fields by name: `cards_referenced`, `questions_for_querent`, `flags` (`insufficient_context`,
  `sensitive_topic`, `needs_professional_referral`), prediction `confidence` and horizons.
- `method.ziwei-core` uses `{{ziwei.natal}}`, `{{ziwei.decadal}}`, `{{ziwei.yearly}}`, `{{ziwei.monthly}}`, `{{ziwei.daily}}`. No other
  block uses a variable.
