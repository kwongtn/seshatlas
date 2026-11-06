# ADR-0042: M5 independent review: fixes and the decisions inside them

Status: accepted, 2026-11-05. Findings L1 to L13 in `docs/security-review.md` ("M5 independent review"). Nothing here changes a
product rule or reverses an owner decision; it tightens what ADR-0037, 0039 and 0041 left open.

## Decisions

1. **Which method pack serves a method.** `methodDataFor(app, method)` (facts, bundles, search text, the reading view) takes the
   enabled pack whose id is the method (`iching`, its newest version: a replacement of the built-in installs exactly that), and
   only without one another pack with that adapter, the first by id. ADR-0039 said "the newest enabled pack whose adapter equals the
   method"; the code took the first by pack id, so an imported pack with an id sorting before `iching` (no conflict is reported for a
   different id) silently relabelled every cast while the web, which asks `GET /api/methods/iching/data`, still showed the
   built-in names. A pack that wants to take over says so by taking the id, which needs the explicit "replace" choice (ADR-0024).
2. **The loader checks the I Ching tables.** `ichingDataProblems` (`core/src/methods/iching-data.ts`, no imports) runs in
   `checkMethod` for `adapter: iching` and reports as `SCHEMA` (no new pack issue code, so the README table is unchanged):
   a hexagram table must have 64 rows, integer numbers 1 to 64 once each, six 0/1 `lines` once each, and the lines must be the ones
   King Wen puts at that number (a compact table derived independently of the packs; the built-in pack agrees on all 64). Names are
   a string or a table of strings (at most 200 characters), texts at most 2000, `lines_zh` six strings, the trigram names a row
   gives must be the ones its lines make, and no key anywhere may be `__proto__`, `constructor` or `prototype`. A pack with no
   hexagram table is still fine (names are then unavailable, `HEXAGRAM_TABLE_MISSING`), and a trigram table may be partial (the
   `iching-mini` fixture). The adapter keeps reading leniently: the loader is the gate, the adapter the second line.
3. **`mergeMethodData` and deck lookups use own properties only.** A data file with a top-level `constructor` array made the merge
   throw (every cast reading then answered 500); a `card_ref` whose deck id is `constructor` threw in the adapters (a mirror import,
   which does not run the write checks, can store one). Both are plain data now.
4. **Pack text in `## Method facts` cannot forge a heading.** The adapter text goes through `noHeadings` like every other
   inserted text (hexagram, trigram and card names and the classical line texts are pack text; a third-party pack is not trusted
   with the structure of a bundle). Output of the built-in packs is unchanged.
5. **The template engine is linear.** `renderTemplate` and `composePrompt` track used and missing names in Sets (a template of
   20 000 different names cost `n²`: 71 s for 100 blocks of 20 000 characters on the single server thread), entity names are
   indexed once per entity list, and the total text of all blocks of one template is capped at `MAX_OUTPUT_CHARS` (1 000 000), as one
   block already was. Output is unchanged for every template under those sizes.
6. **A cast note is at most 2000 characters** (`CAST_NOTE`; the entry form allows 500). It travels in every row of the reading list.
7. **Purging a person scrubs `cast.note`** in the reading and in its revision snapshots when the person asks for the text scrub
   (owner decision 8), like the question and the card notes.
8. **The personal prompt pack cannot lock up.** Trashed rows count toward the 300 blocks and 300 template rows (the stored document
   must fit its schema), and there is no "empty trash" screen. When the pack is full, creating a block or a template version drops
   the oldest trashed rows first; only a pack full of live rows refuses. An undo is therefore possible until room is needed.
9. **A mirror cannot carry a bigger personal prompt pack than the API allows.** `personal_prompts.doc` is refused over
   `PersonalLimits.doc_bytes` (a block may hold many locales, so each field within its limit still adds up).
10. **`get_card` by canonical key** looks at enabled, newest decks only. A disabled deck or an older version used to answer the
    search first and make the live deck look missing.
11. **P1 guard.** The tripwire also flags an alias of `Math` or `crypto`, `const { random } = Math`, any `.random(`, `uuid` and
    `nanoid` imports outside `ids.ts`, a clock used with `%`, a call split over two lines, and `.html` files. It is still a
    tripwire: the cases it cannot see are listed in the review.
12. **zh-CN.** The Lenormand "significator" strings used 所问之人牌 while the wizard (and the handoff) use 代表牌; the composer's
    "Duplicate" was 复制, the same word as "Copy" on the same screen (now 创建副本). Nothing the handoffs flag for owner review was
    reworded.

## Not changed (owner may decide)

- `prompt_ref.template_id@version` names a template version; a block is shared by every version that lists it, so editing a block
  changes what an old version produces from then on (ADR-0041 decision 3). The export record's `bundle_hash` is the exact
  identity of what was sent. Pinning block text per version (a hash of each block in `prompt_ref`) would need a schema change.
- `ReadingSummary.cast` carries the note in list rows (owner session and offline cache only; no connected-app path returns it).
