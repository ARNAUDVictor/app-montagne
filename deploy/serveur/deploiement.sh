#!/usr/bin/env bash
# Mise en ligne automatique, lancée toutes les 5 minutes par app-montagne-deploiement.timer.
#
#   app-montagne-deploiement             installe la version « production » si elle est nouvelle
#   app-montagne-deploiement --retenter  l'installe même si elle a déjà été écartée
#
# Seule l'application est remplacée : jamais compose.yaml, le proxy ni ce script. Aucune donnée n'est restaurée ni supprimée.
set -euo pipefail

DOSSIER=${MONTAGNE_DOSSIER:-/opt/app-montagne}
SITES=${MONTAGNE_SITES:-/opt/proxy/sites}
ETAT=${MONTAGNE_ETAT:-/var/lib/app-montagne-deploiement}
SAUVEGARDES=${MONTAGNE_SAUVEGARDES:-/var/backups/app-montagne-avant-maj}
# Verrou commun à toutes les applications du serveur : une seule mise en ligne à la fois.
VERROU=${MONTAGNE_VERROU:-/run/lock/terrier.lock}
DEPOT=${MONTAGNE_DEPOT:-ghcr.io/arnaudvictor/app-montagne}
ESPACE_MIN_KO=$((3 * 1024 * 1024))
MEMOIRE_MIN_KO=$((1536 * 1024))

retenter=""
[[ ${1:-} != --retenter ]] || retenter=oui

abandon() { echo "ERREUR : $*" >&2; exit 1; }

# --- Peut-on travailler maintenant ? ---

