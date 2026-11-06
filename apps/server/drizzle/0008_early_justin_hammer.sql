CREATE TABLE `user_prompts` (
	`user_id` text PRIMARY KEY NOT NULL,
	`doc` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
