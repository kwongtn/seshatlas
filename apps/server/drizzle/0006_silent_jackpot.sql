CREATE TABLE `client_scope_usage` (
	`client_id` text NOT NULL,
	`scope` text NOT NULL,
	`call_count` integer NOT NULL,
	`last_used_ms` integer NOT NULL,
	PRIMARY KEY(`client_id`, `scope`),
	FOREIGN KEY (`client_id`) REFERENCES `oauth_clients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `permission_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL,
	`scopes` text NOT NULL,
	`scopes_key` text NOT NULL,
	`tool` text NOT NULL,
	`status` text NOT NULL,
	`count` integer NOT NULL,
	`first_seen_ms` integer NOT NULL,
	`last_seen_ms` integer NOT NULL,
	`expires_ms` integer NOT NULL,
	`muted_until_ms` integer,
	`decided_ms` integer,
	FOREIGN KEY (`client_id`) REFERENCES `oauth_clients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `permission_requests_client_scopes` ON `permission_requests` (`client_id`,`scopes_key`);--> statement-breakpoint
CREATE INDEX `permission_requests_status` ON `permission_requests` (`status`,`last_seen_ms`);--> statement-breakpoint
ALTER TABLE `oauth_clients` ADD `requested_scopes` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `oauth_requests` ADD `scope_defaulted` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `mcp_enabled` integer DEFAULT false NOT NULL;
--> statement-breakpoint
-- Apps that existed before this column asked for what they were granted.
UPDATE `oauth_clients` SET `requested_scopes` = `scopes`;
