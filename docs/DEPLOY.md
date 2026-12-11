# Deploying Seshatlas on a container platform

Owner decision, 2026-11-05: the hosting target is **any container platform**. Seshatlas is one container that serves
the API and the web app from one port, keeps everything in one SQLite database plus files under `/data`, and talks to
nothing else. This page states what the image needs, then gives recipes. Only Docker Compose with Caddy and plain
`docker run` have been run for real (on macOS: with OrbStack until 2026-12-09, with kiri since; see "Recipe 1"); the Kubernetes manifests were checked with
`kubectl kustomize` and `kubectl apply --dry-run=client`, **not applied to a cluster**; the rest are notes.

Running it for other people? Read [LICENSING.md](LICENSING.md) first: the AGPL asks you to offer them the source
(`SESHATLAS_SOURCE_URL`).

## The contract of the image

| Item | Value | Why |
|---|---|---|
| Replicas | **exactly one** instance, never two at once (also not during an update) | SQLite has one writer; two containers on one database corrupt it or lose writes |
| `/data` | a **persistent, local block volume**, mounted read-write | the database (WAL mode), photos, packs, backups and the mirror live here |
| `/data/ephemeris/` (optional) | more Swiss Ephemeris files (`sepl_NN.se1`, `semo_NN.se1`, `seas_NN.se1`) for other years or asteroids, from the link in Settings, Charts | the standard set for 1800 to 2399 (`sepl_18`, `semo_18`, `seas_18`: planets, Moon, Chiron, Ceres, Pallas, Juno, Vesta) already ships in the image under `/app/server/ephemeris-data/`, hash-pinned, and the server never downloads anything (ADR-0057); outside the files' years the built-in theory runs (about 1 arcsecond) and Chiron and the asteroids are unavailable. Your folder is searched first and wins for a file of the same name. Read-only, read once at boot (restart after adding), never executed; each file must be a regular file (no link), not empty and under 16 MB, or your whole folder is ignored (the bundled files still run) and Settings says so (ADR-0054) |
| Never on NFS, SMB/CIFS, FUSE object-store mounts or EFS/Azure Files | local ext4/xfs/ZFS block storage only | SQLite WAL needs shared memory and byte-range locks that network file systems do not give; the symptom is silent corruption |
| User | uid/gid **1000** (`node`), non-root; `/data` must be writable by it | the image sets `USER node` |
| Root filesystem | **read-only** works; give it a **tmpfs `/tmp`** | the app writes only to `/data` and `/tmp` |
| Capabilities | `cap_drop: ALL`, `no-new-privileges` | nothing needs any |
| Port | **8787** (`SESHATLAS_PORT`), HTTP | TLS is terminated in front of it |
| Liveness | `GET /healthz` (always 200 when the process runs) | restart if it hangs |
| Readiness | `GET /readyz` (200 only with the database open and a deck installed, else 503) | send traffic only when ready |
| Secrets | `SESHATLAS_SESSION_SECRET_FILE` (>= 32 characters) pointing at a mounted file; `SESHATLAS_SETUP_TOKEN_FILE` and `SESHATLAS_BACKUP_AGE_RECIPIENT_FILE` work the same way | a `*_FILE` variable keeps the value out of `docker inspect`, process listings and logs; plain `SESHATLAS_SESSION_SECRET` also works |
| `SESHATLAS_PUBLIC_URL` | the **https** address people use, e.g. `https://journal.example.com` | Secure cookies, CSRF origin, HSTS, and the OAuth issuer/audience for MCP (hosted connectors need https) |
| `SESHATLAS_TRUST_PROXY=true` | only when **exactly one** reverse proxy sits in front and overwrites `X-Forwarded-*` | the app uses the last forwarded entry for the client address (login throttling) and the scheme; wrong value = every visitor shares one throttle, or spoofed addresses |
| Start-up | runs the database migrations, then listens; allow ~30 s | use a startup probe or a generous health-check start period |
| Shutdown | handles `SIGTERM` | give it about 30 s |
| Updates | stop the old container, then start the new one on the same volume | migrations only go forward; take a backup before upgrading |
| `SESHATLAS_SOURCE_URL` | https URL of the source of the version you run | AGPL section 13, see [LICENSING.md](LICENSING.md) |

