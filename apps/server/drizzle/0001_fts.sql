-- Full-text index over readings (SPEC §8.5, ADR-0008). One row per reading, rowid = readings.seq.
-- `interpretations` holds accepted, non-deleted interpretation bodies only (P10); `cards` holds the
-- drawn cards' names in every installed locale. Rows are rewritten by the server's write paths.
CREATE VIRTUAL TABLE `readings_fts` USING fts5(
	question,
	context_notes,
	tags,
	cards,
	interpretations,
	tokenize = 'trigram remove_diacritics 1'
);
