#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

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

if [[ $# -lt 1 ]]; then
  echo "Uso: $0 <arquivo.dump>"
  exit 1
fi

DUMP_FILE="$1"
if [[ ! -f "$DUMP_FILE" ]]; then
  echo "Erro: arquivo nao encontrado: $DUMP_FILE"
  exit 1
fi

if ! command -v pg_restore >/dev/null 2>&1; then
  echo "Erro: pg_restore nao encontrado no PATH."
  exit 1
fi

DATABASE_URL_VALUE="$(resolve_database_url || true)"
if [[ -z "$DATABASE_URL_VALUE" ]]; then
  echo "Erro: DATABASE_URL nao definida (nem em ambiente nem em .env)."
  exit 1
fi

echo "Restaurando dump: $DUMP_FILE"
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$DATABASE_URL_VALUE" "$DUMP_FILE"
echo "Restore concluido."
