#!/bin/sh
# The one-shot job of docker-compose.postgres.yml (service `postgres-roles`): applies roles.sql to the bundled PostgreSQL as its
# superuser, with the passwords of the three secret files. It runs as root in a container of its own, so it can read the files
# whoever owns them on the host (the official image's initdb.d scripts run as the postgres user and cannot: ADR-0153).
# It is safe to run on every `docker compose up`: roles.sql is idempotent, and it is how a changed password file takes effect.
# The connection comes from PGHOST, PGUSER and PGDATABASE (set by the compose file); nothing here prints a secret.
#
# The two role passwords are read by psql itself, from the files (`\set ... `tr ... < file``): they are in no argument of any
# process (`docker top`, `ps`), so none in the process list. (The admin password, which psql needs to log in, is in psql's
# environment, as PGPASSWORD: that is not in `ps`, but root in this container can read it.) roles.sql then keeps the statements
# that carry the passwords out of the server log. Line ends are dropped from all three passwords, as the app drops them (it trims
# the same files) and initdb does (the admin one): the role gets the password the app logs in with.
set -eu
dir=$(dirname "$0")
SECRETS_DIR=${SECRETS_DIR:-/run/secrets}
export SECRETS_DIR
for name in database_admin_password database_owner_password database_app_password; do
  [ -s "$SECRETS_DIR/$name" ] || {
    echo "postgres-roles: $SECRETS_DIR/$name is missing or empty" >&2
    exit 1
  }
done
PGPASSWORD=$(tr -d '\r\n' < "$SECRETS_DIR/database_admin_password")
export PGPASSWORD
# Single quotes: the shell must not expand anything here. psql runs the backquoted command with the shell, which expands SECRETS_DIR.
exec psql -X -v ON_ERROR_STOP=1 \
  -c '\set owner_password `tr -d "\r\n" < "$SECRETS_DIR/database_owner_password"`' \
  -c '\set app_password `tr -d "\r\n" < "$SECRETS_DIR/database_app_password"`' \
  -f "$dir/roles.sql"
