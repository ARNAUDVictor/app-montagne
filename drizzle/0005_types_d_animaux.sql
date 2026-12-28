-- Mâle, femelle et petit deviennent les appellations de chasse. Le mâle du cerf et celui du sanglier gardent leur clé.
UPDATE `points` SET `animal` = CASE `animal`
	WHEN 'chamois_male' THEN 'chamois_bouc'
	WHEN 'chamois_femelle' THEN 'chamois_chevre'
	WHEN 'chamois_petit' THEN 'chamois_cabri'
	WHEN 'cerf_femelle' THEN 'cerf_biche'
	WHEN 'cerf_petit' THEN 'cerf_faon'
	WHEN 'chevreuil_male' THEN 'chevreuil_brocard'
	WHEN 'chevreuil_femelle' THEN 'chevreuil_chevrette'
	WHEN 'chevreuil_petit' THEN 'chevreuil_chevrillard'
	WHEN 'sanglier_femelle' THEN 'sanglier_laie'
	WHEN 'sanglier_petit' THEN 'sanglier_marcassin'
	ELSE `animal`
END
WHERE `animal` IS NOT NULL;
