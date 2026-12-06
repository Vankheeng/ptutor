#!/usr/bin/env bash
set -euo pipefail

if (( $# != 2 )); then
    echo 'Usage: release.sh COMMIT_SHA CHECKOUT_DIR' >&2
    exit 1
fi

commit=$1
checkout=$2
[[ "$commit" =~ ^[0-9a-f]{40}$ && "$checkout" == /* && -d "$checkout/.git" ]]

exec 9>/run/ptutor-release.lock
flock -n 9

checkout_owner=$(stat -c %U "$checkout")
[[ "$checkout_owner" != root ]]
git_as_owner() {
    sudo -H -u "$checkout_owner" env GIT_TERMINAL_PROMPT=0 git -C "$checkout" "$@"
}

if [[ -n "$(git_as_owner status --porcelain)" ]]; then
    echo 'The EC2 checkout has local changes. Resolve them before deploying.' >&2
    exit 1
fi

git_as_owner fetch --no-tags origin refs/heads/main
if [[ "$(git_as_owner rev-parse FETCH_HEAD)" != "$commit" ]]; then
    echo 'This push is no longer the tip of main. Skipping stale deployment.'
    exit 0
fi

cd "$checkout"
set -a
# shellcheck source=/dev/null
. /etc/ptutor/storage.env
set +a
/bin/sh /usr/local/sbin/ptutor-verify-ebs

dc() {
    docker compose -p ptutor-aws \
        --env-file /etc/ptutor/storage.env --env-file /etc/ptutor/app.env \
        -f docker-compose.aws.yml "$@"
}

dc config --quiet
services=(postgres backend ai-service assistant-service frontend)
for service in "${services[@]}"; do
    if [[ -z "$(dc ps --status running -q "$service")" ]]; then
        echo "Complete the initial manual deployment before enabling CD ($service is not running)." >&2
        exit 1
    fi
done

umask 077
install -d -m 0700 /var/backups/ptutor
backup=$(mktemp -d /var/backups/ptutor/release.XXXXXXXX)
previous_commit=$(git_as_owner rev-parse HEAD)
printf '%s\n' "$previous_commit" > "$backup/commit.txt"
dc exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$backup/ptutor.dump"
dc exec -T postgres pg_restore --list < "$backup/ptutor.dump" > "$backup/toc.txt"

for service in "${services[@]}"; do
    container=$(dc ps --status running -q "$service")
    image=$(docker inspect --format '{{.Image}}' "$container")
    original_ref=$(docker inspect --format '{{.Config.Image}}' "$container")
    backup_ref="ptutor-rollback/$service:${backup##*.}"
    docker image tag "$image" "$backup_ref"
    printf '%s %s %s\n' "$service" "$original_ref" "$backup_ref"
done > "$backup/images.txt"
echo "Saved recovery files to $backup"

git_as_owner checkout --detach "$commit"
dc config --quiet
dc build
dc up -d --no-build --pull never --wait --wait-timeout 900
if ! git_as_owner diff --quiet "$previous_commit" "$commit" -- deploy/nginx/default.conf.template; then
    dc up -d --no-deps --no-build --pull never --force-recreate --wait frontend
fi

hostname=$(dc exec -T frontend printenv PTUTOR_PUBLIC_HOSTNAME)
[[ "$hostname" =~ ^[A-Za-z0-9.-]+$ ]]
curl --fail --silent --show-error --max-time 15 --retry 5 --retry-connrefused --retry-delay 2 \
    --resolve "$hostname:443:127.0.0.1" "https://$hostname/api/v1/grades" >/dev/null
dc exec -T frontend nginx -t
echo "Deployment verified at $commit"
