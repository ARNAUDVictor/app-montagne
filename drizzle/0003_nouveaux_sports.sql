-- Range dans les nouveaux sports les sorties restées en « autre », avec les mêmes règles que toSport().
-- Un sport choisi à la main n'est pas modifié ; les sports déjà reconnus avant restent tels quels.
UPDATE `activities`
JOIN (SELECT `id` AS `source_id`, REGEXP_REPLACE(LOWER(`source_sport`), '[^a-z]', '') AS `s` FROM `activities`) AS `source` ON `source_id` = `id`
SET `sport` = CASE
	WHEN `s` REGEXP 'hunting|chasse|hiking|randonn|skitour|skimountaineering|skiderando' THEN 'autre'
	WHEN `s` REGEXP 'backcountry' AND `s` REGEXP 'ski|snowboard' THEN 'autre'
	WHEN `s` REGEXP 'snowshoe|raquettes' THEN 'raquettes'
	WHEN `s` REGEXP 'trailrun|runningtrail|^trail$' THEN 'trail'
	WHEN `s` REGEXP 'alpineski|downhillski|resortski|snowboard|skialpin$|skidepiste' THEN 'ski_alpin'
	WHEN `s` REGEXP 'motor|transition' THEN 'autre'
	WHEN `s` REGEXP 'cycling|cyclisme|cyclocross|biking|ebike|mtb|vtt|bmx|virtualride|^velo' THEN 'velo'
	WHEN `s` REGEXP 'running|jogging|coursea?pied|^run$|(virtual|ultra|obstacle)run' THEN 'course'
	ELSE 'autre'
END
WHERE `sport` = 'autre' AND `source_sport` IS NOT NULL;
