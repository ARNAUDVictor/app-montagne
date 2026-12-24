CREATE TABLE `sync_status` (
	`id` int NOT NULL,
	`last_run_at` datetime,
	`last_ok_at` datetime,
	`error` text,
	CONSTRAINT `sync_status_id` PRIMARY KEY(`id`)
);
