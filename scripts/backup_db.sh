#!/usr/bin/env bash
set -euo pipefail

# S.B. PUBLIC SCHOOL — Encrypted PostgreSQL Backup Script (docker compose)
# Usage: BACKUP_ENCRYPTION_KEY="strong-passphrase" ./scripts/backup_db.sh

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
DB_USER="${POSTGRES_USER:-sb_school_admin}"
DB_NAME="${POSTGRES_DB:-sb_public_school}"

mkdir -p "$BACKUP_DIR"

OUT_FILE="${BACKUP_DIR}/sb_school_${TIMESTAMP}.sql.gz"

echo "[Backup] Creating compressed PostgreSQL dump from container sb_school_postgres..."
docker compose exec -T db pg_dump -U "$DB_USER" -d "$DB_NAME" --clean --if-exists | gzip > "$OUT_FILE"
chmod 600 "$OUT_FILE"

if [ -n "${BACKUP_ENCRYPTION_KEY:-}" ] && command -v openssl >/dev/null 2>&1; then
  ENC_FILE="${OUT_FILE}.enc"
  openssl enc -aes-256-cbc -pbkdf2 -salt -in "$OUT_FILE" -out "$ENC_FILE" -pass env:BACKUP_ENCRYPTION_KEY
  rm -f "$OUT_FILE"
  chmod 600 "$ENC_FILE"
  OUT_FILE="$ENC_FILE"
  echo "[Backup] Encrypted backup written to: $OUT_FILE"
else
  echo "[Backup] Compressed backup written to: $OUT_FILE (set BACKUP_ENCRYPTION_KEY to encrypt at rest)"
fi

# Retain last 14 backups locally
ls -1t "${BACKUP_DIR}"/sb_school_*.sql.gz* 2>/dev/null | tail -n +15 | xargs -r rm -f
echo "[Backup] Done."
