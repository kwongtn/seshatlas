# M11 proposal for SPEC.md and README.md: the PostgreSQL wording (track P1)

Status: proposal for the owner, 2026-12-10. **Nothing here is applied**; SPEC.md and README.md are untouched, and a round of edits
needs your word with the edits listed (AGENT-RULES). Each "Now says" text occurs once in its file (`grep -cF`); backticks of inline code
are left out of "Now says" and "Proposed", so put them back where the file has them. "Proposed" replaces the quote, "append" adds after
it. Tag: **[now]**, or **planned in the same milestone** and its track: S1 to S3 (search), C1 (`seshatctl db`), C2 (backup through the
dump), H1a (TLS, roles, `docs/POSTGRES.md`), H3 and H5 (purge dialog, table rewrite). Apply such a row after its track lands. The status
file expects you to see E7 (14.2), E10 (14.8), E2 and E12 (the M11 rows).

## 1. Proposed changes

| # | Where | Now says | Wrong or missing | Proposed |
|---|---|---|---|---|
| E1 [S1 to S3] | README 87, 92 | (a) `SQLite with Drizzle ORM and FTS5 search` (b) `Compose with Caddy for TLS, Kubernetes manifests` | (a) Reads as SQLite only. (b) The override is missing; the manifests are SQLite only (ADR-0142). | (a) `SQLite (default) with Drizzle ORM and FTS5 search; PostgreSQL 19 optional` (b) `Compose with Caddy for TLS, a Compose override for PostgreSQL, Kubernetes manifests (SQLite only)` |
| E2 [now] | README 134 | `**M11 Optional PostgreSQL:** planned, not built.` | Started 2026-12-09. Not "built" before your four-week soak; so far run only on local containers. | `**M11 Optional PostgreSQL:** in progress since 2026-12-09, so far tried only on local containers; PostgreSQL 19 is the only supported version (docs/POSTGRES.md).` |
| E3 [now] | README 145 | `Run exactly one instance, on a local disk.` | Only SQLite needs the local disk; `/data` still holds photos, packs and the mirror. | `Run exactly one instance. SQLite needs a local disk; with PostgreSQL the database can live elsewhere, but /data still holds the photos, packs and the mirror.` |
| E4 [S1 to S3, C1] | README after 145 and 159 | nothing | No pointer to the PostgreSQL guide. | Text A. |
| E5 [now] | SPEC 2869 | the second cell, `PostgreSQL behind the same Drizzle schema … (owner, 2026-11-06)` | Implies multi-user needs PostgreSQL (it runs on SQLite); says "planned"; the schema is a generated twin (ADR-0139). | `Optional PostgreSQL 19 is milestone M11, in progress since 2026-12-09: the same Drizzle code runs on a PostgreSQL schema generated from the SQLite one. SQLite stays the default; PostgreSQL 19 is the only supported version; a safe, maintained migration path in both directions is a standing requirement (owner, 2026-11-06). Multi-user does not need PostgreSQL.` |
| E6 [now] | SPEC 2880 | `(never a network file system, because SQLite WAL needs real locks); deploy/ has Compose with Caddy and Kubernetes manifests` | The volume rule is SQLite's; one instance still holds (a second server on one database is refused, ADR-0148). | `(with SQLite never a network file system, because WAL needs real locks; with PostgreSQL the database can live elsewhere, but /data still holds photos, packs and the mirror); deploy/ has Compose with Caddy, a PostgreSQL override and Kubernetes manifests (SQLite only)` |
| E7 [now] | SPEC 2894, 2898 | (a) `SQLite tables (one database file under SESHATLAS_DATA_DIR/db.sqlite):` (b) `JSON columns with generated columns for indexed fields` | (a) SQLite only. (b) Not built: JSON is text, and the portability rule (AGENT-RULES, ADR-0060) bans generated columns. | (a) `Tables (by default one SQLite file, SESHATLAS_DATA_DIR/db.sqlite; with PostgreSQL, the database that SESHATLAS_DATABASE_URL names):` (b) `JSON text columns parsed in TypeScript, without generated columns` |
| E8 [S1 to S3] | SPEC 2186, 2899 | (a) `Full-text search (SQLite FTS5)` (b) `with unicode61 fallback.` | FTS5 reads as required; PostgreSQL has none (ADR-0140). | (a) `Full-text search (SQLite FTS5; PostgreSQL: see 14.2)` (b) append: `On PostgreSQL the folded text goes into plain search tables with a trigram index and is matched by substring; the rows found and their order differ from FTS5 as ADR-0140 and ADR-0150 list.` |
| E9 [C2] | SPEC 2902 | `writes VACUUM INTO snapshot` | SQLite's; today `seshatctl backup` refuses on PostgreSQL and the nightly backup fails. | `writes a snapshot (VACUUM INTO on SQLite, the portable dump on PostgreSQL, because the app image has no pg_dump)` |
| E10 [now] | SPEC 2979 | `Database, attachments, packs, backups` | No database setting; with PostgreSQL the database is not in `/data`. | `Database (SQLite only), attachments, packs, backups`, and a new row after it (Text B). |
| E11 [H5, H3] | SPEC 2178 | `writes tombstones used by the mirror and future sync.` | SQLite's purge is forensic; on PostgreSQL deleted text can stay in the log, replicas and backups (your decision, 2026-12-09). | append: `On PostgreSQL it deletes the rows in one transaction, then rewrites the touched tables; the write-ahead log, replicas and backups can still hold the text, and the dialog says so. The retention purge of §13 is the same flow.` |
| E12 [now] | SPEC 3067, 3069 | the M11 row (three cells), the numbering note | Started 2026-12-09; the acceptance cell was left open and plan section 7 answers it. | Text C. |

