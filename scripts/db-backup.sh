#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups/postgres}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
TS="$(date +%Y%m%d-%H%M%S)"

resolve_database_url() {
  if [[ -n "${DATABASE_URL:-}" ]]; then
    echo "$DATABASE_URL"
    return 0
  fi

  if [[ -f "$ROOT_DIR/.env" ]]; then
    local value
    value="$(grep -E '^DATABASE_URL=' "$ROOT_DIR/.env" | head -n1 | cut -d'=' -f2- | tr -d '"')"
    if [[ -n "$value" ]]; then
      echo "$value"
      return 0
    fi
  fi

  return 1
}

if ! command -v pg_dump >/dev/null 2>&1; then
  echo "Erro: pg_dump nao encontrado no PATH."
  exit 1
fi

DATABASE_URL_VALUE="$(resolve_database_url || true)"
if [[ -z "$DATABASE_URL_VALUE" ]]; then
  echo "Erro: DATABASE_URL nao definida (nem em ambiente nem em .env)."
  exit 1
fi

mkdir -p "$BACKUP_DIR"
OUT_FILE="$BACKUP_DIR/db-backup-$TS.dump"

echo "Gerando backup em: $OUT_FILE"
pg_dump "$DATABASE_URL_VALUE" --format=custom --no-owner --no-privileges --file="$OUT_FILE"

echo "Aplicando politica de retencao (${RETENTION_DAYS} dias)..."
find "$BACKUP_DIR" -type f -name 'db-backup-*.dump' -mtime +"$RETENTION_DAYS" -delete

echo "Backup concluido."
