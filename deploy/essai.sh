#!/usr/bin/env bash
# Essaie une image à l'écart, sans Internet : essai.sh <image> <commit> [sauvegarde de la base .sql.gz]
# Avec une sauvegarde, applique les migrations à cette copie et vérifie qu'aucune donnée ne disparaît.
# Sert à GitHub avant publication, et au serveur avant chaque installation.
set -euo pipefail
image=$1 commit=$2 sauvegarde=${3:-}
nom=app-montagne-essai-$$
nettoyer() {
    docker rm -fv "$nom-app" "$nom-db" >/dev/null 2>&1 || true
    docker network rm "$nom" >/dev/null 2>&1 || true
}
trap nettoyer EXIT

MARIADB_PASSWORD=$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')
DATABASE_URL="mysql://montagne:$MARIADB_PASSWORD@db:3306/montagne"
export MARIADB_PASSWORD DATABASE_URL

base() { docker exec -i "$nom-db" sh -c 'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb -umontagne -N montagne'; }
# Une ligne « table nombre » par table de données.
compter() {
    local t
    for t in activities tracks points photos; do echo "$t $(echo "select count(*) from $t" | base)"; done
}

docker network create --internal "$nom" >/dev/null
docker run -d --name "$nom-db" --network "$nom" --network-alias db --memory 512m --pids-limit 256 \
    -e MARIADB_DATABASE=montagne -e MARIADB_USER=montagne -e MARIADB_PASSWORD -e MARIADB_RANDOM_ROOT_PASSWORD=1 \
    mariadb:11.8 --innodb-buffer-pool-size=64M --character-set-server=utf8mb4 >/dev/null
for i in $(seq 60); do
    if docker exec "$nom-db" healthcheck.sh --connect --innodb_initialized >/dev/null 2>&1; then break; fi
    [[ $i -lt 60 ]] || { echo "La base d'essai ne démarre pas." >&2; exit 1; }
    sleep 1
done

avant=""
if [[ -n $sauvegarde ]]; then
    gunzip -c "$sauvegarde" | base
    avant=$(compter)
fi

docker run -d --name "$nom-app" --network "$nom" --memory 1g --pids-limit 256 --cap-drop ALL \
    --security-opt no-new-privileges:true -e DATABASE_URL -e DATA_DIR=/tmp "$image" >/dev/null
for i in $(seq 60); do
    if docker exec -i "$nom-app" node - "$commit" <<'JS' 2>/dev/null; then break; fi
const r = await fetch("http://127.0.0.1:3000/sante"), s = await r.json();
const page = await fetch("http://127.0.0.1:3000/connexion");
process.exit(r.ok && page.ok && s.commit === process.argv[2] ? 0 : 1);
JS
    [[ $i -lt 60 ]] || { echo "La version $commit ne démarre pas." >&2; docker logs --tail 40 "$nom-app" >&2; exit 1; }
    sleep 1
done

if [[ -n $sauvegarde ]]; then
    apres=$(compter)
    while read -r t n; do
        m=$(awk -v t="$t" '$1 == t { print $2 }' <<<"$apres")
        [[ $m =~ ^[0-9]+$ && $m -ge $n ]] || { echo "Table $t : $n lignes avant, ${m:-aucune} après." >&2; exit 1; }
    done <<<"$avant"
fi
echo "Essai réussi : version $commit${avant:+, données conservées ($(paste -sd, <<<"$apres"))}."
