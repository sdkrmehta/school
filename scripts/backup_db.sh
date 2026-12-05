#!/usr/bin/env bash
set -euo pipefail

# S.B. PUBLIC SCHOOL — Mandatory Encrypted PostgreSQL Backup Script
# Streams dump -> gzip -> AES-256-CBC (PBKDF2 600k iterations) directly to disk
# so plaintext database contents never touch disk unencrypted.
#
# Usage: BACKUP_ENCRYPTION_KEY="your-strong-passphrase-16plus" ./scripts/backup_db.sh

umask 077

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
DB_USER="${POSTGRES_USER:-sb_school_admin}"
DB_NAME="${POSTGRES_DB:-sb_public_school}"
ALLOW_UNENCRYPTED=false

if [ "${1:-}" = "--allow-unencrypted-dev" ]; then
  ALLOW_UNENCRYPTED=true
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "[Backup] Error: openssl is required to produce encrypted database backups." >&2
  exit 1
fi

if [ "$ALLOW_UNENCRYPTED" != true ]; then
  if [ -z "${BACKUP_ENCRYPTION_KEY:-}" ] || [ "${#BACKUP_ENCRYPTION_KEY}" -lt 16 ]; then
    echo "[Backup] Error: BACKUP_ENCRYPTION_KEY (>= 16 characters) is mandatory." >&2
    exit 1
  fi
fi

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

if [ "$ALLOW_UNENCRYPTED" = true ]; then
  OUT_FILE="${BACKUP_DIR}/sb_school_dev_${TIMESTAMP}.sql.gz"
  echo "[Backup] WARNING: Creating unencrypted development backup at: $OUT_FILE"
  docker compose exec -T db pg_dump -U "$DB_USER" -d "$DB_NAME" --clean --if-exists | gzip > "$OUT_FILE"
  chmod 600 "$OUT_FILE"
else
  OUT_FILE="${BACKUP_DIR}/sb_school_${TIMESTAMP}.sql.gz.enc"
  echo "[Backup] Creating encrypted PostgreSQL backup at: $OUT_FILE"
  docker compose exec -T db pg_dump -U "$DB_USER" -d "$DB_NAME" --clean --if-exists \
    | gzip \
    | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_ENCRYPTION_KEY -out "$OUT_FILE"
  chmod 600 "$OUT_FILE"
fi

# Retain last 14 backups locally
ls -1t "${BACKUP_DIR}"/sb_school_*.sql.gz* 2>/dev/null | tail -n +15 | xargs -r rm -f
echo "[Backup] Completed successfully."
