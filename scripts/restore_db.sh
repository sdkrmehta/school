#!/usr/bin/env bash
set -euo pipefail

# S.B. PUBLIC SCHOOL — PostgreSQL Restore Script (docker compose)
# Supports AES-256-CBC encrypted backups created by scripts/backup_db.sh

if [ "$#" -lt 1 ]; then
  echo "Usage: BACKUP_ENCRYPTION_KEY=... $0 <backup-file.sql.gz.enc | backup-file.sql.gz>" >&2
  exit 1
fi

BACKUP_FILE="$1"
DB_USER="${POSTGRES_USER:-sb_school_admin}"
DB_NAME="${POSTGRES_DB:-sb_public_school}"

if [ ! -f "$BACKUP_FILE" ]; then
  echo "Backup file not found: $BACKUP_FILE" >&2
  exit 1
fi

echo "WARNING: This will overwrite database '$DB_NAME' using '$BACKUP_FILE'."
read -r -p "Type RESTORE to continue: " CONFIRM
if [ "$CONFIRM" != "RESTORE" ]; then
  echo "Restore cancelled."
  exit 1
fi

if [[ "$BACKUP_FILE" == *.enc ]]; then
  if [ -z "${BACKUP_ENCRYPTION_KEY:-}" ]; then
    echo "BACKUP_ENCRYPTION_KEY environment variable is required to decrypt .enc backup." >&2
    exit 1
  fi
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -in "$BACKUP_FILE" -pass env:BACKUP_ENCRYPTION_KEY \
    | gunzip -c \
    | docker compose exec -T db psql -U "$DB_USER" -d "$DB_NAME"
else
  gunzip -c "$BACKUP_FILE" | docker compose exec -T db psql -U "$DB_USER" -d "$DB_NAME"
fi

echo "[Restore] Completed. Run schema checks and verify /api/health."
