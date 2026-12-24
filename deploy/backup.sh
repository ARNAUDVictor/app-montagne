#!/bin/sh
# Sauvegarde quotidienne de la base, gardée 14 jours dans backups/.
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
out="backups/montagne-$(date +%F).sql"
docker compose exec -T db sh -c 'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb-dump --single-transaction -umontagne montagne' > "$out.tmp"
# Sans cette ligne finale, la sauvegarde est incomplète.
tail -n 1 "$out.tmp" | grep -q "Dump completed"
gzip -f "$out.tmp"
mv "$out.tmp.gz" "$out.gz"
find backups -name 'montagne-*.sql.gz' -mtime +14 -delete
