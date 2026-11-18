CREATE TABLE `identities` (
	`user_id` text NOT NULL,
	`provider` text NOT NULL,
	`subject` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `identities_provider_subject` ON `identities` (`provider`,`subject`);--> statement-breakpoint
CREATE TABLE `instance_settings` (
	`id` text PRIMARY KEY NOT NULL,
	`backup_enabled` integer DEFAULT true NOT NULL,
	`backup_time` text DEFAULT '03:30' NOT NULL,
	`backup_keep` integer DEFAULT 7 NOT NULL,
	`default_tz` text NOT NULL,
	`default_locale` text DEFAULT 'en' NOT NULL,
	`default_quota_bytes` integer,
	`mcp_available` integer,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `invites` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`role` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text NOT NULL,
	`expires_ms` integer NOT NULL,
	`used_at` text,
	`used_by` text,
	`revoked_at` text,
	FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invites_token_hash_unique` ON `invites` (`token_hash`);--> statement-breakpoint
CREATE INDEX `invites_created_by` ON `invites` (`created_by`);--> statement-breakpoint
ALTER TABLE `tombstones` ADD `user_id` text;--> statement-breakpoint
ALTER TABLE `users` ADD `username` text;--> statement-breakpoint
ALTER TABLE `users` ADD `username_key` text;--> statement-breakpoint
ALTER TABLE `users` ADD `role` text DEFAULT 'member' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `status` text DEFAULT 'active' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `last_login_ms` integer;--> statement-breakpoint
ALTER TABLE `users` ADD `quota_bytes` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_key` ON `users` (`username_key`);--> statement-breakpoint
-- Backfill (MU.1): every account that exists before accounts do is the instance owner. Usernames and the instance_settings row
-- are filled by the boot step in TypeScript (auth/accounts.ts), which can fold and de-duplicate.
UPDATE `users` SET `role` = 'admin';--> statement-breakpoint
UPDATE `tombstones` SET `user_id` = (SELECT min(`id`) FROM `users`) WHERE (SELECT count(*) FROM `users`) = 1;
