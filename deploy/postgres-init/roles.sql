-- The two PostgreSQL roles of a Seshatlas diary (M11.4, ADR-0153; docs/POSTGRES.md, "Roles").
--
--   OWNER  makes the tables: it owns the database, the migrations run as it (SESHATLAS_DATABASE_MIGRATE_URL), it may CREATE,
--          ALTER and DROP. Not a superuser.
--   APP    is what the server runs as (SESHATLAS_DATABASE_URL): SELECT, INSERT, UPDATE and DELETE on the tables, and MAINTAIN
--          (VACUUM, ANALYZE, REINDEX, REPACK: a purge rewrites the tables it touched with REPACK, which needs it, ADR-0157).
--          It cannot CREATE, ALTER or DROP anything, create a temporary table or an extension, or touch another database.
--
-- Run it as a role that may create roles and give a database away (the bootstrap superuser, or the admin of a managed service
-- that is a member of the owner role), connected to the diary database, on an empty database or on one it already made:
--
--   psql -v ON_ERROR_STOP=1 -v owner_password="$OWNER_PW" -v app_password="$APP_PW" -f roles.sql "postgres://admin@host/seshatlas"
--
-- Optional: -v owner_role=<name> (seshatlas_owner), -v app_role=<name> (seshatlas_app). Both passwords are required and must
-- not be empty. It is safe to run again: roles are made only when missing, every statement is idempotent, and the passwords are
-- set again from the values given, so this is also how a password is changed. The statements carry the passwords: keep
-- log_statement at none (the default) while it runs. docker-compose.postgres.yml runs it through apply-roles.sh.
--
-- Tables made later by the migrations (run as the owner) are granted to the app role by the ALTER DEFAULT PRIVILEGES below:
-- nobody has to run this again after an upgrade.
\set ON_ERROR_STOP on

\if :{?owner_role} \else \set owner_role seshatlas_owner \endif
\if :{?app_role} \else \set app_role seshatlas_app \endif
\if :{?owner_password} \else \set owner_password '' \endif
\if :{?app_password} \else \set app_password '' \endif

SELECT current_database() AS dbname,
       (:'owner_password' = '' OR :'app_password' = '') AS no_password,
       (:'owner_role' = :'app_role') AS same_role \gset

-- A role without a password cannot log in over the network (SCRAM needs a verifier): fail now, not at the first start.
\if :no_password
  DO $$ BEGIN RAISE EXCEPTION 'roles.sql: owner_password and app_password are both required and must not be empty (psql -v owner_password=... -v app_password=...)'; END $$;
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
-- MAINTAIN is not a right to change the schema or to read rows: it lets the role VACUUM, ANALYZE, REINDEX, REPACK and LOCK a table.
GRANT MAINTAIN ON ALL TABLES IN SCHEMA public TO :"app_role";
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO :"app_role";
GRANT SELECT ON ALL TABLES IN SCHEMA drizzle TO :"app_role";
-- ... and what the owner makes from now on.
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_role" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app_role";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_role" IN SCHEMA public GRANT MAINTAIN ON TABLES TO :"app_role";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_role" IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO :"app_role";
ALTER DEFAULT PRIVILEGES FOR ROLE :"owner_role" IN SCHEMA drizzle GRANT SELECT ON TABLES TO :"app_role";

\echo roles.sql: :owner_role owns :dbname and migrates it; :app_role may read and write its tables
