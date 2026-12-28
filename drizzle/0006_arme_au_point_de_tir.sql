-- L'arme se note sur le point de tir, plus sur l'animal. Une arme différente de celle du tir reste sur l'animal.
UPDATE `points` AS `tir` JOIN (
  SELECT `shot_from_id`, MIN(`weapon`) AS `weapon` FROM `points` WHERE `shot_from_id` IS NOT NULL AND `weapon` IS NOT NULL GROUP BY `shot_from_id`
) AS `animal` ON `animal`.`shot_from_id` = `tir`.`id` SET `tir`.`weapon` = `animal`.`weapon` WHERE `tir`.`weapon` IS NULL;
--> statement-breakpoint
UPDATE `points` AS `animal` JOIN `points` AS `tir` ON `tir`.`id` = `animal`.`shot_from_id` SET `animal`.`weapon` = NULL WHERE `animal`.`weapon` = `tir`.`weapon`;