The full variable list is in `apps/server/README.md` (Environment). MCP stays **off** until you switch it on in
Settings (Connected apps); `docs/MCP-CLIENTS.md` explains the connector side.

Container-level logs carry request lines (method, path, status, time) and never bodies, names, text or cookies. A proxy
in front may log query strings: the calendar feed link is `?token=...`, so keep proxy access logs private or strip
the query (the shipped `Caddyfile` does).

## Backups

The server makes a nightly backup itself (Settings: time, how many to keep, default 7) into `/data/backups`, and
"Back up now" does the same. Set `SESHATLAS_BACKUP_AGE_RECIPIENT` (a public `age1...` key) and every archive is
encrypted (`.tar.gz.age`); the private key stays with you, off the server. That folder is **on the same volume as the
data**, so it does not survive losing the volume: copy the archives somewhere else regularly, or snapshot the volume
(encrypted archives are safe to copy anywhere; plain ones are not). On PostgreSQL storage the archive and the restore differ:
see [POSTGRES.md](POSTGRES.md).

```sh
docker cp seshatlas:/data/backups ./backups                       # Docker
kubectl cp seshatlas-0:/data/backups ./backups                    # Kubernetes (tar must exist in the image: it does)
```

`seshatctl` (restore, decrypt, mirror export/import, offline `backup`) is **not inside the image**: run it from a
repository checkout against a copy of the data folder (`docs/TRYING-IT-OUT.md` section 4, `apps/server/README.md`
"Backups"). To restore: decrypt, extract into an empty volume, start the container on it.

## Recipe 1: Docker Compose with Caddy (tested)

`deploy/docker-compose.yml` and `deploy/Caddyfile` run Seshatlas behind Caddy with automatic certificates. From
`deploy/` (the header of the compose file has the exact steps):

```sh
mkdir -p secrets && openssl rand -base64 48 > secrets/session_secret && chmod 600 secrets/session_secret
# on Linux, if your user is not uid 1000: sudo chown 1000 secrets/session_secret
SESHATLAS_DOMAIN=journal.example.com docker compose up -d --build
```

Point DNS at the host first (Caddy needs ports 80 and 443). It sets `read_only`, a `/tmp` tmpfs, `cap_drop: ALL` and
`no-new-privileges`, keeps `/data` in the `seshatlas-data` volume, and waits for the health check before Caddy starts.
Pin images with `NODE_IMAGE` and `CADDY_IMAGE` in `deploy/.env`. Locally on a Mac this project is tested with **kiri** (the owner's
container runtime since 2026-12-09, in place of OrbStack): the `docker` CLI talks to it through the `kiri` context, and `docker` and
`docker compose` work unchanged. To keep the diary in PostgreSQL 19 instead of the SQLite file, add the override file
`docker-compose.postgres.yml` and read [POSTGRES.md](POSTGRES.md) first.

## Recipe 2: plain `docker run` behind your own proxy (tested)

```sh
docker build -f deploy/Dockerfile -t seshatlas:latest \
  --build-arg SOURCE_URL=https://git.example.org/me/seshatlas --build-arg SESHATLAS_COMMIT=$(git rev-parse HEAD) .
docker volume create seshatlas-data
openssl rand -base64 48 > session_secret && chmod 600 session_secret      # Linux: sudo chown 1000 session_secret
docker run -d --name seshatlas --restart unless-stopped \
  --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges:true \
  -p 127.0.0.1:8787:8787 -v seshatlas-data:/data \
  -v "$PWD/session_secret:/run/secrets/session_secret:ro" \
  -e SESHATLAS_SESSION_SECRET_FILE=/run/secrets/session_secret \
  -e SESHATLAS_PUBLIC_URL=https://journal.example.com -e SESHATLAS_TRUST_PROXY=true \
  -e SESHATLAS_SOURCE_URL=https://git.example.org/me/seshatlas \
  seshatlas:latest
```

