# Installer l'application sur le serveur

Prévu pour un petit VPS (1 processeur, 4 Go de mémoire) avec Docker et Docker Compose. L'application tourne dans
deux conteneurs à elle (`app` et `db`), limités à 1,5 Go de mémoire en tout. Elle n'occupe qu'un port, visible du
serveur seulement : `127.0.0.1:3010`. Elle ne modifie rien d'autre sur la machine.

À décider avant de commencer : le nom de domaine (par exemple `sorties.exemple.fr`) et, si 3010 est pris, un autre port.

## 1. Récupérer le code

Le dépôt est privé : utiliser une clé de déploiement GitHub en lecture seule.

```sh
git clone git@github.com:ARNAUDVictor/app-montagne.git && cd app-montagne
mkdir -p data && sudo chown 1000:1000 data
```

## 2. Régler

Créer un fichier `.env`, lisible de son seul propriétaire (`umask 077; touch .env`), avec :

| Variable | Valeur |
|---|---|
| `DB_PASSWORD` | Mot de passe de la base, lettres et chiffres seulement : `openssl rand -hex 24` |
| `APP_PORT` | Facultatif, 3010 par défaut |
| `GARMIN_API_KEY` | Clé créée dans les [réglages de Garmin Connect](https://connect.garmin.com/app/settings/personalApiToken) |
| `GARMIN_SYNC_HOURS` | Facultatif, 6 par défaut ; 0 pour désactiver la synchronisation automatique |

Victor choisit ensuite le mot de passe du site, dans un terminal et pas dans une conversation. Douze caractères au
moins, rien ne s'affiche pendant la saisie :

```sh
docker build --target build -t app-montagne-outils .
echo "Mot de passe du site, puis Entrée :"
docker run --rm -it app-montagne-outils npm run -s password | tr -d '\r' | grep -E '^(APP_PASSWORD_HASH|SESSION_SECRET)=' >> .env
grep -c -E '^(APP_PASSWORD_HASH|SESSION_SECRET)=' .env    # doit afficher 2, sinon le mot de passe était trop court
```

Pour changer de mot de passe, remplacer ces deux lignes et relancer l'étape 3. Tous les appareils sont alors déconnectés.

## 3. Démarrer

```sh
docker compose up -d --build
docker compose ps          # les deux services doivent être « healthy »
```

La base est créée et mise à jour au démarrage. La première synchronisation Garmin part environ dix secondes après.

## 4. Exposer le site en HTTPS

Ajouter le site au serveur web déjà en place, sans toucher aux autres. Trois points comptent : HTTPS est obligatoire
(sinon la connexion ne tient pas), les envois doivent être acceptés jusqu'à 100 Mo, et l'adresse du visiteur doit
être transmise, car elle sert à limiter les essais de mot de passe.

Caddy :

```
sorties.exemple.fr {
    reverse_proxy 127.0.0.1:3010
}
```

nginx, dans le bloc `server` en HTTPS :

```
client_max_body_size 100m;
location / {
    proxy_pass http://127.0.0.1:3010;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 120s;
}
```

## 5. Sauvegarder

`deploy/backup.sh` enregistre la base dans `backups/` et garde 14 jours. À lancer chaque nuit par cron :

```
15 3 * * * /chemin/vers/app-montagne/deploy/backup.sh
```

Ces copies restent sur le même serveur. Pour survivre à une panne du VPS, `backups/`, `data/` (les photos) et `.env`
doivent aussi être copiés ailleurs régulièrement.

Restaurer remplace tout le contenu actuel de la base :

```sh
docker compose stop app
gunzip -c backups/montagne-AAAA-MM-JJ.sql.gz | docker compose exec -T db sh -c 'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb -umontagne montagne'
docker compose start app
```

## 6. Mettre à jour

```sh
deploy/backup.sh && git pull && docker compose up -d --build
```

## Vérifier

- `https://sorties.exemple.fr` renvoie vers la page de connexion, et `curl http://ADRESSE_IP:3010` depuis l'extérieur échoue.
- Après connexion, l'accueil indique la date de la dernière synchronisation Garmin, ou la raison de l'échec.
- `docker compose logs app` ne montre pas d'erreur.
