ALTER TABLE `oauth_requests` ADD `user_id` text;--> statement-breakpoint
CREATE INDEX `oauth_requests_user` ON `oauth_requests` (`user_id`);--> statement-breakpoint
-- Backfill (MU.4): MCP used to be one switch in the first account's settings. It is now the instance level (an administrator's)
-- and each account's own level. An instance that has MCP on today keeps it on at both levels: the instance row follows the
-- account switches once, where the row exists (a database that already ran 0014); `bootAccounts` seeds a row that does not exist yet.
UPDATE `instance_settings` SET `mcp_available` = 1 WHERE `mcp_available` IS NULL AND EXISTS (SELECT 1 FROM `settings` WHERE `mcp_enabled` = 1);
