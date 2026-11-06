CREATE TABLE `consent_records` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_id` text NOT NULL,
	`llm_export` integer NOT NULL,
	`redaction_min` text,
	`recorded_at` text NOT NULL,
	`note` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`entity_id`) REFERENCES `entities`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `consent_records_entity` ON `consent_records` (`entity_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `context_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_type` text NOT NULL,
	`owner_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`provider_version` text NOT NULL,
	`input_hash` text NOT NULL,
	`as_of` text NOT NULL,
	`location` text,
	`payload` text NOT NULL,
	`rendered_text` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `context_snapshots_owner` ON `context_snapshots` (`owner_type`,`owner_id`,`provider_id`);--> statement-breakpoint
CREATE TABLE `entities` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`relationship` text,
	`summary` text NOT NULL,
	`pseudonym` text NOT NULL,
	`pseudonym_key` text NOT NULL,
	`privacy_class` text NOT NULL,
	`is_client` integer NOT NULL,
	`consent` text,
	`gender` text,
	`birth` text,
	`birth_lunar` text,
	`client` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `entities_id_unique` ON `entities` (`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `entities_pseudonym` ON `entities` (`user_id`,`pseudonym_key`);--> statement-breakpoint
CREATE INDEX `entities_name` ON `entities` (`user_id`,`name_key`,`id`);--> statement-breakpoint
CREATE INDEX `entities_deleted` ON `entities` (`deleted_at`);--> statement-breakpoint
CREATE TABLE `entity_aliases` (
	`entity_id` text NOT NULL,
	`alias` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`entity_id`, `alias`),
	FOREIGN KEY (`entity_id`) REFERENCES `entities`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `entity_links` (
	`entity_id` text NOT NULL,
	`target_id` text NOT NULL,
	`relation` text NOT NULL,
	`note` text,
	`position` integer NOT NULL,
	PRIMARY KEY(`entity_id`, `target_id`, `relation`),
	FOREIGN KEY (`entity_id`) REFERENCES `entities`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target_id`) REFERENCES `entities`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `entity_links_target` ON `entity_links` (`target_id`);--> statement-breakpoint
CREATE TABLE `entity_stories` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_id` text NOT NULL,
	`date` text NOT NULL,
	`text` text NOT NULL,
	`tags` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`entity_id`) REFERENCES `entities`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `entity_stories_entity` ON `entity_stories` (`entity_id`,`date`);--> statement-breakpoint
CREATE TABLE `pseudonym_counters` (
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`next` integer NOT NULL,
	PRIMARY KEY(`user_id`, `type`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `reading_mentions` (
	`reading_id` text NOT NULL,
	`entity_id` text NOT NULL,
	`position` integer NOT NULL,
	PRIMARY KEY(`reading_id`, `entity_id`),
	FOREIGN KEY (`reading_id`) REFERENCES `readings`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`entity_id`) REFERENCES `entities`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `reading_mentions_entity` ON `reading_mentions` (`entity_id`);