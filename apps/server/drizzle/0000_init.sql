CREATE TABLE `attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`owner_type` text NOT NULL,
	`owner_id` text NOT NULL,
	`kind` text NOT NULL,
	`mime` text NOT NULL,
	`bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`ext` text NOT NULL,
	`width` integer,
	`height` integer,
	`caption` text,
	`exif_stripped` integer NOT NULL,
	`created_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `attachments_owner` ON `attachments` (`owner_type`,`owner_id`);--> statement-breakpoint
CREATE INDEX `attachments_sha` ON `attachments` (`sha256`);--> statement-breakpoint
CREATE TABLE `audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text,
	`details` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `audit_events_target` ON `audit_events` (`target_type`,`target_id`);--> statement-breakpoint
CREATE TABLE `export_records` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`reading_id` text,
	`reading_revision` integer,
	`entity_ids` text NOT NULL,
	`variant` text NOT NULL,
	`redaction_profile` text NOT NULL,
	`destination` text NOT NULL,
	`bundle_hash` text NOT NULL,
	`bytes` integer NOT NULL,
	`prompt_ref` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reading_id`) REFERENCES `readings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `export_records_reading` ON `export_records` (`reading_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `followups` (
	`id` text PRIMARY KEY NOT NULL,
	`reading_id` text NOT NULL,
	`prediction_id` text,
	`recorded_at` text NOT NULL,
	`recorded_ms` integer NOT NULL,
	`outcome` text NOT NULL,
	`text` text NOT NULL,
	`rating` integer,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`reading_id`) REFERENCES `readings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`prediction_id`) REFERENCES `predictions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `followups_reading` ON `followups` (`reading_id`,`recorded_ms`);--> statement-breakpoint
CREATE INDEX `followups_prediction` ON `followups` (`prediction_id`);--> statement-breakpoint
CREATE TABLE `interpretations` (
	`id` text PRIMARY KEY NOT NULL,
	`reading_id` text NOT NULL,
	`reading_revision` integer NOT NULL,
	`author` text NOT NULL,
	`author_type` text NOT NULL,
	`provider` text,
	`channel` text NOT NULL,
	`status` text NOT NULL,
	`status_changed_at` text,
	`body_markdown` text NOT NULL,
	`structured` text,
	`trailer_error` text,
	`prompt_ref` text,
	`export_record_id` text,
	`language` text NOT NULL,
	`rating` integer,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`reading_id`) REFERENCES `readings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`export_record_id`) REFERENCES `export_records`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `interpretations_reading` ON `interpretations` (`reading_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `pack_overlays` (
	`user_id` text NOT NULL,
	`deck_id` text NOT NULL,
	`doc` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `deck_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `packs` (
	`pack_id` text NOT NULL,
	`version` text NOT NULL,
	`kind` text NOT NULL,
	`source` text NOT NULL,
	`installed_at` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`checksum` text NOT NULL,
	`manifest` text NOT NULL,
	`loaded` text NOT NULL,
	`dir` text NOT NULL,
	PRIMARY KEY(`pack_id`, `version`)
);
--> statement-breakpoint
CREATE INDEX `packs_kind` ON `packs` (`kind`);--> statement-breakpoint
CREATE TABLE `placements` (
	`id` text PRIMARY KEY NOT NULL,
	`reading_id` text NOT NULL,
	`role` text NOT NULL,
	`position_key` text,
	`clarifies` text,
	`card_ref` text NOT NULL,
	`deck_override` text,
	`rotation_deg` real NOT NULL,
	`orientation_key` text NOT NULL,
	`canonical` text,
	`sequence` integer NOT NULL,
	`face_down` integer NOT NULL,
	`note` text,
	FOREIGN KEY (`reading_id`) REFERENCES `readings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `placements_reading` ON `placements` (`reading_id`,`sequence`);--> statement-breakpoint
CREATE INDEX `placements_card` ON `placements` (`card_ref`);--> statement-breakpoint
CREATE INDEX `placements_canonical` ON `placements` (`canonical`);--> statement-breakpoint
CREATE TABLE `predictions` (
	`id` text PRIMARY KEY NOT NULL,
	`interpretation_id` text NOT NULL,
	`reading_id` text NOT NULL,
	`text` text NOT NULL,
	`horizon` text NOT NULL,
	`confidence` real,
	`check_in_at` text,
	`check_in_ms` integer,
	`status` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`interpretation_id`) REFERENCES `interpretations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`reading_id`) REFERENCES `readings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `predictions_interpretation` ON `predictions` (`interpretation_id`);--> statement-breakpoint
CREATE INDEX `predictions_reading` ON `predictions` (`reading_id`);--> statement-breakpoint
CREATE INDEX `predictions_check_in` ON `predictions` (`status`,`check_in_ms`);--> statement-breakpoint
CREATE TABLE `reading_tags` (
	`reading_id` text NOT NULL,
	`name` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`reading_id`, `name`),
	FOREIGN KEY (`reading_id`) REFERENCES `readings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `reading_tags_name` ON `reading_tags` (`name`);--> statement-breakpoint
CREATE TABLE `readings` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`status` text NOT NULL,
	`method` text NOT NULL,
	`occurred_at` text NOT NULL,
	`occurred_ms` integer NOT NULL,
	`tz` text NOT NULL,
	`location` text,
	`querent` text NOT NULL,
	`querent_key` text NOT NULL,
	`reader` text NOT NULL,
	`question` text NOT NULL,
	`question_category` text,
	`context_notes` text NOT NULL,
	`deck_ref` text,
	`deck_id` text,
	`spread_ref` text,
	`spread_id` text,
	`cast` text,
	`mentions` text NOT NULL,
	`privacy` text NOT NULL,
	`session` text,
	`revision` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `readings_id_unique` ON `readings` (`id`);--> statement-breakpoint
CREATE INDEX `readings_timeline` ON `readings` (`user_id`,`occurred_ms`,`id`);--> statement-breakpoint
CREATE INDEX `readings_deck` ON `readings` (`deck_id`);--> statement-breakpoint
CREATE INDEX `readings_spread` ON `readings` (`spread_id`);--> statement-breakpoint
CREATE INDEX `readings_deleted` ON `readings` (`deleted_at`);--> statement-breakpoint
CREATE TABLE `revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`reading_id` text NOT NULL,
	`revision` integer NOT NULL,
	`snapshot` text NOT NULL,
	`reason` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`reading_id`) REFERENCES `readings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `revisions_reading` ON `revisions` (`reading_id`,`revision`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`created_ms` integer NOT NULL,
	`last_seen_ms` integer NOT NULL,
	`expires_ms` integer NOT NULL,
	`user_agent` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`ics_feed_id` text,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `tags` (
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`color` text,
	`description` text,
	PRIMARY KEY(`user_id`, `name`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `tombstones` (
	`id` text PRIMARY KEY NOT NULL,
	`record_type` text NOT NULL,
	`record_id` text NOT NULL,
	`purged_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `tombstones_record` ON `tombstones` (`record_type`,`record_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`passphrase_hash` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