Put any TLS proxy (Caddy, nginx, Traefik, a cloud load balancer) in front of `127.0.0.1:8787`. For a bind mount instead
of a named volume: `mkdir data && sudo chown 1000:1000 data && chmod 700 data` and `-v "$PWD/data:/data"`, on a local
disk. Do not publish port 8787 on a public address without TLS in front.

## Recipe 3: Kubernetes (`deploy/kubernetes/`, dry-run checked only)

| File | What |
|---|---|
| `statefulset.yaml` | one replica, a `volumeClaimTemplate` (5 Gi, ReadWriteOnce) mounted at `/data`, a memory `emptyDir` at `/tmp`, the secret mounted as a file, uid/gid/fsGroup 1000, `readOnlyRootFilesystem`, `drop: ALL`, `RuntimeDefault` seccomp, startup/liveness (`/healthz`) and readiness (`/readyz`) probes |
| `service.yaml` | ClusterIP, port 80 to the container's 8787 |
| `secret.example.yaml` | example only, **not** in the kustomization; create the real one with `kubectl create secret generic seshatlas --from-literal=session_secret="$(openssl rand -base64 48)"` |
| `ingress.yaml` | optional; ingress-nginx plus cert-manager flavoured, with the body size and no-buffering settings MCP and pack uploads need |
| `kustomization.yaml` | `kubectl apply -k deploy/kubernetes`; has a commented `images:` block to point at your registry |

```sh
docker build -f deploy/Dockerfile -t registry.example.com/me/seshatlas:2026-11-05 . && docker push registry.example.com/me/seshatlas:2026-11-05
kubectl create secret generic seshatlas --from-literal=session_secret="$(openssl rand -base64 48)"
# edit statefulset.yaml (SESHATLAS_PUBLIC_URL, storageClassName), set `images:` in kustomization.yaml, then
kubectl apply -k deploy/kubernetes
kubectl rollout status statefulset/seshatlas
```

Why a StatefulSet and not a Deployment: a Deployment's rolling update starts the new pod while the old one still runs,
which would put two writers on one volume (with a ReadWriteOnce volume the new pod usually just hangs, which is
no better). A StatefulSet with one replica stops the old pod first. Updates therefore mean a short outage. Use a
**block** storage class; if the only classes your cluster has are NFS or file shares, use a different platform (or
`hostPath`/local PV pinned to a node). `persistentVolumeClaimRetentionPolicy` needs Kubernetes 1.27 or later.
`SESHATLAS_TRUST_PROXY=true` is right with one ingress controller; with a cloud load balancer in front of the
controller there are two proxies, so check what your chain appends before keeping it on.

