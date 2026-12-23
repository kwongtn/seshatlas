# M11 PostgreSQL test tooling and compose override: status and evidence

Updated 2026-12-09. Track: one-command local PostgreSQL 19 for the test suites and development, and the operator compose
override. Plan: `docs/ideas/m11-postgres.md` 6.3 and 6.4. Decision record: `docs/adr/0142-pg-test-tooling.md`.
Rules in force: AGENT-RULES decision 31 (PostgreSQL 19 only, container runtime kiri).

## What exists

| Path | What it is |
|---|---|
| `scripts/pg.mjs` | `up`, `down`, `status`, `psql [args]`, `url`, `reset` for the container `seshatlas-pg-test` |
| `scripts/pg.test.ts` | 20 unit tests of the pure parts (arguments, URL, `docker run` arguments, inspect reader, reset SQL, error texts, the protocol probe against fake local servers) |
| `package.json` | six added scripts: `pg:up`, `pg:down`, `pg:status`, `pg:psql`, `pg:url`, `pg:reset` (already in HEAD: the orchestrator's sweep, commit `035a1a2`, took them) |
| `deploy/docker-compose.postgres.yml` | the operator override of `deploy/docker-compose.yml` |
| `docs/adr/0142-pg-test-tooling.md` | the decisions, the port allocation, why the settings are test-only, why an override |

## Use

```
corepack pnpm pg:up                       # creates, starts or leaves alone; waits until it answers; prints the URL on stdout
export SESHATLAS_TEST_DATABASE_URL=$(corepack pnpm --silent pg:url)   # postgres://seshatlas:seshatlas-test@127.0.0.1:55433/postgres
corepack pnpm pg:psql -c 'select 1'       # psql inside the container (also: piped stdin, or no arguments for a shell)
corepack pnpm pg:status                   # exit 0 only when up and answering
corepack pnpm pg:reset                    # drops every database except postgres, template0, template1
corepack pnpm pg:down                     # removes the container; the data (tmpfs) goes with it
SESHATLAS_PG_PORT=55434 corepack pnpm pg:up   # another port (needs pg:down first if the container exists on 55433)
```

`pg:up` takes about 2 to 4 s when the image is local (the first run also pulls `postgres:19`; image digest
`postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e`, PostgreSQL `19.0 (Debian 19.0-2.pgdg13+1)`
on 2026-12-09). A stopped container is a **new, empty cluster** (tmpfs), and `pg:up` says so.

## Facts about the PostgreSQL 19 image (all measured on kiri)

- `PGDATA=/var/lib/postgresql/19/docker`; the volume to mount (or the tmpfs) is `/var/lib/postgresql`, not `.../data`.
- `POSTGRES_INITDB_ARGS=--locale-provider=builtin --builtin-locale=C.UTF-8 --encoding=UTF8` works as written.
- **`SHOW lc_collate` and `SHOW lc_ctype` no longer exist in 19** ("unrecognized configuration parameter"). Read `pg_database`.
  `datcollate` and `datctype` still say `en_US.utf8` (the image's `LANG`); the builtin provider does not use them. Checked
  with libc `C` and with libc `C.UTF-8` in throwaway clusters: ordering, `lower`/`upper` and `show_trgm` are identical.
- `POSTGRES_DB` unset would create a `seshatlas` database in the test container; the script sets it to `postgres`.
- `pg_hba.conf` of the image: `trust` for the socket and 127.0.0.1, `host all all all scram-sha-256` for the rest. So a check
  from inside the container over loopback proves nothing about the password: the credentials were proved on the container's
  bridge address and through the published port (below).
- During first start the image runs a temporary server that listens on the socket only; `pg_isready` without `-h 127.0.0.1`
  would report ready too early. Both the script and the compose healthcheck use TCP.
- `docker run -p` on a taken port exits 125 with `Bind for 127.0.0.1:<port> failed: port is already allocated (in use by node)`
  and leaves an `Exited (137)` container behind; the script removes it. `docker start` gives the same message.
- kiri: 2 CPUs and about 7.8 GiB for the VM; `--tmpfs ...,size=2g,mode=1777` works; `host.docker.internal` resolves with
  `--add-host host.docker.internal:host-gateway`; a stopped container's published port refuses connections.

## Evidence: the script

All of it run through `scripts/pg.mjs` or the `pg:*` scripts. Docker is not unit-tested; this is the substitute.

### No container needed
```
$ node scripts/pg.mjs
Usage: node scripts/pg.mjs <command>      (or: corepack pnpm pg:<command>)
  up       create or start the test PostgreSQL 19 container, wait until it answers, print its URL
  ...
SESHATLAS_PG_PORT picks the port published on 127.0.0.1 (default 55433; 55440-55442 belong to the build agents).
[exit 0]
```
```
$ env SESHATLAS_PG_PORT=abc node scripts/pg.mjs url
pg: SESHATLAS_PG_PORT must be a port number from 1 to 65535, got "abc".
[exit 2]
```
```
$ env PATH=/usr/bin:/bin <node> scripts/pg.mjs status
pg: The `docker` command was not found on your PATH. Install kiri (the container runtime this project uses) or another Docker-compatible runtime, then run this again.
[exit 1]
```
```
$ env DOCKER_HOST=unix://<scratch>/nonexistent.sock node scripts/pg.mjs up
pg: The Docker daemon is not reachable. Start kiri, then check that `docker context ls` marks the `kiri` context as active (`docker context use kiri`).
  docker said: failed to connect to the docker API at unix://<scratch>/nonexistent.sock; check if the path is correct and if the daemon is running: dial unix <scratch>/nonexistent.sock: connect: no such file or directory
[exit 1]
```

`url` still works with the daemon down (it never calls docker).

### Lifecycle (final code, through `corepack pnpm --silent pg:*`)
```
volumes before up: 18
$ corepack pnpm --silent pg:status
seshatlas-pg-test: not created. Start it with: corepack pnpm pg:up
[exit 1]
$ corepack pnpm --silent pg:up
seshatlas-pg-test is ready on 127.0.0.1:55433.
postgres://seshatlas:seshatlas-test@127.0.0.1:55433/postgres
[exit 0]
wall time of pg:up (image already local): 2 s
$ corepack pnpm --silent pg:up
seshatlas-pg-test is already running.
seshatlas-pg-test is ready on 127.0.0.1:55433.
postgres://seshatlas:seshatlas-test@127.0.0.1:55433/postgres
[exit 0]
$ corepack pnpm --silent pg:status
seshatlas-pg-test: running and answering
  server     PostgreSQL 19.0 (Debian 19.0-2.pgdg13+1)
  url        postgres://seshatlas:seshatlas-test@127.0.0.1:55433/postgres
  locale     builtin C.UTF-8 (text compares in byte order, like SQLite)
  pg_trgm    1.6 available (CREATE EXTENSION pg_trgm in the database that needs it)
  databases  postgres
  data       RAM (tmpfs): gone on `pg:down` and on a stop
[exit 0]
```

What Docker mounted and the settings that are in force:
```
--- what Docker mounted (a tmpfs only, no volume of any kind):
type=tmpfs destination=/var/lib/postgresql

tmpfs           2.0G   40M  2.0G   2% /var/lib/postgresql
/var/lib/postgresql/19/docker
off
off
off
200
```

A harness-style session, and the volume count (18 before `up`, 18 after `down`):
```
--- a harness-style session: per-run database from a template, then reset
$ corepack pnpm --silent pg:psql -q -c create database tpl -c alter database tpl is_template true -c create database run_1 template tpl -c create database run_2 template tpl
[exit 0]
$ corepack pnpm --silent pg:reset
Dropped 3 database(s): run_1, run_2, tpl
[exit 0]
$ corepack pnpm --silent pg:down
Removed seshatlas-pg-test; its data went with it.
[exit 0]
volumes after down: 18 (before up: 18; other agents also create volumes, so compare the mounts above, which hold none)
$ corepack pnpm --silent pg:status
seshatlas-pg-test: not created. Start it with: corepack pnpm pg:up
[exit 1]
```

`$(corepack pnpm --silent pg:url)` is exactly the URL (no banner), and `pnpm` forwards psql arguments, with or without a
`--` (the script drops a leading `--`):
```
$ corepack pnpm pg:psql -c select 1 as one
$ node scripts/pg.mjs psql -c 'select 1 as one'
 one 
-----
   1
(1 row)

[exit 0]
$ corepack pnpm pg:psql -- -c select 2 as two
$ (pnpm forwarded the -- to the script) node scripts/pg.mjs psql -- -c 'select 2 as two'
 two 
-----
   2
(1 row)

[exit 0]
$ corepack pnpm pg:psql -At -c select version()
$ node scripts/pg.mjs psql -At -c 'select version()'
PostgreSQL 19.0 (Debian 19.0-2.pgdg13+1) on aarch64-unknown-linux-gnu, compiled by gcc (Debian 14.2.0-19) 14.2.0, 64-bit
[exit 0]
```
```
captured: [postgres://seshatlas:seshatlas-test@127.0.0.1:55433/postgres]
EXACT MATCH
```

### Proofs: locale, byte order, `pg_trgm`
The locale of every database (`SHOW lc_collate` is gone in 19):
```
$ pg:psql -c "show lc_collate"
ERROR:  unrecognized configuration parameter "lc_collate"
  datname  | datlocprovider | datlocale | datcollate |  datctype  | encoding 
-----------+----------------+-----------+------------+------------+----------
 postgres  | b              | C.UTF-8   | en_US.utf8 | en_US.utf8 | UTF8
 template0 | b              | C.UTF-8   | en_US.utf8 | en_US.utf8 | UTF8
 template1 | b              | C.UTF-8   | en_US.utf8 | en_US.utf8 | UTF8
(3 rows)
```
Byte order (`A B Z _ a b e É ß é 中`) and the case rules:
```
 order_by_default_collation  
-----------------------------
 10 9 A B Z _ a b e É ß é 中
(1 row)

 a_lt_b_should_be_false | z_lt_a_should_be_true | e_acute_lt_e_should_be_false | a_eq_a_should_be_false 
------------------------+-----------------------+------------------------------+------------------------
 f                      | t                     | f                            | f
(1 row)

 lower_ok | upper_ok 
----------+----------
 éàç中    | ÉÀÇ中
(1 row)
```
`pg_trgm` in a database made from `template1`, Chinese trigrams, and a GIN trigram index used for a substring search:
```
CREATE DATABASE
   datname    | datlocprovider | datlocale 
--------------+----------------+-----------
 scratch_trgm | b              | C.UTF-8
(1 row)

  name   | default_version 
---------+-----------------
 pg_trgm | 1.6
(1 row)

CREATE EXTENSION
 extname | extversion 
---------+------------
 pg_trgm | 1.6
(1 row)

 trigrams_for_chinese |                 trigrams_for_latin                  
----------------------+-----------------------------------------------------
                    5 | {"  l"," li",ght,hou,hth,igh,lig,ous,"se ",tho,use}
(1 row)

CREATE TABLE
INSERT 0 2000
CREATE INDEX
SET
                       QUERY PLAN                        
---------------------------------------------------------
 Aggregate
   ->  Bitmap Heap Scan on t
         Recheck Cond: (doc ~~ '%lighthouse%'::text)
         ->  Bitmap Index Scan on t_trgm
               Index Cond: (doc ~~ '%lighthouse%'::text)
(5 rows)

 matches_chinese 
-----------------
            2000
(1 row)
```

### Proof: the URL's password works through scram, on a route that is not the `trust` loopback
```
--- (a) inside the container, to its own bridge IP (matches `host all all all scram-sha-256`, not the trust lines)
container ip: 172.17.0.6
scram login ok as seshatlas from 172.17.0.6/32, ssl=false
--- wrong password must fail:
psql: error: connection to server at "172.17.0.6", port 5432 failed: FATAL:  password authentication failed for user "seshatlas"
--- no password must fail:
psql: error: connection to server at "172.17.0.6", port 5432 failed: fe_sendauth: no password supplied
--- (b) a throwaway client container reaching the PUBLISHED port through the host (host.docker.internal)
published port + url credentials ok, scram, from 172.17.0.1/32
psql: error: connection to server at "host.docker.internal" (198.19.248.254), port 55433 failed: FATAL:  password authentication failed for user "seshatlas"
--- pg_hba.conf of the running container:
local   all             all                                     trust
host    all             all             127.0.0.1/32            trust
host    all             all             ::1/128                 trust
local   replication     all                                     trust
host    replication     all             127.0.0.1/32            trust
host    replication     all             ::1/128                 trust
host all all all scram-sha-256
```

### Proof: the host-side probe asks PostgreSQL, not just TCP
On kiri a stopped container's port refuses at once, so the two agree here; the probe is for runtimes whose forwarder accepts first.
```
--- running:
raw TCP connect to 127.0.0.1:55433: connect OK (accepted)
probePostgres (SSLRequest -> S or N): true
--- stopped (docker stop):
raw TCP connect to 127.0.0.1:55433: connect failed: ECONNREFUSED
probePostgres (SSLRequest -> S or N): false
```

### Stopped, then started; the container is the same, the cluster is new
```
$ node scripts/pg.mjs status
seshatlas-pg-test: exited (exit code 0). Its data lived in RAM and is gone; `corepack pnpm pg:up` starts a new cluster.
[exit 1]
$ node scripts/pg.mjs psql -c select 1
pg: seshatlas-pg-test is not running. Start it with: corepack pnpm pg:up
[exit 1]
$ node scripts/pg.mjs reset
pg: seshatlas-pg-test is not running. Start it with: corepack pnpm pg:up
[exit 1]
```
```
$ node scripts/pg.mjs up
seshatlas-pg-test is ready on 127.0.0.1:55433.
postgres://seshatlas:seshatlas-test@127.0.0.1:55433/postgres
[exit 0]
$ node scripts/pg.mjs up
seshatlas-pg-test is ready on 127.0.0.1:55433.
It had stopped, and its data lives in RAM: this is a new, empty cluster (only the postgres database).
postgres://seshatlas:seshatlas-test@127.0.0.1:55433/postgres
[exit 0]
$ node scripts/pg.mjs down
Removed seshatlas-pg-test; its data went with it.
[exit 0]
```

### Port taken (create, then start), two concurrent `up`, and a container on another port
```
(a node process, pid 20802, holds 127.0.0.1:55437)
$ env SESHATLAS_PG_PORT=55437 node scripts/pg.mjs up
pg: Port 55437 on 127.0.0.1 is already taken (docker said: Bind for 127.0.0.1:55437 failed: port is already allocated (in use by node)). Free it, or pick another one with SESHATLAS_PG_PORT, for example SESHATLAS_PG_PORT=55438 (avoid 55440-55442, the build agents use them).
[exit 1]
(no seshatlas-pg-test container left behind)
--- port taken on start (final wording): created on 55437, stopped, port held again
$ env SESHATLAS_PG_PORT=55437 node scripts/pg.mjs up
seshatlas-pg-test is ready on 127.0.0.1:55437.
postgres://seshatlas:seshatlas-test@127.0.0.1:55437/postgres
[exit 0]
$ env SESHATLAS_PG_PORT=55437 node scripts/pg.mjs up
pg: Port 55437 on 127.0.0.1 is already taken (docker said: Bind for 127.0.0.1:55437 failed: port is already allocated (in use by node)). Free it, or pick another one with SESHATLAS_PG_PORT, for example SESHATLAS_PG_PORT=55438 (avoid 55440-55442, the build agents use them).
[exit 1]
container left as: seshatlas-pg-test Exited (137) Less than a second ago
$ node scripts/pg.mjs down
Removed seshatlas-pg-test; its data went with it.
[exit 0]
```
```
--- first caller:
seshatlas-pg-test is ready on 127.0.0.1:55433.
postgres://seshatlas:seshatlas-test@127.0.0.1:55433/postgres
[exit 0]
--- second caller:
seshatlas-pg-test is already running.
seshatlas-pg-test is ready on 127.0.0.1:55433.
postgres://seshatlas:seshatlas-test@127.0.0.1:55433/postgres
[exit 0]
seshatlas-pg-test Up 3 seconds 127.0.0.1:55433->5432/tcp
```
```
$ env SESHATLAS_PG_PORT=55437 node scripts/pg.mjs up
pg: The container seshatlas-pg-test already exists and publishes port 55433, but SESHATLAS_PG_PORT asks for 55437. Run `corepack pnpm pg:down` first, or use SESHATLAS_PG_PORT=55433.
[exit 1]
```

### A container that dies while starting, a container that never answers, a container that is not ours
```
$ node scripts/pg.mjs up
pg: seshatlas-pg-test stopped while starting (exit code 1). Last lines of its log:
initdb: unrecognized option '--bogus-flag'
initdb: hint: Try "initdb --help" for more information.
initdb: unrecognized option '--bogus-flag'
initdb: hint: Try "initdb --help" for more information.
[exit 1]
$ node scripts/pg.mjs down
Removed seshatlas-pg-test; its data went with it.
[exit 0]
```
```
$ node scripts/pg.mjs up
seshatlas-pg-test is already running.
pg: PostgreSQL did not answer within 60 s. Last lines of its log:

Try `corepack pnpm pg:down` and `corepack pnpm pg:up`; `docker logs seshatlas-pg-test` has the rest.
[exit 1]
wall: 60 s
$ node scripts/pg.mjs status
seshatlas-pg-test: running but not answering yet on 127.0.0.1:55433. Check: docker logs seshatlas-pg-test
[exit 1]
$ node scripts/pg.mjs down
Removed seshatlas-pg-test; its data went with it.
[exit 0]
```
```
$ node scripts/pg.mjs up
pg: A container named seshatlas-pg-test exists but this script did not create it (no seshatlas.pg-test label). Remove or rename it yourself; the script leaves it alone.
[exit 1]
$ node scripts/pg.mjs down
pg: A container named seshatlas-pg-test exists but this script did not create it (no seshatlas.pg-test label). Remove or rename it yourself; the script leaves it alone.
[exit 1]
still there, untouched: seshatlas-pg-test Up Less than a second
(removed by hand: it was my own test container)
```

### `reset`
It reported success while dropping nothing in its first version, because `docker exec` without `-i` gave `psql -f -` an
empty stdin. Found by the real run, fixed, and `reset` now reads the catalog again after dropping and fails if anything is
left. Re-run with a template database, a name with a quote in it, and a live session on one of them:
```
Weird "Name", app_template (template), busy_one, from_template, postgres, template0 (template), template1 (template)
--- live sessions on busy_one (would block a plain DROP DATABASE):
2
$ node scripts/pg.mjs reset
Dropped 4 database(s): Weird "Name", app_template, busy_one, from_template
[exit 0]
--- after reset:
postgres, template0 (template), template1 (template)
$ node scripts/pg.mjs reset
Nothing to drop: only the system databases and postgres exist.
[exit 0]
```

## Evidence: `deploy/docker-compose.postgres.yml`

`docker compose -f docker-compose.yml -f docker-compose.postgres.yml config --quiet` exits 0, and these assertions pass on
`config --format json` (base file and merged file compared):
```
$ SESHATLAS_DOMAIN=journal.example.com docker compose -f docker-compose.yml -f docker-compose.postgres.yml config --quiet
[exit 0]
PASS  postgres publishes no port  ports=undefined expose=["5432"]
PASS  postgres is only on the internal network
PASS  postgres lists the database_password secret
PASS  postgres reads POSTGRES_PASSWORD_FILE from it
PASS  seshatlas keeps session_secret and gains database_password
PASS  seshatlas is on default and database
PASS  seshatlas waits for a healthy postgres
PASS  no password in the URL  postgres://seshatlas@postgres:5432/seshatlas
PASS  the secret file path  <repo>/deploy/secrets/database_password
PASS  caddy is unchanged
PASS  seshatlas hardening, volumes and build unchanged
PASS  seshatlas environment: only the two new variables added
PASS  restart policy equals the app  unless-stopped
```

Started for real: ONLY the `postgres` service, in a throwaway project `seshatlas-m11-compose`, with a third `-f` that exists
only for this run and points the two secret files at the scratchpad (a 0600 `database_password`, as an operator has it):
```
# compose.scratch.yml (not a deliverable)
secrets:
  database_password: { file: <scratch>/secrets/database_password }
  session_secret:    { file: <scratch>/secrets/session_secret }
```
```
$ SESHATLAS_DOMAIN=localhost docker compose -p seshatlas-m11-compose -f docker-compose.yml -f docker-compose.postgres.yml -f <scratch: secret paths> up -d postgres
 Volume seshatlas-m11-compose_postgres-data Creating 
 Network seshatlas-m11-compose_database Creating 
 Volume seshatlas-m11-compose_postgres-data Creating 
 Network seshatlas-m11-compose_database Creating 
 Volume seshatlas-m11-compose_postgres-data Created 
 Volume seshatlas-m11-compose_postgres-data Created 
 Network seshatlas-m11-compose_database Created 
 Network seshatlas-m11-compose_database Created 
 Container seshatlas-m11-compose-postgres-1 Creating 
 Container seshatlas-m11-compose-postgres-1 Created 
 Container seshatlas-m11-compose-postgres-1 Starting 
 Container seshatlas-m11-compose-postgres-1 Started 
--- waiting for the healthcheck (polling docker inspect)
health: healthy (after about 8 s)
NAME                               IMAGE         COMMAND                  SERVICE    CREATED         STATUS                   PORTS
seshatlas-m11-compose-postgres-1   postgres:19   "docker-entrypoint.s…"   postgres   7 seconds ago   Up 6 seconds (healthy)   
```
No published port, only the internal network, the named volume on `/var/lib/postgresql`, no route out:
```
published ports (NetworkSettings.Ports): {}
host port bindings (HostConfig.PortBindings): {}
networks: seshatlas-m11-compose_database 
restart policy: unless-stopped   memory limit: 1073741824   shm: 268435456
mounts: [volume seshatlas-m11-compose_postgres-data -> /var/lib/postgresql] [bind  -> /run/secrets/database_password] 
$ docker compose port postgres 5432
no port 5432/tcp for container seshatlas-m11-compose-postgres-1: 
network internal=true
--- no route out of the internal network:
bash: connect: Network is unreachable
bash: line 1: /dev/tcp/1.1.1.1/53: Network is unreachable
cannot reach 1.1.1.1:53 (expected: internal network)
```
The secret file (host mode 0600) is read by root; the password is not in the environment:
```
-rw------- 1 root root 64 Dec  8 16:57 /run/secrets/database_password
env has POSTGRES_PASSWORD: 0
  POSTGRES_PASSWORD_FILE=/run/secrets/database_password
  POSTGRES_USER=seshatlas
  POSTGRES_DB=seshatlas
  POSTGRES_INITDB_ARGS=--locale-provider=builtin --builtin-locale=C.UTF-8 --encoding=UTF8
```
The application database, created by `POSTGRES_DB`, has the builtin locale and sorts in byte order:
```
  datname  | datlocprovider | datlocale | datcollate |  datctype  | encoding 
-----------+----------------+-----------+------------+------------+----------
 postgres  | b              | C.UTF-8   | en_US.utf8 | en_US.utf8 | UTF8
 seshatlas | b              | C.UTF-8   | en_US.utf8 | en_US.utf8 | UTF8
 template0 | b              | C.UTF-8   | en_US.utf8 | en_US.utf8 | UTF8
 template1 | b              | C.UTF-8   | en_US.utf8 | en_US.utf8 | UTF8
(4 rows)

    db     |         byte_order          
-----------+-----------------------------
 seshatlas | 10 9 A B Z _ a b e É ß é 中
(1 row)
```
`pg_trgm` in the application database:
```
CREATE EXTENSION
 extname | extversion 
---------+------------
 pg_trgm | 1.6
(1 row)

 chinese_trigrams 
------------------
                5
(1 row)
```
Scram with the password read from the secret file (wrong and missing passwords are refused), and a client on the internal network using the host name `postgres`:
```
container ip on the internal network: 172.18.0.2
scram login ok as seshatlas to seshatlas from 172.18.0.2/32
--- wrong password:
psql: error: connection to server at "172.18.0.2", port 5432 failed: FATAL:  password authentication failed for user "seshatlas"
--- no password:
psql: error: connection to server at "172.18.0.2", port 5432 failed: fe_sendauth: no password supplied
--- from a second container on the same internal network (how the app will connect), host name `postgres`:
client container reached the database over the internal network as seshatlas
```
Second boot (the entrypoint takes another path when data exists): the data survives a restart.
```
CREATE TABLE
INSERT 0 1
 Container seshatlas-m11-compose-postgres-1 Restarting 
 Container seshatlas-m11-compose-postgres-1 Started 
health after restart: healthy
written before the restart
1 extension(s) still installed: pg_trgm
2026-12-08 16:59:57.790 UTC [47] LOG:  database system is ready to accept connections
/usr/local/bin/docker-entrypoint.sh: ignoring /docker-entrypoint-initdb.d/*
PostgreSQL init process complete; ready for start up.
2026-12-08 16:59:58.377 UTC [1] LOG:  database system is ready to accept connections
PostgreSQL Database directory appears to contain a database; Skipping initialization
2026-12-08 17:00:31.842 UTC [1] LOG:  database system is ready to accept connections
--- the service alias `postgres` (the host name in SESHATLAS_DATABASE_URL) resolves on the internal network:
reached via the URL host name postgres, user seshatlas
```
Cleanup, only this project (`-p seshatlas-m11-compose`, `down -v`):
```
$ docker compose -p seshatlas-m11-compose ... down -v
 Container seshatlas-m11-compose-postgres-1 Stopping 
 Container seshatlas-m11-compose-postgres-1 Stopped 
 Container seshatlas-m11-compose-postgres-1 Removing 
 Container seshatlas-m11-compose-postgres-1 Removed 
 Network seshatlas-m11-compose_database Removing 
 Volume seshatlas-m11-compose_postgres-data Removing 
 Network seshatlas-m11-compose_database Removed 
 Volume seshatlas-m11-compose_postgres-data Removed 
--- left over for the project label (must all be empty):
containers: []
volumes:    []
networks:   []
--- the containers of other agents were not touched
```

## Needs the orchestrator

1. **Root `package.json`.** Nothing to do: the six `pg:*` lines were swept into `035a1a2` before `scripts/pg.mjs` was committed,
   so HEAD had scripts that pointed at a missing file for a short while; the commit of this track closes that. I never
   committed the file myself (it held other agents' hunks at the time, AGENT-RULES 7).
2. **Docs that still say the old thing** (not my paths, left alone): plan `docs/ideas/m11-postgres.md` 6.1 "Support Postgres
   16, 17, 18", 6.4 "Local: OrbStack", "CI job `check-pg` on 16 and 18", question 2; decision 31 supersedes them. The status
   file's reserved ADR 0142 is now this tooling; its handoff is this file.
3. **The container is shared.** `pg:reset` drops everyone's databases; the harness should use a per-run name prefix and
   not call `reset` while another agent's run is using the container. The kiri VM has 2 CPUs: several full suites at once
   will queue on it.
4. **The two variables in the override are not read by anything yet** (`SESHATLAS_DATABASE_URL`,
   `SESHATLAS_DATABASE_PASSWORD_FILE`; plan 6.3; the file says so at the top). For whoever writes the M11.1 config: the
   plan's TLS default (`verify-full` off-host) will refuse this plaintext link on the internal network unless there is an
   explicit "off" setting (`SESHATLAS_DATABASE_SSL` in plan 6.3's table). I did not put a variable that does not exist
   into the file; add it to the override when the config defines it. Also for M11.1: anyone who runs this override today
   will, once the app starts reading the two variables, boot against an EMPTY PostgreSQL while their SQLite diary sits
   untouched in the `seshatlas-data` volume. The boot guard against starting on the wrong store (ADR-0060, deferred list;
   plan "no silent fallback") is therefore a requirement of M11.1, not an option.
5. **In compose the app connects as the bootstrap role `seshatlas`, a superuser.** A least-privilege role is M11.4.
6. **`deploy/secrets/` is not in `.gitignore`.** True already for `secrets/session_secret`; the operator instructions put
   both next to the compose file. `.gitignore` is not mine; a line `deploy/secrets/` would close it.
7. Not done (also in the ADR): no CI job, no `docs/POSTGRES.md`, no Kubernetes variant, no hardening of the `postgres`
   service beyond Docker's defaults (needs a second-boot test when added), no digest pin, no role cleanup in `pg:reset`.

## Reproduce

```
corepack pnpm exec vitest run scripts/pg.test.ts
corepack pnpm exec biome check scripts/pg.mjs scripts/pg.test.ts package.json
cd deploy && SESHATLAS_DOMAIN=journal.example.com docker compose -f docker-compose.yml -f docker-compose.postgres.yml config
```
The real compose start needs a password file, so give it a scratch third `-f` like the one above, and clean up with
`docker compose -p <your project> ... down -v` using your own project name, never a pattern on `seshatlas-m11`.
