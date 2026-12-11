# T4-DOCS notes: making the M11 documents true after Tier 4

Track DOCS (Sonnet 5.5 with the advisor). Brief: `briefs/T4-docs.md` (with its additions of 2026-12-12). Started 2026-12-12 on branch `m11-t4`
(HEAD da709af2). PART 1 is everything that does not describe `db export|import|verify|migrate`, `backup` on PostgreSQL or the outage
answers; PART 2 waits for C1 and H2 and for main's message.

Every claim written into a document was read at HEAD (`git grep ... HEAD -- <path>`, `git show HEAD:<path>`), not in the working tree,
because C1 and H2 had uncommitted edits in `dbtool/`, `backup/`, `packages/cli`, `db/pg.ts`, `oauth/` and `mcp/`. Where a fact sits in a file
that C1 or H2 are still changing, the text points to the document or ADR instead of describing the behaviour, and the line is listed under
"Check after C1 and H2" below.

## What I changed, per file (PART 1)

### Group C: the stale lines (one commit)
- `docs/OPEN-QUESTIONS.md`: a dated update under the M11 heading; questions 2 and 3 carry their answers (PostgreSQL 19 only, ADR-0142 and
  decision 31a; purge option (a), status decision 2, built as `REPACK`, ADR-0157). Questions 4 to 8 are said to have gone ahead by default
  (status decision 3). The history of the question text is untouched.
- `docs/IMPLEMENTATION.md`: the M11 row says built (2026-12-09 to 2026-12-12), verification pending, not tried on the owner's own diary, and
  names what exists and where the open list is.
- `docs/DEPLOY.md`: line 6 keeps OrbStack as the runtime of that dated run and says kiri since 2026-12-09; the Recipe 1 sentence names kiri
  (no URL: I know of none) and points to POSTGRES.md; the serverless paragraph no longer says "planned but not built"; two one-line
  pointers (Backups, Deleting an account) say that PostgreSQL storage differs.
- `docs/ideas/m11-postgres.md`: one dated banner at the top, listing what later decisions replaced. The plan text is untouched.
