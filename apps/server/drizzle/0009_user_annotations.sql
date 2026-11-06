CREATE TABLE `user_annotations` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`pack_id` text NOT NULL,
	`ref` text NOT NULL,
	`locale` text,
	`name` text,
	`note` text,
	`review` text DEFAULT 'none' NOT NULL,
	`review_note` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_annotations_target` ON `user_annotations` (`user_id`,`kind`,`pack_id`,`ref`,`locale`);--> statement-breakpoint
CREATE UNIQUE INDEX `user_annotations_any_locale` ON `user_annotations` (`user_id`,`kind`,`pack_id`,`ref`) WHERE "user_annotations"."locale" IS NULL;--> statement-breakpoint
CREATE INDEX `user_annotations_pack` ON `user_annotations` (`user_id`,`pack_id`);