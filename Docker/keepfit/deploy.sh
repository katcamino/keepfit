#!/usr/bin/env bash
set +x
set -euo pipefail

service=bgp-keepfit
service_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
project=$(docker inspect --format '{{ index .Config.Labels "com.docker.compose.project" }}' "$service")
existing_service=$(docker inspect --format '{{ index .Config.Labels "com.docker.compose.service" }}' "$service")
volume=$(docker inspect --format '{{ range .Mounts }}{{ if and (eq .Type "volume") (eq .Destination "/var/www/keepfit/data") }}{{ .Name }}{{ end }}{{ end }}' "$service")
if [[ ! $project =~ ^[a-z0-9][a-z0-9_-]*$ || $existing_service != "$service" || ! $volume =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ ]]; then
    echo 'Не удалось определить Compose-стек или действующий том bgp-keepfit.' >&2
    exit 1
fi

# Read the live stack values without printing them or evaluating them as shell code.
export MARIADB_HOST= MARIADB_PORT= MARIADB_DB= MARIADB_USER= MARIADB_PASSWORD= KEEPFIT_PULSE_ADMIN_IDS=
stack_environment=$(docker inspect --format '{{ range .Config.Env }}{{ println . }}{{ end }}' "$service")
while IFS= read -r entry; do
    case "${entry%%=*}" in
        MARIADB_HOST|MARIADB_PORT|MARIADB_DB|MARIADB_USER|MARIADB_PASSWORD|KEEPFIT_PULSE_ADMIN_IDS)
            export "$entry"
            ;;
    esac
done <<< "$stack_environment"
unset stack_environment entry

: "${MARIADB_USER:?У работающего bgp-keepfit не задан MARIADB_USER}"
: "${MARIADB_PASSWORD:?У работающего bgp-keepfit не задан MARIADB_PASSWORD}"

volume_override=$(mktemp)
trap 'rm -f -- "$volume_override"' EXIT
# External prevents Compose from creating a fresh volume or managing the existing one.
printf 'volumes:\n  keepfit_files:\n    external: true\n    name: "%s"\n' "$volume" > "$volume_override"
compose=(docker compose --project-name "$project" -f "$service_dir/Docker/upload.keepfit.yml" -f "$volume_override")
"${compose[@]}" config --quiet

docker build --pull=false -f "$service_dir/Docker/keepfit/Dockerfile" -t "$service:latest" "$service_dir"
docker run --rm --network none "$service:latest" php --ri mbstring
"${compose[@]}" up -d --no-deps --force-recreate --no-build --pull never "$service"

for ((attempt = 1; attempt <= 30; attempt++)); do
    status=$(docker exec "$service" curl -sS -m 3 -o /dev/null -w '%{http_code}' http://127.0.0.1/keepfit/api/health 2>/dev/null) || status=000
    if [[ $status == 200 ]]; then
        echo 'bgp-keepfit готов и подключен к MariaDB.'
        exit 0
    fi
    sleep 2
done
echo 'bgp-keepfit не прошел проверку /keepfit/api/health после выкладки.' >&2
exit 1
