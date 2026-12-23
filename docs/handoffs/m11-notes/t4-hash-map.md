# Tier 4: the commit hash map of the author rewrite (2026-12-12)

The owner decided on 2026-12-12 to rewrite the author and committer e-mail of four commits of the C2 track that carried the work address (the hook of that agent's shell refused the identity). It was done once, on the unlanded branch `m11-t4` in the scratch clone, with `git filter-branch --env-filter` (those four commits only; every tree is unchanged, the tree of HEAD is `01fb409f` before and after). All 184 commits above the base `7745fa28` got new hashes. Commit messages cannot be rewritten to cite the new ones: a hash in an old commit message is in the left column; the docs of the tree cite the right column.

| old | new | subject |
|---|---|---|
| `5ac65662` | `aba83ac5` | docs: Tier 4 briefs: the PostgreSQL search tables, seshatctl db, backup through the dump,  |
| `310807c9` | `3ce29e66` | docs: Tier 4 brief for the input rule (NUL and unpaired surrogates), after the owner's dec |
| `f489500d` | `82c5b7bd` | docs: Tier 4 briefs for the readings and entities sides of PostgreSQL search |
| `500bc838` | `116c1664` | docs: Tier 4 briefs for the purge rewrite on PostgreSQL (REPACK) and the CI and Playwright |
| `7208cb1c` | `ef737374` | docs: Tier 4 common brief: the ADR numbers of H4 and H5, more tracks than eight |
| `076ab272` | `f8646786` | docs: Tier 4 orchestrator log: the calls made while the tracks run |
| `f12e9aa1` | `8e40be49` | docs: POSTGRES.md, the operator guide: all the headings, for the tracks that fill them (M1 |
| `263ffcca` | `a2192eb3` | feat: the PostgreSQL search tables: readings_search, entities_search and pg_trgm in drizzl |
| `9f6aabce` | `3be5d035` | docs: the Docker smoke scripts name kiri, not OrbStack, as the runtime they need (comments |
| `2d470ac0` | `0db8363e` | test: the differential smoke: one image booted on SQLite and on PostgreSQL 19, the same 40 |
| `90a89541` | `860de9e7` | test: the differential smoke: two self-check assertions on the note's text, so that two mu |
| `cb9c45f7` | `10cebd4d` | docs: the differential smoke: how to run it, what it normalises, the known differences, an |
| `25b5425a` | `2c148b7c` | fix(server): the logger hides the HMAC key, the setup code and the migration login's passw |
| `01b7bd47` | `4158c0f8` | docs: proposal for the SPEC and README wording about PostgreSQL (M11) |
| `476dbbc4` | `de93734b` | docs: the differential smoke: the full 40-row table of today's result, the baseline to com |
| `6b00e6ae` | `9b21b404` | fix(server): mapPgError hands on a SyntaxError (a stored JSON text that will not parse) wi |
| `1cd17768` | `23fab483` | docs: the search wording of the SPEC and README proposal follows ADR-0150: no ranking clai |
| `f1c6cf92` | `4c94360b` | feat(dbtool): --clean, a copy that mends what PostgreSQL would refuse, on the copy only (M |
| `118f6c79` | `0fd19e8e` | test(e2e): a Playwright smoke on PostgreSQL: every server on a database of its own, a shor |
| `37668f0a` | `6850834a` | ci: check-pg runs the server-pg suite on PostgreSQL 19, e2e-pg runs the Playwright smoke o |
| `caf2f2e5` | `e419aa58` | feat(server): GET /api/settings/storage, where the diary is stored, for an administrator,  |
| `c8f05c5e` | `579c3e13` | test(server): the purge lists: which tables a purge of a reading, an entity, an account an |
| `2ac8f69b` | `ebd42df8` | feat: a third transaction lock, room, for SESHATLAS_MAX_USERS across two processes (M11.4) |
| `0cdefd95` | `524359d1` | test(e2e): the annotation of the two waiting pg-smoke tests is not of type fixme, which wo |
| `c3a74a12` | `2fceed0c` | feat: the room flows take the room lock: invitations, enabling an account, import --as (M1 |
| `d2135078` | `3204e996` | feat(web): the admin Settings Storage block, and what a delete leaves behind on PostgreSQL |
| `1c574e64` | `f1f4a31d` | test(server): what PostgreSQL itself says about a duplicate, a missing value, a bad cast a |
| `354dbacb` | `b5503b27` | feat(server): the PostgreSQL boot refuses a database that is not UTF8 or not in byte order |
| `c7003eb4` | `95a42a56` | feat: a backup on PostgreSQL is the portable dump of one read-only snapshot, with a manife |
| `cfec32bd` | `8dec291a` | docs: T4-E1 notes: what exactly of S1 was on the branch, and the final run (M11.5) |
| `e06f3a3d` | `243f5046` | fix: bootAccounts names legacy accounts under the setup lock, so two processes do not name |
| `54513a3f` | `6487c6ff` | feat: backup verify reads an archive against its manifest and proves a restore into a scra |
| `16f87f25` | `c9f576fe` | feat: the server library exports verifyBackup and renderVerdict for seshatctl backup verif |
| `11054095` | `e3938b76` | docs: T4-E1 notes: the list of commits (M11.5) |
| `95cdd1dd` | `e892307b` | feat(server): SESHATLAS_DATABASE_SSL is off, require or verify-full; a TLS mode never fall |
| `b8ac74fa` | `d4ffcecf` | feat: the search adapter on PostgreSQL: index, replace, drop and query readings_search and |
| `88710217` | `76a936a8` | feat(dbtool): the engine behind seshatctl db: ends, checks, backup first, the four command |
| `a62e303f` | `2e414dc3` | feat(core): wellFormedDeep, the walk of the input rule: every string and every key of a pa |
| `daa8144f` | `d0aa6dc9` | test(server): a driver error carrying the person's text, injected under a running server,  |
| `5a6e595d` | `25513bfa` | feat(server): the input rule at the request boundary: a JSON body and a multipart text are |
| `13be2415` | `ce4239d8` | docs: ADR-0150, the PostgreSQL search tables and adapter as built; m11-search-pg.md (how i |
| `b4a8416d` | `4e462635` | docs: Tier 4 briefs for the query side and the entities side of PostgreSQL search, after S |
| `8ebbe831` | `30898897` | feat: a problem code of its own for a COMMIT whose outcome is unknown, OUTCOME_UNKNOWN (M1 |
| `a42017d9` | `2d60e961` | feat(deploy): the bundled PostgreSQL runs the app as a role that cannot change the schema; |
| `2dd523ef` | `9aea0b9e` | docs: Tier 4 orchestrator log: stopped at the owner's word, what is committed and what is  |
| `4d8b3fa8` | `2c7563ff` | test: the write paths keep the search index in step on both backends: only live interpreta |
| `f91101ee` | `bb8353be` | docs: ADR-0150 and the S1 notes after the resume: pg_trgm checked on the official image on |
| `e77f67b6` | `dd6ff5ca` | test: the perf test runs on both backends through the Db facade: SESHATLAS_PERF=1 seeds 10 |
| `3d382ad6` | `4d76c045` | feat: a connection lost at COMMIT is outcome_unknown, answered 503 OUTCOME_UNKNOWN without |
| `9f77625c` | `f33bb831` | fix: a session revocation and its audit row are one transaction (M11.4) |
| `45533dcb` | `73b8cb88` | test: the one-person comparison masks the scratch database's name, and the admin routes ar |
| `aa1157a1` | `c82c137b` | fix: a consent text and an annotation change are written with their audit row in one trans |
| `b40c145c` | `980ba6b4` | feat(server): a snippet marks what the fold matched, on both backends: cafe marks Café, ss |
| `ccfb6900` | `21584332` | docs: ADR-0155, the room lock, account naming at boot, OUTCOME_UNKNOWN and the audit rows; |
| `9ebe8a75` | `681e1897` | docs: ADR-0155 and the H2 notes say what was not run red and which flows have no two-proce |
| `1f61fdb5` | `b1cce836` | feat(server): readings search on PostgreSQL ranks by searchScore, computed in TypeScript o |
| `2cf4eb7e` | `1068f8d2` | test: one helper reads the running backend's search tables, and the transfer dump covers b |
| `91f15de0` | `35c1de3a` | test: every path that writes an entity or a person reaches the search index on SQLite and  |
| `c6faaf29` | `2b45b563` | feat(server): the tag filter of global search folds with foldForSearch on both sides: café |
| `c4cba969` | `671a59e7` | feat(server): search_readings under redaction checks the words against the redacted text f |
| `c302d439` | `4f20818f` | test: the P10 test runs on PostgreSQL too, and a waiting item of a reading stays out of th |
| `5043215c` | `81686782` | test(server): T10 on PostgreSQL asserts the order is the account's own: the same with no o |
| `6e666abe` | `80d19255` | test(server): the index row of a reading is read from the index: written, kept through a t |
| `5741c5dc` | `420912ae` | test(server): the relevance perf test also times /api/search, the list plus the card hits  |
| `cba557bd` | `7ca62f89` | feat(core): extractTrailer cleans what the escapes of a trailer spell: the parsed value an |
| `586ad79d` | `3133fab1` | test: the bad-spelling case uses U+0001, since the input rule drops a U+0000 before the sp |
| `1be80e12` | `43d99274` | docs: S2 notes: readings search on PostgreSQL ranks in TypeScript, p95 under the bar on th |
| `688ff7f5` | `91c5b08d` | docs: T4-S3 notes: the entity side of search on PostgreSQL, what was proved, mutated and l |
| `ac2eac1a` | `0926e020` | docs: S2 notes: p50 and p95 per class of query with and without a filter, the load wording |
| `2661e7ff` | `9e8cbf90` | feat(server): the input rule also covers a path parameter and a query string, the feed tok |
| `95b0c5d9` | `3c2af12a` | feat(dbtool): the search index of the target is rebuilt by the app's rebuildSearch, and th |
| `2e57eeb5` | `25e1a5c2` | feat(server): the input rule on /mcp and /oauth: the JSON-RPC bytes, the forms, the Basic  |
| `b3064ba1` | `e8fd7f4b` | feat(web): OUTCOME_UNKNOWN has a sentence of its own, and a chart export whose record may  |
| `537e7bf7` | `1de4027b` | feat(cli): seshatctl db export, import, verify and migrate, in both directions (M11.3) |
| `a20a8119` | `08b69e36` | docs: T4-H3 notes: the Storage route and block, the purge wording on PostgreSQL, OUTCOME_U |
| `1a908033` | `ed3b0e8f` | docs: ADR-0156, the input rule: U+0000 and unpaired surrogates are cleaned where a person  |
| `c9759741` | `1ff6aaa6` | docs: H4 notes: the PostgreSQL red-before count is an upper bound (the mock also switched  |
| `4d3f94bb` | `10e6f0a9` | test(dbtool): the engine behind seshatctl db on SQLite folders and dumps: export, import,  |
| `d05ef405` | `b2350ae8` | fix: a backup that fails in an outage is BACKUP_FAILED even when the audit row of the fail |
| `5a86c54e` | `62417184` | feat(cli): seshatctl backup verify, and backup works on a PostgreSQL deployment, with test |
| `1dacf921` | `adea5534` | test(dbtool): seshatctl db on PostgreSQL 19: the backup first, the one-server lock, the ap |
| `0616bad5` | `f7d539a3` | feat(server): rewriteAfterPurge: a plain REPACK of the touched tables after a purge on Pos |
| `518dadf7` | `0ee663f2` | feat(server): every purge ends in the rewrite of the tables it touched on PostgreSQL: chec |
| `9ca4d07b` | `17537f6d` | docs: ADR-0152 and m11-backup.md: the dump of one read-only snapshot, the manifest, backup |
| `a6cc15e1` | `6aeffb76` | test(cli): the by-hand restore of a PostgreSQL archive: extract, copy the files, db import |
| `8e6046b6` | `8f649d5d` | docs: C2 notes: the test commit in the table, the four commits that carry the configured i |
| `c52f0081` | `5c986d98` | test(cli): seshatctl db as real processes, with the standing SQLite -> dump -> PostgreSQL  |
| `fb091422` | `490a8d90` | feat(dbtool): an import says when the dump held login sessions that were not loaded (M11.3 |
| `4aedf5a8` | `f6a45bcb` | feat(deploy): the runtime role has MAINTAIN, so the purge's REPACK can rewrite a table it  |
| `6b4cb67b` | `d3d085cb` | docs: POSTGRES.md: setup, secrets, TLS, roles and what is not supported (M11.4, ADR-0153) |
| `28c4d3b6` | `cb3465d3` | docs: T4-H1a notes: TLS modes, the roles, the compose override, the evidence and what was  |
| `4f9fd0ad` | `38fa3611` | feat(dbtool): a migration refuses a SQLite journal in a folder that a server last ran on P |
| `164841e7` | `69edea72` | docs: ADR-0151 seshatctl db, the CLI matrix rows and section 6, and the dbtool status afte |
| `9a9a7797` | `9c7f9f60` | docs: T4-C1 notes: seshatctl db, what was built, proved, found and left (M11.3) |
| `3f7a4119` | `5d401af0` | test: a runtime-only start cannot apply a pending migration and says which login to give;  |
| `56ef2215` | `5093bf36` | test(server): the purge rewrite through the real routes: a reading and an account searched |
| `7bb728a6` | `97f8d8ba` | test: an older or an empty PostgreSQL database is refused by the real binary, and the docs |
| `2c84891a` | `ff427a71` | docs: ADR-0157 purge on PostgreSQL (plain REPACK after the delete, the held-back path, MAI |
| `4df1bb0a` | `5b311dc1` | docs: T4-C1 notes: the PostgreSQL re-run command takes its URL from the clone root, where  |
| `395fbff4` | `e820c590` | feat(boot): a warning when the login may not rewrite what a purge touches (MAINTAIN), and  |
| `7fe49baf` | `61afcc77` | test(server): a snapshot of another role holds the rewrite back; the ADR says what the sna |
| `2c5b1e21` | `2bdea1b6` | feat(web): the purge note names the planner statistics, and deleting an account says the s |
| `a01b5e22` | `7470268c` | docs: T4-H3 notes: the planner-statistics line, the account dialog, the comparison with AD |
| `1e21cfa6` | `2624b5a3` | docs: Tier 4 briefs for the five independent reviews (search, input rule, moving and backi |
| `d43d320a` | `13644917` | docs: ADR-0154 what a log or an error may carry on PostgreSQL and what the boot checks, th |
| `d7456f2e` | `c86e38ef` | docs: ADR-0154: why the codeless migration retry is narrow (the migration login has connec |
| `d1d51fae` | `9adf8bb6` | docs: T4-H1b notes: the commit list |
| `7854fab8` | `65263875` | test(e2e): the Storage block and the purge confirmation are real pg-smoke tests; check-pg  |
| `4c8b26c1` | `a5fa8a1b` | docs: T4-R1 review notes: search on PostgreSQL (P7, P10, fold, index consistency, relevanc |
| `cb66fbd0` | `02e91bc0` | docs: T4 review R2: the input rule and credentials (H4) |
| `f8c8aacd` | `f9a4c9e0` | fix(server): a global search text that folds to nothing finds no card and no tag, as it di |
| `bd8235dd` | `ae0f012c` | docs: Tier 4 orchestrator log: the resume, reviews R1 and R2 and who fixes what, the quest |
| `62c39516` | `545260d4` | docs: T4-R5 review of the purge rewrite on PostgreSQL: the snapshot check misses an autova |
| `19d81037` | `7fa8aecf` | fix(server): a readings list cursor whose id holds U+0000 is the 400 of any foreign cursor |
| `4db17f45` | `4bb415b3` | fix(server): the snippet window steps out of a surrogate pair, so an excerpt never starts  |
| `14437948` | `e2c31180` | test(server): the snippet surrogate tests look for a lone surrogate with a regex, since th |
| `fb28cdaf` | `dfbb820d` | ci: the two PostgreSQL jobs use the current majors of checkout, setup-node and upload-arti |
| `343142ef` | `a56eea1e` | docs(server): the relevance cursor claims no repeat or skip only while nothing changes, an |
| `e5bd3398` | `22d56147` | docs: the brief for the Tier 4 documentation track and the stale-statements guide it works |
| `cb3d6f43` | `f845b402` | docs: the brief for the Tier 4 Docker smoke on PostgreSQL (roles, search, restart, outage, |
| `92b33555` | `44c82ca3` | fix(server): a list cursor whose key holds a NUL is refused with the 400 the decoder alrea |
| `f0313b3a` | `63449491` | fix(server): the entity-transfer import cleans what the zip and the options field hold: no |
| `40365bc2` | `48172861` | fix(mcp): the id of a resource address is cleaned after it is decoded: seshatlas://entitie |
| `12ef2a76` | `b10f2c6a` | test(server): the credential drift test walks the whole schema of a body and fails on a se |
| `d61a24a5` | `b2106b12` | fix(server): the check for an older snapshot no longer skips a session with no user name:  |
| `40ea526a` | `3f9f4a64` | fix(web): the PostgreSQL purge note says when the rewrite waits or does not run and what a |
| `ddbde11c` | `32f0cb3a` | feat(server): the PostgreSQL relevance order scores the newest 2,000 matches, counted afte |
| `e83145a5` | `38814aa7` | fix(server): a rewrite that cannot succeed is not retried: a time limit of the database (5 |
| `7c08b082` | `d9d2f553` | docs: ADR-0150 decision 12 (the query side and the relevance cap), the stale erase and rel |
| `02e14b78` | `989b204b` | test(server): a trigger on every table records each write of a purge and the kind's list m |
| `ae28fc99` | `ed2f5e7d` | fix(server): the mirror import cleans what the files hold: no NUL, no unpaired surrogate r |
| `85e7e53a` | `c4d80c54` | fix(core): a pack is cleaned where it is parsed: the loaded form and the stored manifest h |
| `69c172fe` | `1e4901cd` | fix(core): a glyph-set manifest is cleaned where it is parsed: the audit row and the list  |
| `3e6a559f` | `d425a517` | test(server): a NUL in the id of a card image URL is dropped by the input rule, so the URL |
| `bff0d75a` | `245bcb69` | docs: ADR-0157 says the cost of a purge is per instance, the statistics line is the dialog |
| `b4070eab` | `fcdf5c64` | docs: H5 notes after review R5: the commits, the counts per backend (the byte, statistics  |
| `3d36395f` | `24d98d68` | docs: ADR-0156 after review R2: cursors are refused, the files and zips a person hands in  |
| `274aae1a` | `e9077660` | docs: H5 notes: the web typecheck of the new dialog copy and its tests is clean (M11.5) |
| `4b29b4e3` | `f94f9f65` | docs: review T4-R3 of seshatctl db and the PostgreSQL backup: 3 blockers (a stale --via du |
| `9a7f4f5b` | `f543e908` | test(server): drop the traversal entry that the input rule made a copy of the first one, a |
| `04b9b97a` | `9b38555d` | docs: t4-H4 notes after the wider sweep: one more test the input rule flips (db/pg-codecs, |
| `ed67f4fc` | `35899f31` | test(server): the reading with a lone-surrogate reader and a NUL in the querent holds no e |
| `569408b6` | `f88560d4` | docs: Tier 4 orchestrator log: the fixes of reviews R1, R2 and R5, the result of R3, what  |
| `fd59575d` | `19e5e74d` | docs: review T4-R4 of the facade, locks, COMMIT outcome, boot, TLS and roles: 3 blockers ( |
| `b8cc11f8` | `93d33f79` | fix(cli): migrate --via --resume compares the dump it reuses with the source as it is now, |
| `0e2d7f01` | `8942ecc2` | fix(cli): a PostgreSQL source is read as one REPEATABLE READ READ ONLY snapshot by db expo |
| `5330abdb` | `c6613144` | fix(cli): backup decrypt says both ways, db migrate --via says its dump is plain text, the |
| `fe14acf7` | `f18419f1` | fix(server): backup verify --restore-to a database that holds data says it is no scratch d |
| `96575fa0` | `0c1a42a2` | fix(db): a write outside a transaction whose reply is lost after it was sent is outcome_un |
| `ec43bcdc` | `a3738e17` | fix(deploy): the roles job gives psql no password and keeps the statements that carry them |
| `a5407ca0` | `421df933` | docs: the roles job and the passwords (ADR-0153 decision 13), MAINTAIN can set the cluster |
| `6f87f729` | `53bdb4c8` | fix(deploy): the roles job drops the line ends of the admin password as initdb does (revie |
| `35992e03` | `91c23279` | docs: T4-H1a notes after review R4: how B1 was reproduced and proved, B3 and S4, what the  |
| `97840ed5` | `d0999d56` | fix(mcp): a tool whose write lost its connection after it was sent answers OUTCOME_UNKNOWN |
| `d7572fcb` | `0616a3d3` | fix(oauth): a write whose outcome is unknown is a 503 server_error that says not to repeat |
| `209e46dd` | `32813492` | test: the Docker image on PostgreSQL 19 through the deployment's own compose files: roles  |
| `05aa4f1a` | `e6eb4cf9` | fix(auth): an invitation accept that meets a busy room lock or an outage does not count ag |
| `2f43e999` | `ee999433` | docs: ADR-0155 and ADR-0149 after review R4: a write outside a transaction is outcome_unkn |
| `903bfe7b` | `3299565d` | test: the PostgreSQL Docker smoke accepts a held-back purge rewrite only once the log says |
| `b81fa75f` | `5e3ceb76` | docs: T4-V1 notes list their commits (M11) |
| `da709af2` | `f525e116` | docs: the documentation brief after the reviews: two parts, what changed, what stays open  |
| `31e716aa` | `425af271` | fix(cli): db export and verify run the marker check, a dry run of an import wants --data-d |
| `067cdd02` | `c824ea83` | docs(cli): db --from and --to say a URL password shows in the process list and name the se |
| `07f39803` | `bb543b23` | fix(server): backup verify --restore-to reaches a PostgreSQL scratch with the server's TLS |
| `6653745a` | `3aa73e28` | test(e2e): the PostgreSQL smoke also runs the purge, entity transfer, account and export s |
| `e8952f31` | `5eb8b91c` | docs: the M11 lines that said planned, OrbStack or 16 to 18 now say what is built and what |
| `96cc79bc` | `17d8f2a5` | docs: POSTGRES.md top note, Search and Purge, and the compose header says what is built an |
| `7d778b2e` | `87c56120` | docs: ADR-0151, the CLI matrix, m11-dbtool and the C1 notes after review R3 and R4 S3: wha |
| `ba03b21f` | `d6ac914d` | docs: ADR amendments after Tier 4: REPACK, the search migration, what the CLI and the smok |
| `e9be9fe5` | `d07307b0` | docs: m11-boot: a refused TLS start exits 78, the marker and backup lines follow the CLI t |
| `118777ad` | `52ba7223` | fix(server): backup verify --restore-to does not take the live deployment's database passw |
| `e6ac92ce` | `82bed510` | style(server): Biome order of the exports in lib.ts and the format of one test line, which |
| `fce701d4` | `27c89306` | docs: M11 status for the end of Tier 4, the backlog's section 6a and the triage's section  |
| `279c4403` | `c9f56b5b` | docs: POSTGRES.md Backups, Outage behaviour and Moving a diary; the contract, dbtool, back |
| `3108d697` | `7ce1a5fd` | docs: the outage section no longer says a failed backup is recorded in an outage; three wo |
| `adcf9de7` | `56863b6f` | docs: the account cap holds across processes (the room lock), who calls rebuildSearch, and |
| `eeab12c0` | `832447e9` | test: the differential smoke does not count the backend name in the session answer as a di |
| `0643e527` | `3ca04ed1` | docs: review T4-R6 of the fixes of reviews R1 to R5: 2 blockers by the copy rule (exports  |
| `db229a22` | `b8ba1476` | fix: the purge dialog says only the archives in the backup folder are replaced by newer on |
| `9eaf764a` | `7b81cf23` | fix(server): a table that cannot be rewritten no longer keeps a purge from rewriting its o |
| `1ff5f10c` | `04b487a2` | docs: ADR-0157 and POSTGRES.md say what the rewrite does with a stuck table, that a prepar |
| `13790e81` | `fd750360` | docs: H5 notes after review R6: the stuck table, the exercised holders, the snapshot price |
| `5cbb5d12` | `5ce5a6fb` | fix(server): the lock and error warnings no longer claim the touched tables hold the text: |
| `a4260d11` | `82948481` | docs: ADR-0157 and the H5 notes: every warning line but snapshot says at least one table,  |
