#!/bin/sh
set -eu

fail() {
    printf '%s\n' "$1" >&2
    exit 1
}

[ -n "${PTUTOR_EBS_MOUNT:-}" ] && [ -n "${PTUTOR_EBS_UUID:-}" ] ||
    fail 'PTUTOR_EBS_MOUNT and PTUTOR_EBS_UUID are required.'
[ -n "${PTUTOR_POSTGRES_DATA_DIR:-}" ] && [ -n "${AI_MODEL_DIR:-}" ] ||
    fail 'PTUTOR_POSTGRES_DATA_DIR and AI_MODEL_DIR are required.'

[ "$PTUTOR_EBS_MOUNT" != / ] || fail 'The root filesystem cannot serve as the EBS mount.'
actual_uuid=$(findmnt -rn --mountpoint "$PTUTOR_EBS_MOUNT" --output UUID) ||
    fail 'The configured EBS mount point is not mounted.'
[ "$actual_uuid" = "$PTUTOR_EBS_UUID" ] || fail 'The mounted EBS filesystem UUID does not match.'

for dir in "$PTUTOR_POSTGRES_DATA_DIR" "$AI_MODEL_DIR"; do
    [ -d "$dir" ] || fail 'A configured EBS data directory is missing.'
    [ "$(realpath -e -- "$dir")" = "$dir" ] ||
        fail 'Use canonical data directory paths with no symlinks.'
    case "$dir" in
        "$PTUTOR_EBS_MOUNT"/*) ;;
        *) fail 'Both data directories must be below the configured EBS mount.' ;;
    esac
    data_uuid=$(findmnt -rn --target "$dir" --output UUID) ||
        fail 'Unable to identify the filesystem of a data directory.'
    [ "$data_uuid" = "$PTUTOR_EBS_UUID" ] ||
        fail 'A data directory is on a different filesystem.'
done

case "$PTUTOR_POSTGRES_DATA_DIR/" in
    "$AI_MODEL_DIR/"*) fail 'The Postgres and model directories must be separate.' ;;
esac
case "$AI_MODEL_DIR/" in
    "$PTUTOR_POSTGRES_DATA_DIR/"*) fail 'The Postgres and model directories must be separate.' ;;
esac
