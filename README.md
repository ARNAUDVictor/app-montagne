# App montagne

Importe les sorties Garmin (randonnée, ski de randonnée, chasse), leurs points GPX et leurs photos.

## Démarrer

Il faut Node.js 22 ou plus et une base MySQL ou MariaDB vide.

```sh
npm install
cp .env.example .env    # puis remplir DATABASE_URL et GARMIN_API_KEY
npm run db:migrate
npm run dev             # http://127.0.0.1:3000
```

L'application n'a pas encore de mot de passe : elle n'écoute que sur la machine locale. Ne pas la mettre en ligne en l'état.

## Importer

- `npm run garmin:sync` récupère toutes les sorties avec la clé personnelle Garmin (créée dans les
  [réglages de Garmin Connect](https://connect.garmin.com/app/settings/personalApiToken)) et affiche la date de la plus ancienne.
- `npm run import -- <fichiers ou dossiers>` accepte les FIT, les GPX et l'archive ZIP de l'export complet Garmin.
- Les deux se font aussi depuis la page d'accueil. Relancer un import ne crée pas de doublon.

Les points GPX isolés et les photos (JPEG, PNG, WebP) s'ajoutent depuis la page d'une sortie.
Les photos sont rangées dans `DATA_DIR`, à sauvegarder avec la base.

## Tester

`npm test` vide la base indiquée dans `.env.test`, dont le nom doit finir par `_test`.