The server makes no outbound connections of its own, so `deploy/kubernetes/networkpolicy.yaml` (optional, edit the Ingress
controller's namespace first) can deny all egress and allow only the controller in. If the server stops at boot after a new
ephemeris file was added to `/data/ephemeris/`, remove the folder: a damaged file is refused at boot (the bundled files then
run and `GET /api/ephemeris` says so), but only the maintainers' real `.se1` files have been tried.

## Other platforms (notes, not tested)

These come from the platforms' public documentation as understood on 2026-11-05. Check the current docs, and run the
checks in the last section before trusting any of them with your journal.

- **Fly.io.** Fits: a Machine with one Fly Volume (local NVMe block storage, one volume per Machine, one region).
  `fly.toml` with `[mounts] destination = "/data"`, `internal_port = 8787`, HTTP checks on `/healthz` and `/readyz`,
  `fly scale count 1`, no auto-scaling, secrets with `fly secrets set SESHATLAS_SESSION_SECRET=...` (the plain variable
  works). Open points: whether the volume arrives writable by uid 1000 (if it is root-owned the app cannot start, and
  the image has no chown step), and that Fly Volumes live on one host, so a host failure means restoring a snapshot or
  backup.
- **Railway, Render and similar PaaS.** Fit only if the plan has a **persistent disk/volume attached to one service
  instance**, and then the same rules: one instance, no autoscaling, volume at `/data`, the platform's own TLS in front,
  `SESHATLAS_TRUST_PROXY=true` only if you know there is one proxy. Some of them mount volumes root-owned or restart
  with overlapping instances on deploy; both break the contract above, so test a redeploy with real data first. Plans
  without a disk (free tiers) lose the data at every restart.
- **Nomad.** Docker driver with `user = "1000"`, `readonly_rootfs = true`, `cap_drop = ["ALL"]`, `count = 1`, a `tmpfs`
  mount for `/tmp`, and a `volume` of a **single-node-writer** CSI block volume (or a host volume on a local disk)
  mounted at `/data`; check `/healthz` and `/readyz` with a `service` check. Keep the update stanza at
  `max_parallel = 1` with no canaries, so the old allocation stops before the new one starts.
- **Cloud Run, AWS Lambda/App Runner/Fargate without a volume, and other serverless.** They do **not** fit.
  Their filesystem is ephemeral (the journal would vanish at every restart or scale-to-zero), they may run several
  instances at once (several writers), and the volume options they offer (NFS/Filestore, EFS, GCS FUSE) are network file
  systems that break SQLite WAL. A Fargate task with an EBS volume is the exception that works (one task, block volume).
  The path for platforms that only offer network storage or a managed database is the **optional PostgreSQL storage
  (M11)**: PostgreSQL 19 is the only supported version, the server runs on it, and `seshatctl db migrate` moves a SQLite
  diary to it and back. It is built, and it has not been tried on a managed PostgreSQL service (whether the service lets a
  role that is not a superuser create `pg_trgm`, and how it treats `MAINTAIN` and `REPACK`, is not verified) or for four
  weeks on the owner's own diary. What it needs, what it does differently and what is open: [POSTGRES.md](POSTGRES.md). The
  plan is [ideas/m11-postgres.md](ideas/m11-postgres.md). Without it, pick a platform with a local block volume.

Helm chart: not built (M10).

## Before you trust a deployment

```sh
curl -fsS https://journal.example.com/healthz        # {"status":"ok"}
curl -fsS https://journal.example.com/readyz         # {"status":"ready"}
curl -fsS https://journal.example.com/LICENSE | head -3   # the AGPL text
```

Then: open the site, run first-time setup (the setup code is in the container log at first boot, or set
`SESHATLAS_SETUP_TOKEN_FILE`), check **About** (licence and source link), restart the container and confirm the data is
still there, run "Back up now" and copy the archive off the host. If MCP is on, `docs/MCP-CLIENTS.md` has the connector
checks.

## Server-side compute for the Reverse engineer

The Reverse engineer (birth-time rectification) computes in the browser by default. It can also run a search on the server,
in one worker thread, which matters for a hosted service. These five variables bound that; unset means the default. A value
that is not a number in range (or not `true`/`false`/`1`/`0`) stops the server at boot with the variable named.

| Variable | Default | What |
|---|---|---|
| `SESHATLAS_COMPUTE_SERVER_ENABLED` | `true` | `false` switches server-side compute off for everyone. The person's own switch in Settings cannot turn it back on |
| `SESHATLAS_COMPUTE_SERVER_MAX_JOB_SECONDS` | `60` | a search longer than this is refused up front or stopped (1 to 3600) |
| `SESHATLAS_COMPUTE_SERVER_MAX_CONCURRENT` | `1` | searches running at once in the whole process (1 to 16) |
| `SESHATLAS_COMPUTE_SERVER_PER_USER_CONCURRENT` | `1` | searches running at once for one person (1 to 8) |
| `SESHATLAS_COMPUTE_SERVER_JOBS_PER_DAY` | `50` | searches one person may start per day (1 to 100000) |

With the server switched off the browser runner still works; cases, packs and everything else are unaffected.

## Client contacts and the field key (M9 Professional)

With the professional mode on (Settings), a client's contact (phone, email) is stored encrypted (AES-256-GCM) with the key
in `SESHATLAS_FIELD_KEY`: 32 random bytes as base64, made with `openssl rand -base64 32`. Like the other secrets it can
come from a mounted file, `SESHATLAS_FIELD_KEY_FILE` (uid 1000 must be able to read it). Without the key the server still
starts and reads everything else; a contact then cannot be saved (`409 FIELD_KEY_REQUIRED`) and a stored one shows as locked.
A value that is not 32 bytes of base64 stops the server at boot, and the message never repeats it. The key is never logged
and never stored in the database, the plain-file mirror or a backup; they carry the encrypted text. Keep a copy of the key
apart from the backups: **if you lose it, the contacts are lost for good**, and nothing else is affected. Changing the key
locks every stored contact (it is not re-encrypted for you), so change it only after exporting what you need.

Passing the key (it is optional everywhere; leave it out and the server runs as before):

| Where | How |
|---|---|
| Docker Compose (`deploy/docker-compose.yml`) | put `SESHATLAS_FIELD_KEY=<the key>` in `deploy/.env`; the compose file passes it on and an empty value means no key. An environment variable shows in `docker inspect`; to avoid that, save the key as `secrets/field_key` (`chmod 600`, and `chown 1000` on Linux), add `field_key` next to `session_secret` under `secrets:` (as a `file:` secret and in the service's list) and set `SESHATLAS_FIELD_KEY_FILE: /run/secrets/field_key` instead of the variable |
| `docker run` | `-v "$PWD/field_key:/run/secrets/field_key:ro" -e SESHATLAS_FIELD_KEY_FILE=/run/secrets/field_key` |
| Kubernetes (`deploy/kubernetes/`) | add `field_key` to the Secret (`--from-literal=field_key="$(openssl rand -base64 32)"`), then uncomment `SESHATLAS_FIELD_KEY_FILE` in `statefulset.yaml`; the Secret is already mounted as files |

There is no key rotation: a new key cannot open contacts saved with the old one, and they show as locked until the old key is back.
Clients' intake notes, referral source and the session fields are not encrypted: they are your own notes, held like the rest of the
diary text (backups and the plain-file mirror carry them; encrypt backups with `SESHATLAS_BACKUP_AGE_RECIPIENT`).

## Several people on one server

`SESHATLAS_MAX_USERS` is `10` by default: the administrator sees People in Settings and can invite up to nine others. Set it
to `1` to keep a one-person diary (no People screen, invitations refused) or to a bigger number (up to 100; a few trusted people
is the design). Accounts plus open invitations never go over the number. Each person gets a private journal in the same
database; nobody, an administrator included, has a route that reads another person's readings, people, photos, apps or audit
log. An administrator sees only a name, role, status, last login, session count, photo bytes and storage limit.

**What you, the operator, can read.** Everything. Each person's journal is plain text in `/data/db.sqlite`, their photos are
in `/data/attachments` and `/data/thumbs`, their plain-file mirror is under `/data/mirror`, and the backups hold all of it
(encrypted only if you set `SESHATLAS_BACKUP_AGE_RECIPIENT`). There is no per-person encryption in this version: an app
cannot keep out whoever holds the files. Tell the people who join; the invitation screen says so too.

**A reset is a takeover, by design.** An administrator who issues a reset link can open it and set the passphrase of that
account. What stands in the way is that using a link signs the account out everywhere, revokes its connected apps, writes a line
in that person's audit log and shows them a notice at their next sign-in. There is no recovery-code mode. `seshatctl users reset`
(below) does the same for you as the operator, without an administrator.

**Backups are for the whole server.** One archive holds every account, so a restore is all or nothing and only you do it:
decrypt and extract with `seshatctl` into an empty volume (see Backups above). No route of the app returns an archive; Settings,
Backups lists the files and writes a new one into `/data/backups`. There is one age recipient, your key. The way for a person to
take their own data out is **Settings, Account, Download my data**: a zip of their journal, photos and thumbnails, built in
memory, up to 512 MiB of photos. For a bigger one, or for someone who cannot log in, run `seshatctl users export <username> <dir>`.

**MCP.** `SESHATLAS_MCP_ENABLED` decides for everyone when you set it: `true` is on for every account, `false` is off for every
account, and both switches in the app are locked. Unset, two switches apply: an administrator allows apps on this server
(Settings, Connected apps) and then each person turns it on for their own account. An app belongs to the account that approved
it; another account is refused for that app.

**Photo storage.** Each account may hold a limit on its attachment bytes (the sum of its photo rows, trashed ones included; a
photo that two accounts both hold counts for each). An administrator sets a default for everyone with `PUT /api/instance-settings`
(`default_quota_bytes`) and a limit for one person with `PATCH /api/people/:id` (`quota_bytes`; `null` returns to the default);
there is no screen for it yet. An upload over the limit answers `413 QUOTA_EXCEEDED`. Independently of any limit, uploads and
pack imports are refused with `507 DISK_LOW` while the data folder has **less than 1 GiB free**. Existing caps stay: 25 MiB per
photo, 128 MiB per pack zip. The data folder fills with the sum of everybody, so watch the volume.

**Moving one entry (transfer import).** A person can move one People-and-things entry, with its readings and photos, from another
Seshatlas or another account with **Import** in People and things. It needs no new environment variable. What to plan for: only
**one import runs at a time on the whole server**, a dry run (the "check") included; a second person who tries meanwhile is told to
try again in a minute (409 `IMPORT_BUSY`). The upload may be up to **64 MiB** (the files inside may add up to 128 MiB) and is held in memory while it runs: the body is
buffered, copied again when the form is read, copied again as a file, and then its entries are inflated (text is capped at 1 MiB a
file and 16 MiB in all; photos are decoded one by one and re-encoded like an upload). The peak is several times the file and was
never measured on the final code (unverified), so give the container room for it. The shipped Kubernetes manifest limits memory to
1 GiB (`deploy/kubernetes/statefulset.yaml`); an ordinary transfer is a few MiB, but one with many large photos may not fit. The
photos of an import count against the person's storage limit and the free-disk guard like any upload. A client's contact details
arrive only if this server's `SESHATLAS_FIELD_KEY` can open them, so moving a client between servers needs the same key on both
(otherwise the contact alone is dropped). The transfer file is not encrypted: it holds the entry's text and photos, so treat it like
a backup. The server logs and audit lines for a transfer hold counts and the file's hash, never a name or a text.

**Deleting an account.** A person can delete their own account in Settings, Account (passphrase and their username typed
again; at once, and it cannot be undone); the last active administrator cannot. An administrator removes someone in two steps:
disable the account (its sessions and apps stop, its data stays), then remove it. Either way the account's readings, people,
photos, reports, connected apps, sessions, invitations and audit lines are erased in one step and the database file is
checkpointed, so the text is not left in the write-ahead log (on PostgreSQL storage the tables are rewritten instead, and more is left
behind: [POSTGRES.md](POSTGRES.md), "Purge"). Two things stay, and are meant to: **backups keep their copy until
they rotate** (`backup_keep`, 7 by default; delete older archives yourself if that matters now), and **a photo file that another
account also holds stays on disk for that account** (files are stored once per content). An administrator's audit log keeps one
line with the account's id and counts, never a name.

**When nobody can log in.** `seshatctl` works on the data folder, so it is the way back in. Run it from a checkout of **the same
version as the image**, as the user that owns the volume (uid 1000), against the real volume with the container stopped (or
restart the container afterwards: the login throttle and computed charts live in its memory). Opening the folder applies the
checkout's database migrations and refreshes the built-in packs, so a newer checkout migrates the live database forward (an older
image may then refuse to start), and running as another user (root) can leave files in `/data` that the container cannot write:
chown them back if it happens.

```sh
seshatctl users list   --data-dir /path/to/data                  # usernames, roles, status, last login
seshatctl users reset  ada --data-dir /path/to/data --make-admin # asks for a new passphrase twice (or --passphrase-file <file>)
seshatctl users disable bea --data-dir /path/to/data             # and: enable, delete (asks you to type the username)
```

`reset` ends every session and connected app of that account and, with `--make-admin`, makes it an administrator: use it when no
administrator is left. The passphrase is read from a prompt or a file, never from the command line, so it stays out of the shell
history. `disable` and `delete` keep the rule that the last active administrator stays; promote someone first.
