#!/bin/bash
# Sauvegarde de la base et des photos, 14 gardées. L'application reste en ligne.
#   app-montagne-sauvegarde [dossier] [nom], par défaut /var/backups/app-montagne et la date du jour
set -euo pipefail
umask 077
app=/opt/app-montagne
dest=${1:-/var/backups/app-montagne}
nom=${2:-$(date +%F)}
mkdir -p "$dest"
chmod 700 "$dest"
exec 9> "$dest/.verrou"
flock -n 9 || { echo "Une sauvegarde est déjà en cours."; exit 1; }
tmp="$dest/.en-cours"
rm -rf "$tmp"
mkdir "$tmp"
cd "$app"
# La base d'abord : une photo est écrite sur le disque avant d'être inscrite en base.
docker compose exec -T db sh -c 'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb-dump --single-transaction -umontagne montagne' > "$tmp/base.sql"
[[ $(tail -n 1 "$tmp/base.sql") == *"Dump completed"* ]]
gzip "$tmp/base.sql"
# Les photos inchangées sont des liens vers la sauvegarde précédente : elles n'occupent la place qu'une fois.
precedente=$(find "$dest" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??*' ! -name "$nom" | sort | tail -n 1)
rsync -a ${precedente:+--link-dest="$precedente/data"} "$app/data/" "$tmp/data/"
rm -rf "${dest:?}/$nom"
mv "$tmp" "$dest/$nom"
find "$dest" -mindepth 1 -maxdepth 1 -type d -name '20??-??-??*' | sort | head -n -14 | xargs -r rm -rf
echo "$(date '+%F %T') sauvegarde $nom : $(du -sh "$dest/$nom" | cut -f1)"
