# ADR-0008: Full-text search tokenization

Status: accepted, 2026-11-01 (server agent)

SPEC §8.5/§14.2 ask for FTS5 with the `trigram` tokenizer and a `unicode61` fallback for short queries.

- One FTS5 table, `readings_fts(question, context_notes, tags, cards, interpretations)`, tokenizer
  `trigram remove_diacritics 1`, rowid = `readings.seq` (an INTEGER PRIMARY KEY, which VACUUM preserves; the UUID
  stays the public id). `cards` holds the drawn cards' names in every locale of their deck plus card refs and
  canonical keys; `interpretations` holds accepted, non-deleted bodies only (P10). Every write path rewrites the row.
- **Deviation:** short tokens (1 or 2 code points) use `LIKE '%tok%'` on the same table instead of a second
  `unicode61` index. `unicode61` does not split CJK text into words, so a two-character Chinese query such as
  "塔罗" would not match inside a sentence; `LIKE` does, and on one row per reading it stays well inside the
  latency target.
- The `MATCH` expression is built only from whitespace-split tokens, each wrapped in double quotes with inner quotes
  doubled and joined with `AND`, so `"`, `*`, `NEAR`, `OR`, `-` and `col:` in user text are literals. `LIKE`
  patterns escape `%`, `_` and `\`. At most 16 tokens.
- Snippets are computed in JS from the stored fields, as plain text with UTF-16 highlight offsets (never HTML).
- Card hits in global search are matched in memory over installed decks (names in all locales, keys, canonical).
