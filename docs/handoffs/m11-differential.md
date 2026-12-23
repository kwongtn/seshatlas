# M11.5 differential smoke: the same session on SQLite and on PostgreSQL

Track T4-D1, 2026-12-10. Script: `scripts/differential-smoke.mjs`. Notes of the author: `m11-notes/t4-D1.md`. Plan: `docs/ideas/m11-postgres.md` 6.4 and M11.5.

The portable `server-pg` test project can hide a gap (it had two stand-in search tables, so "saving a reading answers 500 on a real PostgreSQL
database" was found only by the Docker smoke). This script starts **one image twice**, once on SQLite and once on PostgreSQL 19 with nothing
stood in, drives the same 40 HTTP requests against both, normalises what differs by design, and prints one row per request: `same`, `known`
(a difference that ADR-0140 explains, with the reference) or `DIFFERENT`. Exit code 1 when any row is `DIFFERENT`.

## Run it

An image, not `tsx apps/server/src/main.ts`: other tracks edit the shared working tree while a run is on, so a source run would test their
half-finished files, and the image is what ships. Build it from the tree you mean to test (API only is enough: `WITH_WEB=0` skips the web build):

```
docker build -f deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:m11-d1 .
node scripts/differential-smoke.mjs --image seshatlas:m11-d1
docker rmi seshatlas:m11-d1
```

To test a commit while the working tree is moving, build from an extract of it (the baseline below was made so):

```
mkdir <empty dir> && git archive <commit> | tar -x -C <empty dir>
docker build -f <empty dir>/deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:m11-d1 <empty dir>
```

| Flag | Meaning |
|---|---|
| `--image <tag>` | the image to boot twice (default `seshatlas:latest`) |
| `--port <n>` | the SQLite app (default 18801); the second app is `n + 1`; the containers are named `seshatlas-m11-d1-<n>-*` |
| `--pg-port <n>` | the port PostgreSQL is published on, 127.0.0.1 only (default 55463), for a look with `psql` while it runs |
| `--control` | both apps on SQLite and no PostgreSQL: **nothing may differ**; it is the proof that the normalisation has no false positive |
| `--show 5,11` | also print the normalised answer of those steps, both sides (what the rows were compared on) |
| `--self-check` | no Docker: the normaliser and the known-difference rules on small cases (35 assertions) |

It needs `docker` on the `kiri` context, the `postgres:19` image, and it removes its containers, volumes and network (and the temporary secrets)
when it ends, also after a failure; it starts by removing the leftovers of a killed run of the same port. A run takes 15 to 30 seconds.
It reads nothing from the repository and the image's secrets are throwaway values on 127.0.0.1, as in the other `docker-*-smoke.mjs` scripts.

## The session (40 requests)

Setup and a settings write; a tarot reading with three cards and tags; an I Ching cast; an interpretation typed and one pasted with an author;
the list with and without a text filter (`lighthouse`, `cafe`, two Han characters, `strasse`, a single `É`) and the global search; the tag
list; a core-field edit (revision 2); a second reading that is trashed, listed in the trash, restored, trashed again, purged and then looked
for (404, no search hit); two entities (a person with aliases, a project), a link, a story, the entity page, the entity list with and without
a text filter (`emile`, one Han character); a reading whose querent and mentions are those entities, found through an alias; the statistics;
the mirror export; a login; the session list. Every reading has an `occurred_at` of its own and no two names tie, so no order falls back to
the random bits of a UUIDv7. A step that needs an id the backend never got (its reading was refused) is not run there and is `DIFFERENT`
("not run: needs r1 ...").

## What it normalises

| What | How |
|---|---|
| ids | an id the script captured keeps its name (`r1`, `e1`, `i2`, `user`); any other UUID is `<id>`; also inside strings (URLs, paths); a 32-hex session id is `<sid>` |
| timestamps | one the script sent stays as it is (so `occurred_at` is compared exactly); every other one keeps its shape only (digits become `d`, `dddd-dd-ddTdd:dd:dd.ddd+dd:dd`), so a different format still shows |
| tokens | `csrf_token` is `<csrf>`, `next_cursor` and `cursor` are `<cursor>` (null stays null); cookies are compared by name and attributes, never by value or date |
| key order | keys are sorted; arrays keep their order |
| what is compared | the status, the body, the `Set-Cookie` shape; not the other headers |

Not hidden by it: a different number, a different string, a missing key, a different order of an array, a different date format.

## Verdicts and the known differences

A status code is never by design. A step names at most one rule (`known:` in the script); a rule applies only when both answers are 200 and
**everything outside the matching rows is equal** (for `GET /api/search` that includes the cards and the tags). Outside its rule, a
difference is `DIFFERENT`. A rule that finds nothing to excuse is reported as plain `same`.

| Rule | Reference | What it allows | Steps |
|---|---|---|---|
| `fold` | ADR-0140 decision 9 (a) and (b) | PostgreSQL may find **more** rows (ß = ss, accents and case in 1-2 character tokens); every row SQLite finds must be found, in the same order; the rows both find are equal except their `snippet` | `cafe`, `strasse`, `É`, `emile` |
| `order` | ADR-0140 decisions 7 and 9 | the same rows, all equal including their snippet, in any order (bm25 against the score over the folded text) | the global search (relevance) |

The text of ADR-0140 decision 8 and decision 10 of `m11-status.md` (snippets on the shared fold on both backends) means the snippet
allowance should turn into "equal" once M11.2 lands; until then it covers a hit found only through the fold. What a rule does not cover is
listed as `DIFFERENT` on purpose: the classes of ADR-0140 that go the other way (FTS5-only: a lone accent, a zero-width space, カ against a
decomposed ガ) are not in the corpus. To add a known difference add a rule to `KNOWN` and name it in a step; do not widen a rule.

## Today's result (2026-12-10, image of `aba83ac5`, the tree before Tier 4)

```
 #  request                                                           sqlite                postgres              result
 1  GET /api/session (before login)                                   200                   200                   same
 2  POST /api/setup                                                   201                   201                   same
 3  GET /api/settings                                                 200                   200                   same
 4  PUT /api/settings                                                 200                   200                   same
 5  POST /api/readings: tarot, three cards, tags                      201                   500 INTERNAL          DIFFERENT  status 201 against 500
 6  GET /api/readings/:id                                             200                   not run               DIFFERENT  not run: needs r1, which postgres never got
 7  POST /api/readings: I Ching cast                                  201                   500 INTERNAL          DIFFERENT  status 201 against 500
 8  POST /api/readings/:id/interpretations: manual                    201                   not run               DIFFERENT  not run: needs r1, which postgres never got
 9  POST /api/readings/:id/interpretations: pasted, with an author    201                   not run               DIFFERENT  not run: needs r2, which postgres never got
10  GET /api/readings (the list)                                      200                   200                   DIFFERENT  $.items[0]: {"cards":[],"cast":{"lines":[7,7,7,7,7,7],"technique":"three-coin"},"c against (absent)
11  GET /api/readings?q=lighthouse                                    200                   500 INTERNAL          DIFFERENT  status 200 against 500
12  GET /api/readings?q=cafe (accent)                                 200                   500 INTERNAL          DIFFERENT  status 200 against 500
13  GET /api/readings?q=灯塔 (two Han characters)                       200                   500 INTERNAL          DIFFERENT  status 200 against 500
14  GET /api/readings?q=strasse (ß = ss)                              200                   500 INTERNAL          DIFFERENT  status 200 against 500
15  GET /api/readings?q=É (one character)                             200                   500 INTERNAL          DIFFERENT  status 200 against 500
16  GET /api/search?q=lighthouse (relevance)                          200                   500 INTERNAL          DIFFERENT  status 200 against 500
17  GET /api/tags                                                     200                   200                   DIFFERENT  $[0]: {"color":null,"count":2,"description":null,"name":"work"} against (absent)
18  PATCH /api/readings/:id (a core field: revision 2)                200                   not run               DIFFERENT  not run: needs r1, which postgres never got
19  POST /api/readings: a second tarot reading                        201                   500 INTERNAL          DIFFERENT  status 201 against 500
20  DELETE /api/readings/:id (trash)                                  200                   not run               DIFFERENT  not run: needs r3, which postgres never got
21  GET /api/readings?deleted=only (the trash)                        200                   200                   DIFFERENT  $.items[0]: {"cards":[{"card_ref":"rws-1909/cups-06","name":"Six of Cups","orienta against (absent)
22  POST /api/readings/:id/restore                                    200                   not run               DIFFERENT  not run: needs r3, which postgres never got
23  DELETE /api/readings/:id (trash again)                            200                   not run               DIFFERENT  not run: needs r3, which postgres never got
24  POST /api/readings/:id/purge                                      200                   not run               DIFFERENT  not run: needs r3, which postgres never got
25  GET /api/readings/:id (purged)                                    404 NOT_FOUND         not run               DIFFERENT  not run: needs r3, which postgres never got
26  GET /api/readings?q=durian (purged: no hit)                       200                   500 INTERNAL          DIFFERENT  status 200 against 500
27  POST /api/entities: a person with aliases                         201                   500 INTERNAL          DIFFERENT  status 201 against 500
28  POST /api/entities: a project                                     201                   500 INTERNAL          DIFFERENT  status 201 against 500
29  PUT /api/entities/:id/links                                       200                   not run               DIFFERENT  not run: needs e1, which postgres never got
30  POST /api/entities/:id/stories                                    201                   not run               DIFFERENT  not run: needs e1, which postgres never got
31  GET /api/entities/:id (the page)                                  200                   not run               DIFFERENT  not run: needs e1, which postgres never got
32  GET /api/entities (the list)                                      200                   200                   DIFFERENT  $.items[0]: {"aliases":["LP"],"consent_status":"not_required","created_at":"dddd-d against (absent)
33  GET /api/entities?q=emile (accent)                                200                   500 INTERNAL          DIFFERENT  status 200 against 500
34  GET /api/entities?q=张 (one Han character)                         200                   500 INTERNAL          DIFFERENT  status 200 against 500
35  POST /api/readings: querent and mentions are entities             201                   not run               DIFFERENT  not run: needs e1, which postgres never got
36  GET /api/readings?q=mille (an alias)                              200                   500 INTERNAL          DIFFERENT  status 200 against 500
37  GET /api/stats                                                    200                   200                   DIFFERENT  $.card_frequency.groups[0]: {"cards":[{"card_refs":["rws-1909/cups-07"],"count":1,"expected":0.076 against (absent)
38  POST /api/mirror/export                                           200                   200                   DIFFERENT  $.counts.entities: 2 against 0
39  POST /api/login                                                   200                   200                   same
40  GET /api/sessions                                                 200                   200                   same

40 requests: 6 same, 0 known difference, 34 DIFFERENT
first DIFFERENT:
 5  POST /api/readings: tarot, three cards, tags                      201                   500 INTERNAL          DIFFERENT  status 201 against 500

search tables in the PostgreSQL database: (none)

errors in the log of postgres:
  3 x unhandled 42P01 POST /api/readings
  5 x unhandled 42601 GET /api/readings
  2 x unhandled 42P01 GET /api/readings
  1 x unhandled 42601 GET /api/search
  2 x unhandled 42P01 POST /api/entities
  1 x unhandled 42601 GET /api/entities
  1 x unhandled 42P01 GET /api/entities
```

How to read it. The harness sees the gap: the first save of a reading answers 500, the database holds no search table, and the server's own
log names the cause: `42P01` (undefined table) on the three reading saves and the two entity saves, `42601` (syntax error: the FTS5 `MATCH`)
on the seven searches with a token of three characters or more (five of the reading list, the global search, one of the entity list), and
`42P01` again on the three searches with a one- or two-character token (two of the reading list, one of the entity list), which read the
table with `LIKE`. The server logs the SQLSTATE and the route, never the table or the statement (the `err` serializer keeps
the person's text out of the log), so the line "search tables in the PostgreSQL database" asks the catalog. What is `same` is what needs no
search table: the first account, the settings, the login and the session list. The 34 `DIFFERENT` rows are of three kinds: 15 answered 500 (the 5 saves of a reading or an
entity, and the 10 text searches); 13 could not run because the reading or entity they need was never saved; 6 compare a list, the tags,
the statistics or the mirror counts that are empty on PostgreSQL because nothing was saved. Fixing the search tables (S1) should turn
nearly all of them into `same`.

After S1, expected (a prediction to check, not a result): `strasse` and `É` come back `known` (`PostgreSQL finds 1 more row`, `2 more rows`),
`cafe` is `same` or a `known` snippet difference, the global search is `same` or `known` by order, everything else `same`. Anything else is
a finding: look at it with `--show <step>`.

## Proofs that the harness is right

- `--self-check`: 35 assertions on the normaliser (an id by name, an id inside a URL, a sent timestamp, a masked shape, tokens, key order) and
  on the rules (PostgreSQL finds more: `known`; finds fewer: `DIFFERENT`; other order under `fold`: `DIFFERENT`; same rows in another order
  under `order`: `known`; one more row under `order`: `DIFFERENT`; a snippet may differ under `fold`, not under `order`; another field of a
  row: `DIFFERENT`; a difference outside the rows: `DIFFERENT`; a 500 against a 200 on a search step: `DIFFERENT`; a step not run, a wrong
  expected status, a different cookie: `DIFFERENT`).
  Eleven mutations of a scratch copy (a rule check removed, the order check, the snippet allowance, the status check, the check outside
  the rows, the id mask inside strings, the timestamp mask, the sent-timestamp exemption, the key sort, the session id mask, the csrf mask)
  are each caught by the self-check; two of them survived the first version of it and led to two assertions on the note's text.
- `--control` (both apps on SQLite): **40 same, 0 known, 0 DIFFERENT**, in each of the four runs that completed (a fifth never got past the boot wait on a machine at load average 71: the wait is four minutes now). This is the
  only evidence that the normalisation has no false positive in the steps PostgreSQL does not reach yet.
- Mutations of a copy of the script, both apps on SQLite: a setting that differs by one is `DIFFERENT` at the write; a question that differs
  by a digit is `DIFFERENT` at the save and in the trash list; a word that only one app has makes the `strasse` search `known`
  ("finds 1 more row", with its ADR) and the relevance search `DIFFERENT` (the `order` rule does not excuse an extra row).

## Not covered

The web UI (the Playwright smoke on PostgreSQL is another M11.5 item), attachments and photos, the MCP and OAuth endpoints, backups (`seshatctl
backup` and the nightly one answer `backup.failed` on PostgreSQL until M11.3), concurrency (one request at a time), a restart or an outage
(`scripts/docker-pg-smoke.mjs`), a database with a lot of rows (the 10,000-reading bar of M11.2 is the perf test), TLS and roles. The corpus
holds none of the FTS5-only classes of ADR-0140 decision 9. `--self-check` is not wired into `pnpm check` (the script is not a test file);
a wrapper test that runs `node scripts/differential-smoke.mjs --self-check` would do it.
