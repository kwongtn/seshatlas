-- The two PostgreSQL roles of a Seshatlas diary (M11.4, ADR-0153; docs/POSTGRES.md, "Roles").
--
--   OWNER  makes the tables: it owns the database, the migrations run as it (SESHATLAS_DATABASE_MIGRATE_URL), it may CREATE,
--          ALTER and DROP. Not a superuser.
--   APP    is what the server runs as (SESHATLAS_DATABASE_URL): SELECT, INSERT, UPDATE and DELETE on the tables, and MAINTAIN
--          (VACUUM, ANALYZE, REINDEX, CLUSTER, REPACK: a purge rewrites the tables it touched with REPACK, which needs it, ADR-0157).
--          In its own database it cannot CREATE, ALTER or DROP anything, or create a temporary table or an extension. Other
--          databases of the server are not touched here: PUBLIC keeps CONNECT on `postgres` and `template1` and TEMPORARY on `postgres`.
--
-- Run it as a superuser, or as a role that may SET the logging parameters below and may also create roles and give a database away
-- (the admin of a managed service that is a member of the owner role), connected to the diary database, on an empty database or on
-- one it already made. Give the passwords as files that psql itself reads, never as `-v owner_password=...` (that puts them in the
-- process list of the machine psql runs on):
--
--   psql -X -v ON_ERROR_STOP=1 \
--     -c '\set owner_password `tr -d "\r\n" < /path/to/owner_password`' \
--     -c '\set app_password `tr -d "\r\n" < /path/to/app_password`' \
--     -f roles.sql "postgres://admin@host/seshatlas"
--
-- Optional: -v owner_role=<name> (seshatlas_owner), -v app_role=<name> (seshatlas_app). Both passwords are required and must
-- not be empty. It is safe to run again: roles are made only when missing, every statement is idempotent, and the passwords are
-- set again from the values given, so this is also how a password is changed. docker-compose.postgres.yml runs it through
-- apply-roles.sh.
--
-- Tables made later by the migrations (run as the owner) are granted to the app role by the ALTER DEFAULT PRIVILEGES below:
-- nobody has to run this again after an upgrade.
\set ON_ERROR_STOP on

-- The statements below carry the passwords, and PostgreSQL writes the text of a statement to its log in more cases than
-- log_statement: by default when the statement waits for a lock (log_lock_waits), is cancelled by lock_timeout, or fails
-- (log_min_error_statement). So the first thing this session does is to switch off everything that could write a statement's
-- text: to the log, to the statement view (a crash writes the running statement to the log from it), or to a debug dump of the
-- parse tree. These are settings of this session only, nothing changes for anybody else, and a second run sets them again.
-- Setting them takes a superuser (or GRANT SET ON PARAMETER): without that the script stops at the first one, before any
-- password has been sent. Not covered: what records statements outside the server log (pg_stat_statements, auto_explain, a proxy
-- or a pooler in between).
SET log_min_error_statement = panic;
SET log_lock_waits = off;
SET log_statement = 'none';
SET log_min_duration_statement = -1;
SET log_min_duration_sample = -1;
SET log_transaction_sample_rate = 0;
SET debug_print_parse = off;
SET debug_print_raw_parse = off;
SET debug_print_rewritten = off;
SET debug_print_plan = off;
SET track_activities = off;

\if :{?owner_role} \else \set owner_role seshatlas_owner \endif
\if :{?app_role} \else \set app_role seshatlas_app \endif
\if :{?owner_password} \else \set owner_password '' \endif
\if :{?app_password} \else \set app_password '' \endif

SELECT current_database() AS dbname,
       (:'owner_password' = '' OR :'app_password' = '') AS no_password,
       (:'owner_role' = :'app_role') AS same_role \gset

-- A role without a password cannot log in over the network (SCRAM needs a verifier): fail now, not at the first start.
\if :no_password
  DO $$ BEGIN RAISE EXCEPTION 'roles.sql: owner_password and app_password are both required and must not be empty (see the top of roles.sql for how to give them)'; END $$;
\endif
\if :same_role
  DO $$ BEGIN RAISE EXCEPTION 'roles.sql: owner_role and app_role must be two different roles'; END $$;
\endif

-- psql does not substitute variables inside a dollar-quoted body, so the roles are made by statements built here and run by \gexec.
SELECT format('CREATE ROLE %I', :'owner_role') WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'owner_role') \gexec
SELECT format('CREATE ROLE %I', :'app_role') WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'app_role') \gexec
ALTER ROLE :"owner_role" WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'owner_password';
ALTER ROLE :"app_role" WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'app_password';

-- The database belongs to the owner (so do `public` and the right to make trusted extensions such as pg_trgm). Nobody else may
-- connect or make temporary tables unless it is told here: PUBLIC keeps CONNECT and TEMPORARY on a new database otherwise.
ALTER DATABASE :"dbname" OWNER TO :"owner_role";
REVOKE ALL ON DATABASE :"dbname" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"dbname" TO :"app_role";

GRANT USAGE ON SCHEMA public TO :"app_role";
-- The migration journal lives in the schema `drizzle`. The app may read it, so that a server given no migration login starts on a
-- database that is migrated; it never writes it.
CREATE SCHEMA IF NOT EXISTS drizzle AUTHORIZATION :"owner_role";
ALTER SCHEMA drizzle OWNER TO :"owner_role";
GRANT USAGE ON SCHEMA drizzle TO :"app_role";

-- What exists now (a second run, tables someone made by hand) ...
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO :"app_role";
-- MAINTAIN is not a right to change a column, constraint or index, or to read rows: it lets the role VACUUM, ANALYZE, REINDEX,
-- CLUSTER, REPACK and LOCK a table. CLUSTER <table> USING <index> also sets the table's clustered-index flag, which
-- pg_dump --schema-only prints as ALTER TABLE ... CLUSTER ON: a change to what pg_dump emits that the role can make.
GRANT MAINTAIN ON ALL TABLES IN SCHEMA public TO :"app_role";
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO :"app_role";
GRANT SELECT ON ALL TABLES IN SCHEMA drizzle TO :"app_role";
-- ... and what the owner makes from now on.
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_role" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app_role";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_role" IN SCHEMA public GRANT MAINTAIN ON TABLES TO :"app_role";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_role" IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO :"app_role";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_role" IN SCHEMA drizzle GRANT SELECT ON TABLES TO :"app_role";

\echo roles.sql: :owner_role owns :dbname and migrates it; :app_role may read and write its tables
