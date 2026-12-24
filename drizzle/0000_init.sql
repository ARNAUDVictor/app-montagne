CREATE TABLE `activities` (
	`id` int AUTO_INCREMENT NOT NULL,
	`garmin_id` bigint,
	`file_hash` varchar(64),
	`name` varchar(255) NOT NULL,
	`sport` varchar(32) NOT NULL,
	`source_sport` varchar(64),
	`started_at` datetime NOT NULL,
	`duration_s` double,
	`moving_s` double,
	`distance_m` double,
	`ascent_m` double,
	`descent_m` double,
	`min_alt_m` double,
	`max_alt_m` double,
	CONSTRAINT `activities_id` PRIMARY KEY(`id`),
	CONSTRAINT `activities_garmin_id` UNIQUE(`garmin_id`),
	CONSTRAINT `activities_file_hash` UNIQUE(`file_hash`)
);
--> statement-breakpoint
CREATE TABLE `photos` (
	`id` int AUTO_INCREMENT NOT NULL,
	`activity_id` int NOT NULL,
	`point_id` int,
	`file_key` varchar(64) NOT NULL,
	`original_name` varchar(255) NOT NULL,
	`mime` varchar(32) NOT NULL,
	`lat` double,
	`lon` double,
	CONSTRAINT `photos_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `points` (
	`id` int AUTO_INCREMENT NOT NULL,
	`activity_id` int NOT NULL,
	`kind` varchar(16) NOT NULL,
	`name` varchar(255) NOT NULL,
	`lat` double NOT NULL,
	`lon` double NOT NULL,
	`alt_m` double,
	`recorded_at` datetime,
	`note` text,
	CONSTRAINT `points_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `tracks` (
	`activity_id` int NOT NULL,
	`points` longtext NOT NULL,
	`overview` longtext NOT NULL,
	CONSTRAINT `tracks_activity_id` PRIMARY KEY(`activity_id`)
);
--> statement-breakpoint
ALTER TABLE `photos` ADD CONSTRAINT `photos_activity_id_activities_id_fk` FOREIGN KEY (`activity_id`) REFERENCES `activities`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `photos` ADD CONSTRAINT `photos_point_id_points_id_fk` FOREIGN KEY (`point_id`) REFERENCES `points`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `points` ADD CONSTRAINT `points_activity_id_activities_id_fk` FOREIGN KEY (`activity_id`) REFERENCES `activities`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `tracks` ADD CONSTRAINT `tracks_activity_id_activities_id_fk` FOREIGN KEY (`activity_id`) REFERENCES `activities`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `activities_started_at` ON `activities` (`started_at`);