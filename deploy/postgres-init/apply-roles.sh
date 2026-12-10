#!/bin/sh
# The one-shot job of docker-compose.postgres.yml (service `postgres-roles`): applies roles.sql to the bundled PostgreSQL as its
# superuser, with the passwords of the three secret files. It runs as root in a container of its own, so it can read the files
# whoever owns them on the host (the official image's initdb.d scripts run as the postgres user and cannot: ADR-0153).
# It is safe to run on every `docker compose up`: roles.sql is idempotent, and it is how a changed password file takes effect.
# The connection comes from PGHOST, PGUSER and PGDATABASE (set by the compose file); nothing here prints a secret.
set -eu
dir=$(dirname "$0")
secrets=${SECRETS_DIR:-/run/secrets}
for name in database_admin_password database_owner_password database_app_password; do
  [ -s "$secrets/$name" ] || {
    echo "postgres-roles: $secrets/$name is missing or empty" >&2
    exit 1
  }
done
PGPASSWORD=$(cat "$secrets/database_admin_password")
export PGPASSWORD
exec psql -X -v ON_ERROR_STOP=1 \
  -v owner_password="$(cat "$secrets/database_owner_password")" \
  -v app_password="$(cat "$secrets/database_app_password")" \
  -f "$dir/roles.sql"