## 2. New text

**Text A (E4), README.** A section between "Running it" and "Configuration", and one line in "Documentation" after the DEPLOY.md line:

```md
## Run with PostgreSQL

SQLite is the default and needs no setup. To keep the diary in PostgreSQL 19 instead (the only supported version), set `SESHATLAS_DATABASE_URL` and follow [docs/POSTGRES.md](docs/POSTGRES.md): setup, TLS and roles, backups, and moving an existing diary. Run one instance per database. Seshatlas never falls back to SQLite on its own.
```

```md
- [docs/POSTGRES.md](docs/POSTGRES.md): run it on PostgreSQL 19 instead of SQLite.
```

**Text B (E10), SPEC 14.8,** a row after `SESHATLAS_DATA_DIR`:

```md
| `SESHATLAS_DATABASE_URL` / `_FILE` | unset (the SQLite file in `SESHATLAS_DATA_DIR`) | PostgreSQL 19 instead of the SQLite file. Its companion settings (password, TLS, CA file, migration login, pool size) are in `apps/server/README.md` and `docs/POSTGRES.md` |
```

**Text C (E12), SPEC 16,** four replacements:
- `**M11 Optional PostgreSQL** (planned, not built)` becomes `**M11 Optional PostgreSQL** (in progress)`.
- `planned again on 2026-11-06. SQLite stays the default.` becomes `planned again on 2026-11-06, started on 2026-12-09. SQLite stays the default. PostgreSQL 19 is the only supported version.`
- `To be set with the owner; the plan's slices carry their own checks,` becomes `The suite passes on both backends; a SQLite to PostgreSQL to SQLite round trip leaves every table checksum equal; search p95 under 200 ms on 10,000 readings; log-leak and TLS fail-closed tests pass; an outage gives 503 with no partial write; four weeks of the owner's journal on PostgreSQL (plan section 7);`
- In the numbering note, after `On 2026-11-24 MM (more methods) was added as a plan; nothing of it is built.` append ` On 2026-12-09 the owner approved the M11 plan and M11 was started.`

## 3. What not to change

- **P1, P2, P7, P10, the "Never" lists, local-first.** Storage independent. M11 adds no draw, no prediction and no hosted service of ours: the PostgreSQL server is one you run or rent.
- **SQLite as the default.** The laptop path stays first in "Running it"; no PostgreSQL pitch.
- **P5, README principle 5, 14.3 (the mirror).** Database independent. `export mirror` runs on PostgreSQL today, but `import mirror` into a real PostgreSQL database needs the search tables (planned in the same milestone: S1 to S3), so do not write "holds today". "Single container" in P5 stays (question 4).
- **14.4, 14.6, accounts.** Whole-database encryption is left to the disk on both backends; the performance targets and the accounts (`SESHATLAS_MAX_USERS`, default 10) are the same on both.
- **PostgreSQL detail** (TLS modes, roles, locks, error codes, table names). Tier 4 still changes it; `docs/POSTGRES.md` (H1a) and the ADRs own it.
- **Stale, not mine.** README Status and later Roadmap rows look older than `docs/handoffs` (a separate catch-up); `docs/DEPLOY.md` line 150 and `apps/server/README.md` still say PostgreSQL is not built (the M11.5 docs sweep).

## 4. Questions for the owner (recommended answer first)

1. **When to apply?** After Tier 4 has landed and `corepack pnpm check` is green, as one round; earlier, `docs/POSTGRES.md` is still empty.
2. **Which edits do you authorise?** E1 to E12, applied exactly as drafted by one agent and logged in `spec-edit-log.md` and `readme-edit-log.md`.
3. **14.8: one row and a pointer, or every `SESHATLAS_DATABASE_*` variable?** One row (Text B): the companions and the TLS default are still moving; `apps/server/README.md` is the list the README names.
4. **P5 says "self-hostable in a single container"; PostgreSQL adds a second service. Change P5?** No: it describes the default, and the mirror rule holds on both once S1 to S3 land. Mention the extra service in 14.1 (E6) only.
5. **A README section, or one sentence in "Running it"?** The section (Text A): E2 and the Documentation line point to it.
6. **Make plan section 7's exit checks the M11 acceptance (E12), with 19 only and your four-week soak?** Yes: your approval of the plan on 2026-12-09 answers "To be set with the owner".