# Sauvegardes de nuit à partir de 2 h 15, redémarrage éventuel du serveur à 4 h 30.
heure=$((10#$(date +%H%M)))
if (( heure >= 150 && heure < 500 )); then
    [[ -z $retenter ]] || abandon "pas de mise en ligne entre 1 h 50 et 5 h"
    exit 0
fi
exec 9>"$VERROU"
if ! flock -n 9; then
    [[ -z $retenter ]] || abandon "une sauvegarde ou une autre mise en ligne est en cours"
    exit 0
fi
cd "$DOSSIER"
mkdir -p "$ETAT/anonyme"

# --- Y a-t-il une nouvelle version ? ---

# Une image publique reste lisible même si le jeton enregistré sur le serveur a expiré.
docker pull -q "$DEPOT:production" >/dev/null 2>&1 || docker --config "$ETAT/anonyme" pull -q "$DEPOT:production" >/dev/null \
    || abandon "image illisible sur ghcr.io : panne, ou jeton expiré"
condensats=$(docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$DEPOT:production")
nouvelle=$(sed -n "\\#^$DEPOT@sha256:#{p;q}" <<<"$condensats")
[[ -n $nouvelle ]] || abandon "condensat de l'image introuvable"
ancienne=$(sed -n 's/^APP_IMAGE=//p' .env | tail -n1)
[[ $nouvelle != "$ancienne" ]] || exit 0
if [[ -z $retenter && -f $ETAT/ecartee && $(<"$ETAT/ecartee") == "$nouvelle" ]]; then exit 0; fi

commit=$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$nouvelle")
[[ $commit =~ ^[0-9a-f]{40}$ ]] || abandon "l'image n'annonce pas son commit"
conteneur=$(docker compose ps -q app)
[[ -n $conteneur ]] || abandon "l'application est arrêtée : rien n'est installé"
# Première fois : l'image construite sur place n'est pas dans .env.
retour=${ancienne:-$(docker inspect --format '{{.Image}}' "$conteneur")}

# --- Contrôles ---

domaines() { cat "$SITES"/*.caddy | grep -oE '^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}' | sort -u; }
# Réponse HTTPS par le proxy local ; une erreur 5xx ou une absence de réponse est une panne.
sites_ok() {
    local d code
    for d in $(domaines); do
        code=$(curl -s -o /dev/null -m 10 -w '%{http_code}' --resolve "$d:443:127.0.0.1" "https://$d/") || continue
        if [[ $code =~ ^[1-4] ]]; then echo "$d"; fi
    done
}
# Tous les sites qui répondaient avant répondent encore (trois essais).
sites_comme_avant() {
    local _ apres
    for _ in 1 2 3; do
        apres=$(sites_ok)
        if [[ -z $(comm -23 <(echo "$avant") <(echo "$apres")) ]]; then return 0; fi
        sleep 5
    done
    return 1
}
# $1 : commit attendu, ou vide pour l'ancienne version, qui peut ne pas encore avoir /sante.
app_ok() {
    docker compose exec -T app node - "$1" <<'JS' 2>/dev/null
const attendu = process.argv[2], r = await fetch(`http://127.0.0.1:3000/${attendu ? "sante" : "connexion"}`);
process.exit(r.ok && (!attendu || (await r.json()).commit === attendu) ? 0 : 1);
JS
}
attendre_app() {
    local _
    for _ in $(seq 45); do
        if app_ok "$1"; then return 0; fi
        sleep 2
    done
    return 1
}
# Le conteneur, neuf, n'a pas redémarré depuis l'installation.
sans_rechute() { [[ $(docker inspect --format '{{.RestartCount}}' "$(docker compose ps -aq app)") == 0 ]]; }
migrations() {
    docker compose exec -T db sh -c 'MYSQL_PWD="$MARIADB_PASSWORD" exec mariadb -umontagne -N montagne -e "select count(*) from __drizzle_migrations"' </dev/null
}
# Choisit l'image de façon durable (.env est relu à chaque commande compose), puis la démarre.
installer() {
    local tmp
    # Enchaînés par && : « set -e » est sans effet dans une fonction appelée par « if ».
    tmp=$(mktemp .env.XXXXXX) &&
        sed '/^APP_IMAGE=/d' .env > "$tmp" &&
        echo "APP_IMAGE=$1" >> "$tmp" &&
        chmod 600 "$tmp" &&
        mv "$tmp" .env &&
        docker compose up -d --no-build --no-deps app 9>&-
}
ecarter() { echo "$nouvelle" > "$ETAT/ecartee"; }

# --- Sauvegarde, puis essai de la nouvelle version sur cette copie ---

(( $(df --output=avail /var/lib/docker | tail -n1) > ESPACE_MIN_KO )) || abandon "moins de 3 Go libres sur le disque"
(( $(awk '/^MemAvailable/ { print $2 }' /proc/meminfo) > MEMOIRE_MIN_KO )) || abandon "moins de 1,5 Go de mémoire disponible"
avant=$(sites_ok)
[[ -n $avant ]] || abandon "aucun site ne répond avant l'installation : rien n'est installé"
migrations_avant=$(migrations) || abandon "base injoignable : rien n'est installé"

echo "Version $commit : sauvegarde."
nom=$(date +%F-%H%M%S)
app-montagne-sauvegarde "$SAUVEGARDES" "$nom" 9>&- || abandon "sauvegarde impossible : rien n'est installé"
echo "Version $commit : essai sur la sauvegarde."
if ! app-montagne-essai "$nouvelle" "$commit" "$SAUVEGARDES/$nom/base.sql.gz" 9>&-; then
    ecarter
    abandon "version $commit écartée après l'essai. Le site n'a pas été touché"
fi

# --- Installation ---

echo "Version $commit : installation (avant : $retour)."
# Second contrôle après 10 s : une version qui tombe juste après son démarrage est refusée.
if installer "$nouvelle" && attendre_app "$commit" && sleep 10 && sans_rechute && app_ok "$commit" && sites_comme_avant; then
    rm -f "$ETAT/ecartee"
    printf '%s %s %s\n' "$(date -Is)" "$commit" "$nouvelle" >> "$ETAT/historique"
    echo "Version $commit en ligne. Sites contrôlés : $(paste -sd' ' <<<"$avant")"
    exit 0
fi

ecarter
if [[ $(migrations) != "$migrations_avant" ]]; then
    # L'ancien code ne doit pas tourner sur une base au nouveau format.
    abandon "INTERVENTION NÉCESSAIRE : version $commit en échec après un changement de la base. Sauvegarde : $SAUVEGARDES/$nom"
fi
echo "Version $commit en échec : retour à la version précédente." >&2
installer "$retour" || true
if ! attendre_app "" || ! sites_comme_avant; then abandon "INTERVENTION NÉCESSAIRE : retour à la version précédente en échec"; fi
abandon "version $commit écartée, version précédente remise en ligne"
