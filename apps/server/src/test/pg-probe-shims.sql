-- PROBE ONLY, NOT A FIX (docs/handoffs/m11-pg-triage.md). SQLite's JSON and string functions as PostgreSQL functions, so the
-- portable suite runs past the product SQL that M11.2 has yet to port and shows what fails behind it.
--   SESHATLAS_TEST_PG_TEMPLATE_SQL=apps/server/src/test/pg-probe-shims.sql corepack pnpm test:pg
-- Loaded into the run's template database only; the product never gets these functions. json_each reads arrays only.
CREATE FUNCTION json_extract(doc text, path text) RETURNS text LANGUAGE sql IMMUTABLE AS
$$ SELECT jsonb_path_query_first(doc::jsonb, path::jsonpath) #>> '{}' $$;
CREATE FUNCTION instr(s text, sub text) RETURNS integer LANGUAGE sql IMMUTABLE AS
$$ SELECT position(sub in s) $$;
CREATE FUNCTION json_each(doc text) RETURNS TABLE(key text, value text) LANGUAGE sql IMMUTABLE AS
$$ SELECT (t.ord - 1)::text, t.v #>> '{}' FROM jsonb_array_elements(doc::jsonb) WITH ORDINALITY AS t(v, ord) $$;
