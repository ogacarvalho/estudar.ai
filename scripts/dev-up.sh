#!/usr/bin/env bash
set -euo pipefail

CONTAINER_NAME="ai-course-db"
IMAGE="postgres:16"
CONTAINER_DB_PORT="5432"
DB_VOLUME_NAME="${DB_VOLUME_NAME:-ai-course-db-data}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
KOKORO_PROJECT_DIR="${KOKORO_PROJECT_DIR:-$PROJECT_ROOT/../TTS}"
KOKORO_HOST="${KOKORO_HOST:-127.0.0.1}"
KOKORO_PORT="${KOKORO_PORT:-8880}"
KOKORO_HEALTH_PATH="${KOKORO_HEALTH_PATH:-/health}"
KOKORO_LOG_FILE="${KOKORO_LOG_FILE:-/tmp/ai-course-kokoro.log}"
WORKER_LOG_FILE="${WORKER_LOG_FILE:-/tmp/ai-course-generation-worker.log}"
ALLOW_NON_PERSISTENT_DB="${ALLOW_NON_PERSISTENT_DB:-0}"
KOKORO_PYTHON_BIN="${KOKORO_PYTHON_BIN:-}"

if [ -z "$KOKORO_PYTHON_BIN" ]; then
  if [ -x "$KOKORO_PROJECT_DIR/.venv/bin/python" ]; then
    KOKORO_PYTHON_BIN="$KOKORO_PROJECT_DIR/.venv/bin/python"
  elif command -v python3 >/dev/null 2>&1; then
    KOKORO_PYTHON_BIN="$(command -v python3)"
  else
    KOKORO_PYTHON_BIN="python"
  fi
fi

is_kokoro_up() {
  if ! command -v curl >/dev/null 2>&1; then
    return 1
  fi
  curl -fsS "http://$KOKORO_HOST:$KOKORO_PORT$KOKORO_HEALTH_PATH" >/dev/null 2>&1
}

start_kokoro() {
  if is_kokoro_up; then
    echo "Kokoro ja esta ativo em http://$KOKORO_HOST:$KOKORO_PORT"
    return
  fi

  if pgrep -f "tts_api.server" >/dev/null 2>&1 || pgrep -f "kokoro-api" >/dev/null 2>&1; then
    echo "Kokoro em inicializacao. Aguardando ficar pronto..."
    for _ in $(seq 1 30); do
      if is_kokoro_up; then
        echo "Kokoro ativo em http://$KOKORO_HOST:$KOKORO_PORT"
        return
      fi
      sleep 1
    done
    echo "Erro: Kokoro esta em processo de start, mas nao respondeu no tempo esperado."
    echo "Log: $KOKORO_LOG_FILE"
    exit 1
  fi

  if [ ! -d "$KOKORO_PROJECT_DIR" ]; then
    echo "Erro: diretorio do Kokoro nao encontrado:"
    echo "  $KOKORO_PROJECT_DIR"
    exit 1
  fi

  if ! command -v curl >/dev/null 2>&1; then
    echo "Erro: curl nao encontrado no PATH. Necessario para validar o status do Kokoro."
    exit 1
  fi

  if ! command -v "$KOKORO_PYTHON_BIN" >/dev/null 2>&1 && [ ! -x "$KOKORO_PYTHON_BIN" ]; then
    echo "Erro: Python para iniciar Kokoro nao encontrado:"
    echo "  $KOKORO_PYTHON_BIN"
    exit 1
  fi

  echo "Iniciando Kokoro TTS..."
  (
    cd "$KOKORO_PROJECT_DIR"
    nohup "$KOKORO_PYTHON_BIN" -m tts_api.server >"$KOKORO_LOG_FILE" 2>&1 &
  )

  echo "Aguardando Kokoro ficar pronto..."
  for _ in $(seq 1 30); do
    if is_kokoro_up; then
      echo "Kokoro ativo em http://$KOKORO_HOST:$KOKORO_PORT"
      return
    fi
    sleep 1
  done

  echo "Erro: Kokoro nao ficou pronto a tempo."
  echo "Log: $KOKORO_LOG_FILE"
  exit 1
}

start_kokoro

is_generation_worker_up() {
  pgrep -f "worker/generation-worker.ts" >/dev/null 2>&1
}

start_generation_worker() {
  if is_generation_worker_up; then
    echo "Generation worker ja esta ativo."
    return
  fi

  echo "Iniciando generation worker (logs no terminal)..."
  (
    cd "$PROJECT_ROOT"
    npm run worker:generation &
  )

  for _ in $(seq 1 10); do
    if is_generation_worker_up; then
      echo "Generation worker ativo."
      return
    fi
    sleep 1
  done

  echo "Aviso: nao foi possivel confirmar o generation worker em execucao."
}

if docker info >/dev/null 2>&1; then
  USE_SUDO_DOCKER=0
else
  USE_SUDO_DOCKER=1
fi

