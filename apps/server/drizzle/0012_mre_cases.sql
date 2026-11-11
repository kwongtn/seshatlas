CREATE TABLE `rectification_case_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`revision` integer NOT NULL,
	`snapshot` text NOT NULL,
	`reason` text,
	`created_at` text NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `rectification_cases`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rectification_case_revisions_case` ON `rectification_case_revisions` (`case_id`,`revision`);--> statement-breakpoint
CREATE TABLE `rectification_cases` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`entity_id` text,
	`title` text NOT NULL,
	`answers` text NOT NULL,
	`settings` text NOT NULL,
	`engine_version` text NOT NULL,
	`packs` text NOT NULL,
	`selection` text,
	`notes` text NOT NULL,
	`status` text NOT NULL,
	`summary` text,
	`input_hash` text,
	`revision` integer NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`updated_ms` integer NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`entity_id`) REFERENCES `entities`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `rectification_cases_user` ON `rectification_cases` (`user_id`,`updated_ms`,`id`);--> statement-breakpoint
CREATE INDEX `rectification_cases_entity` ON `rectification_cases` (`entity_id`);--> statement-breakpoint
CREATE INDEX `rectification_cases_deleted` ON `rectification_cases` (`deleted_at`);