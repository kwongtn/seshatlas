-- Full-text index over entities (SPEC §14.2, ADR-0008): one row per entity, rowid = entities.seq.
-- `stories` holds live stories only. Rows are rewritten by the server's entity write paths.
CREATE VIRTUAL TABLE `entities_fts` USING fts5(
	name,
	aliases,
	summary,
	stories,
	tokenize = 'trigram remove_diacritics 1'
);
--> statement-breakpoint
-- readings_fts gains `entities`: names and aliases of the reading's live querent, reader and mentions
-- (SPEC §8.5). FTS5 cannot add a column, so the table is rebuilt; existing rows keep their text (no
-- reading referenced an entity before M3, so `entities` starts empty).
CREATE VIRTUAL TABLE `readings_fts_m3` USING fts5(
	question,
	context_notes,
	tags,
	cards,
	interpretations,
	entities,
	tokenize = 'trigram remove_diacritics 1'
);
--> statement-breakpoint
INSERT INTO `readings_fts_m3`(rowid, question, context_notes, tags, cards, interpretations, entities)
	SELECT rowid, question, context_notes, tags, cards, interpretations, '' FROM `readings_fts`;
--> statement-breakpoint
DROP TABLE `readings_fts`;
--> statement-breakpoint
ALTER TABLE `readings_fts_m3` RENAME TO `readings_fts`;
