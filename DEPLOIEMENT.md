# Installer l'application sur le serveur

Prévu pour un petit VPS (1 processeur, 4 Go de mémoire) avec Docker et Docker Compose. L'application tourne dans
deux conteneurs à elle (`app` et `db`), limités à 1,5 Go de mémoire en tout. Elle n'occupe qu'un port, visible du
serveur seulement : `127.0.0.1:3010`. Elle ne modifie rien d'autre sur la machine.

À décider avant de commencer : le nom de domaine (par exemple `sorties.exemple.fr`) et, si 3010 est pris, un autre port.

## 1. Récupérer le code

```sh
git clone https://github.com/ARNAUDVictor/app-montagne.git && cd app-montagne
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
| `IGN_API_KEY` | Facultatif. Clé personnelle [cartes.gouv.fr](https://cartes.gouv.fr) donnant accès aux « Cartes IGN », pour afficher la TOP25 ; sans elle, le fond est le Plan IGN. Le navigateur la reçoit une fois connecté, et le site n'envoie pas de Referer : ne pas la restreindre par Referer. |

Choisir ensuite le mot de passe du site, dans un terminal et pas dans une conversation. Douze caractères au moins,
rien ne s'affiche pendant la saisie :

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
être transmise, car elle sert à limiter les essais de mot de passe. Un envoi plus gros est refusé par l'application.

Caddy :

```
sorties.exemple.fr {
    reverse_proxy 127.0.0.1:3010
}
```

nginx, dans le bloc `server` en HTTPS. Seule l'adresse `/envoi` accepte de gros fichiers, et sans les stocker d'abord :
l'application peut ainsi refuser un inconnu avant que son envoi ne remplisse le disque.

```
client_max_body_size 200k;
proxy_set_header Host $host;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_read_timeout 120s;
location = /envoi {
    client_max_body_size 100m;
    proxy_request_buffering off;
    proxy_http_version 1.1;
    proxy_pass http://127.0.0.1:3010;
}
location / {
    proxy_pass http://127.0.0.1:3010;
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

### Mise en ligne automatique

**Tout envoi sur `main` part en ligne tout seul si les tests réussissent.** Sur une autre branche, seuls les tests sont
lancés.

1. GitHub (`.github/workflows/mise-en-ligne.yml`) lance les tests, construit l'image, la démarre avec une base vide,
   puis la publie sur ghcr.io sous le numéro du commit et l'étiquette `production`.
2. Le serveur regarde toutes les 5 minutes si `production` a changé. GitHub n'a aucun accès au serveur.
3. Le serveur sauvegarde la base et les photos, restaure cette sauvegarde dans une base temporaire et y essaie la
   nouvelle version, migrations comprises. Il ne l'installe que si elle démarre et qu'aucune sortie, aucun point et
   aucune photo ne manque.
4. Après l'installation, il contrôle `/sante` et les autres sites du serveur. En cas d'échec, il remet la version
   précédente, sauf si la base a déjà changé de format : il s'arrête alors et demande une intervention. Une version en
   échec n'est pas retentée.
5. GitHub attend que le site annonce le nouveau commit. Sinon il échoue, et prévient par e-mail.

Rien n'est installé entre 1 h 50 et 5 h, à cause des sauvegardes de nuit. `compose.yaml` et le dossier `deploy/` ne sont
jamais mis à jour automatiquement : une version publiée ne peut pas s'accorder plus de droits sur le serveur.

Installer, en root, avec l'application dans `/opt/app-montagne`, les sites Caddy dans `/opt/proxy/sites` et un réseau
Docker `app-montagne_front` partagé avec le proxy :

```sh
install -m 644 deploy/serveur/compose.override.yaml /opt/app-montagne/
install -m 755 deploy/essai.sh /usr/local/sbin/app-montagne-essai
install -m 755 deploy/serveur/sauvegarde.sh /usr/local/sbin/app-montagne-sauvegarde
install -m 755 deploy/serveur/deploiement.sh /usr/local/sbin/app-montagne-deploiement
install -m 644 deploy/serveur/app-montagne-sauvegarde.cron /etc/cron.d/app-montagne-sauvegarde
install -m 644 deploy/serveur/app-montagne-deploiement.service deploy/serveur/app-montagne-deploiement.timer /etc/systemd/system/
systemctl daemon-reload && systemctl enable --now app-montagne-deploiement.timer
```

Si l'image est privée sur ghcr.io, le serveur doit aussi être connecté : `docker login ghcr.io`, avec un jeton
`read:packages`. Pour l'étape 5, créer dans le dépôt GitHub le secret `ADRESSE_SITE` (`https://sorties.exemple.fr`).

- Suivre : `journalctl -u app-montagne-deploiement`, et `/var/lib/app-montagne-deploiement/historique`.
- Retenter une version écartée : `app-montagne-deploiement --retenter`.
- Suspendre : `systemctl disable --now app-montagne-deploiement.timer`.

## Vérifier

- `https://sorties.exemple.fr` renvoie vers la page de connexion, et `curl http://ADRESSE_IP:3010` depuis l'extérieur échoue.
- Après connexion, la page « Importer » indique la date de la dernière synchronisation Garmin, ou la raison de l'échec.
- `docker compose logs app` ne montre pas d'erreur.
