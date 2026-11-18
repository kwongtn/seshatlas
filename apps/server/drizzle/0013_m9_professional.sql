CREATE TABLE `consent_texts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`version` integer NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`text_hash` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `consent_texts_user_version` ON `consent_texts` (`user_id`,`version`);--> statement-breakpoint
CREATE TABLE `reports` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`reading_id` text NOT NULL,
	`entity_id` text NOT NULL,
	`template_version` integer NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`created_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reading_id`) REFERENCES `readings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `reports_reading` ON `reports` (`user_id`,`reading_id`);--> statement-breakpoint
CREATE INDEX `reports_entity` ON `reports` (`user_id`,`entity_id`);--> statement-breakpoint
ALTER TABLE `consent_records` ADD `text_version` integer;--> statement-breakpoint
ALTER TABLE `consent_records` ADD `text_hash` text;--> statement-breakpoint
ALTER TABLE `consent_records` ADD `channel` text;