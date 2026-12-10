-- The PostgreSQL search tables (ADR-0140 decision 4, ADR-0150). PostgreSQL only: SQLite keeps its FTS5 tables
-- (drizzle/0001_fts.sql, 0003_entities_fts.sql), so this migration has no SQLite twin (PG_ONLY in scripts/db-generate.mjs).
-- One row per reading and per entity (seq = readings.seq / entities.seq, as the FTS5 rowid), the FTS5 columns as written
-- (U+0000 removed) and `doc`, the fields folded by foldForSearch and joined with a line feed. Derived data: written by
-- apps/server/src/search (indexReading, indexEntity), rebuilt by rebuildSearch, never copied by the dump tool.
-- pg_trgm is a trusted extension (the database owner may create it); its GIN indexes serve tokens of 3+ code points.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE TABLE "readings_search" (
	"seq" bigint PRIMARY KEY NOT NULL,
	"question" text NOT NULL,
	"context_notes" text NOT NULL,
	"tags" text NOT NULL,
	"cards" text NOT NULL,
	"interpretations" text NOT NULL,
	"entities" text NOT NULL,
	"doc" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entities_search" (
	"seq" bigint PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"aliases" text NOT NULL,
	"summary" text NOT NULL,
	"stories" text NOT NULL,
	"doc" text NOT NULL
);
--> statement-breakpoint
CREATE INDEX "readings_search_doc_trgm" ON "readings_search" USING gin ("doc" gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX "entities_search_doc_trgm" ON "entities_search" USING gin ("doc" gin_trgm_ops);
