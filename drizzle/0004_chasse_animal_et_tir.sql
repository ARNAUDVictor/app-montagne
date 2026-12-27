ALTER TABLE `points` ADD `animal` varchar(32);--> statement-breakpoint
ALTER TABLE `points` ADD `shot_from_id` int;--> statement-breakpoint
ALTER TABLE `points` ADD `hit` boolean;--> statement-breakpoint
ALTER TABLE `points` ADD `weapon` varchar(64);--> statement-breakpoint
ALTER TABLE `points` ADD `rounds` int;--> statement-breakpoint
ALTER TABLE `points` ADD CONSTRAINT `points_shot_from_id_points_id_fk` FOREIGN KEY (`shot_from_id`) REFERENCES `points`(`id`) ON DELETE set null ON UPDATE no action;