drun() {
  if [ "$USE_SUDO_DOCKER" -eq 1 ]; then
    sudo docker "$@"
  else
    docker "$@"
  fi
}

DATABASE_URL_VALUE="${DATABASE_URL:-}"
if [ -z "$DATABASE_URL_VALUE" ] && [ -f .env ]; then
  DATABASE_URL_VALUE="$(grep -E '^DATABASE_URL=' .env | head -n1 | cut -d'=' -f2- | tr -d '\"')"
fi

DB_PORT="$(echo "$DATABASE_URL_VALUE" | sed -n 's|.*:\([0-9][0-9]*\)/.*|\1|p')"
DB_NAME="$(echo "$DATABASE_URL_VALUE" | sed -n 's|.*/\([^?]*\).*|\1|p')"
DB_PASSWORD="$(echo "$DATABASE_URL_VALUE" | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')"

DB_PORT="${DB_PORT:-5433}"
DB_NAME="${DB_NAME:-ai_course_mvp}"
DB_PASSWORD="${DB_PASSWORD:-postgres}"

if ! command -v docker >/dev/null 2>&1; then
  echo "Erro: docker nao encontrado no PATH."
  exit 1
fi

if drun ps -a --format '{{.Names}}' | grep -qx "$CONTAINER_NAME"; then
  HOST_PORT="$(drun inspect -f '{{with (index (index .NetworkSettings.Ports "5432/tcp") 0)}}{{.HostPort}}{{end}}' "$CONTAINER_NAME" 2>/dev/null || true)"
  if [ "$HOST_PORT" != "$DB_PORT" ]; then
    HAS_DATA_MOUNT="$(drun inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}yes{{end}}{{end}}' "$CONTAINER_NAME" 2>/dev/null || true)"
    if [ "$HAS_DATA_MOUNT" != "yes" ] && [ "$ALLOW_NON_PERSISTENT_DB" != "1" ]; then
      echo "Erro: container $CONTAINER_NAME esta sem volume persistente em /var/lib/postgresql/data."
      echo "Para evitar perda de dados, a recriacao automatica foi bloqueada."
      echo "Defina ALLOW_NON_PERSISTENT_DB=1 apenas se voce aceitar perder esse banco."
      exit 1
    fi
    echo "Recriando $CONTAINER_NAME para usar porta $DB_PORT..."
    drun rm -f "$CONTAINER_NAME" >/dev/null
  fi
fi

if drun ps -a --format '{{.Names}}' | grep -qx "$CONTAINER_NAME"; then
  HAS_DATA_MOUNT="$(drun inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}yes{{end}}{{end}}' "$CONTAINER_NAME" 2>/dev/null || true)"
  if [ "$HAS_DATA_MOUNT" != "yes" ]; then
    if [ "$ALLOW_NON_PERSISTENT_DB" = "1" ]; then
      echo "Aviso: container $CONTAINER_NAME sem volume em /var/lib/postgresql/data."
      echo "Modo permisso ativo por ALLOW_NON_PERSISTENT_DB=1 (ha risco de perda de dados)."
    else
      echo "Erro: container $CONTAINER_NAME sem volume em /var/lib/postgresql/data."
      echo "Para proteger seus dados, o script foi interrompido."
      echo "Passos recomendados:"
      echo "  1) backup imediato: bash scripts/db-backup.sh"
      echo "  2) remover container atual: docker rm -f $CONTAINER_NAME"
      echo "  3) subir novamente com volume: make up"
      echo "Se quiser ignorar a protecao temporariamente, rode com ALLOW_NON_PERSISTENT_DB=1."
      exit 1
    fi
  fi

  if [ "$(drun inspect -f '{{.State.Running}}' "$CONTAINER_NAME")" != "true" ]; then
    echo "Iniciando container $CONTAINER_NAME..."
    drun start "$CONTAINER_NAME" >/dev/null
  fi
else
  echo "Criando container $CONTAINER_NAME com volume persistente ($DB_VOLUME_NAME)..."
  drun run --name "$CONTAINER_NAME" \
    -e POSTGRES_PASSWORD="$DB_PASSWORD" \
    -e POSTGRES_DB="$DB_NAME" \
    -v "$DB_VOLUME_NAME:/var/lib/postgresql/data" \
    -p "$DB_PORT:$CONTAINER_DB_PORT" \
    -d "$IMAGE" >/dev/null
fi

echo "Aguardando PostgreSQL ficar pronto..."
for _ in $(seq 1 30); do
  if drun exec "$CONTAINER_NAME" pg_isready -U postgres -d "$DB_NAME" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

if ! drun exec "$CONTAINER_NAME" pg_isready -U postgres -d "$DB_NAME" >/dev/null 2>&1; then
  echo "Erro: PostgreSQL nao ficou pronto a tempo."
  exit 1
fi

echo "Rodando Prisma migrate..."
npm run prisma:migrate -- --name init

start_generation_worker

echo "Subindo aplicacao em modo dev..."
npm run dev
