# App montagne

Importe les sorties Garmin (randonnée, trail, course à pied, raquettes, ski, vélo, chasse), leurs points GPX et leurs photos.

## Démarrer

Il faut Node.js 22 ou plus et une base MySQL ou MariaDB vide.

```sh
npm install
cp .env.example .env    # puis remplir DATABASE_URL et GARMIN_API_KEY
npm run -s password >> .env
npm run dev             # http://127.0.0.1:3000, met aussi la base à jour
```

Pour l'installer sur un serveur, voir [DEPLOIEMENT.md](DEPLOIEMENT.md).

## Importer

- `npm run garmin:sync` récupère toutes les sorties avec la clé personnelle Garmin (créée dans les
  [réglages de Garmin Connect](https://connect.garmin.com/app/settings/personalApiToken)) et affiche la date de la plus ancienne.
- `npm run import -- <fichiers ou dossiers>` accepte les FIT, les GPX et l'archive ZIP de l'export complet Garmin.
- Les deux se font aussi depuis la page « Importer ». Relancer un import ne crée pas de doublon.
- Quand l'application tourne, elle synchronise Garmin toutes les 6 heures (`GARMIN_SYNC_HOURS`).

Les points GPX isolés et les photos (JPEG, PNG, WebP) s'ajoutent depuis la page d'une sortie.
Un point peut aussi se poser directement sur la carte : sa position est alors envoyée à l'IGN, qui donne l'altitude du terrain.
Les points de tir ne s'ajoutent qu'à une sortie de chasse ; le sport se change sur sa page.
On y indique aussi l'animal (chamois, cerf, chevreuil ou sanglier) et son type (bouc, biche, brocard, laie…), qui donnent l'icône du point sur la carte.
Un « point de l'animal » relié à un « point de tir » donne la distance, le dénivelé, l'angle et la direction du tir.
Le lien se fait tout seul quand la sortie n'a qu'un point de tir. L'arme se choisit sur le point de tir, l'animal sur le sien. Le résultat et le nombre de coups se saisissent sur la même page ;
le dashboard, filtré sur la chasse, en fait le bilan par saison (du 1er juillet au 30 juin).
Les photos sont rangées dans `DATA_DIR`, à sauvegarder avec la base.

## Tester

`npm test` vide la base indiquée dans `.env.test`, dont le nom doit finir par `_test`.
