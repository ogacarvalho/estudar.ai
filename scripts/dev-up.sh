#!/usr/bin/env bash
set -euo pipefail

CONTAINER_NAME="ai-course-db"
IMAGE="postgres:16"
CONTAINER_DB_PORT="5432"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
KOKORO_PROJECT_DIR="${KOKORO_PROJECT_DIR:-$PROJECT_ROOT/../ia}"
KOKORO_START_SCRIPT="$KOKORO_PROJECT_DIR/start_kokoro.sh"
KOKORO_HOST="${KOKORO_HOST:-127.0.0.1}"
KOKORO_PORT="${KOKORO_PORT:-8880}"
KOKORO_LOG_FILE="${KOKORO_LOG_FILE:-/tmp/ai-course-kokoro.log}"
WORKER_LOG_FILE="${WORKER_LOG_FILE:-/tmp/ai-course-generation-worker.log}"

is_kokoro_up() {
  if ! command -v curl >/dev/null 2>&1; then
    return 1
  fi
  curl -fsS "http://$KOKORO_HOST:$KOKORO_PORT/openapi.json" >/dev/null 2>&1
}

start_kokoro() {
  if is_kokoro_up; then
    echo "Kokoro ja esta ativo em http://$KOKORO_HOST:$KOKORO_PORT"
    return
  fi

  if pgrep -f "$KOKORO_PROJECT_DIR/kokoro/start_server.sh" >/dev/null 2>&1; then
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

  if [ ! -x "$KOKORO_START_SCRIPT" ]; then
    echo "Erro: script do Kokoro nao encontrado ou sem permissao de execucao em:"
    echo "  $KOKORO_START_SCRIPT"
    exit 1
  fi

  if ! command -v curl >/dev/null 2>&1; then
    echo "Erro: curl nao encontrado no PATH. Necessario para validar o status do Kokoro."
    exit 1
  fi

  echo "Iniciando Kokoro TTS..."
  (
    cd "$KOKORO_PROJECT_DIR"
    nohup bash "$KOKORO_START_SCRIPT" >"$KOKORO_LOG_FILE" 2>&1 &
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

  echo "Iniciando generation worker..."
  (
    cd "$PROJECT_ROOT"
    nohup npm run worker:generation >"$WORKER_LOG_FILE" 2>&1 &
  )

  for _ in $(seq 1 10); do
    if is_generation_worker_up; then
      echo "Generation worker ativo. Log: $WORKER_LOG_FILE"
      return
    fi
    sleep 1
  done

  echo "Aviso: nao foi possivel confirmar o generation worker em execucao."
  echo "Verifique o log: $WORKER_LOG_FILE"
}

start_generation_worker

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
    echo "Recriando $CONTAINER_NAME para usar porta $DB_PORT..."
    drun rm -f "$CONTAINER_NAME" >/dev/null
  fi
fi

if drun ps -a --format '{{.Names}}' | grep -qx "$CONTAINER_NAME"; then
  if [ "$(drun inspect -f '{{.State.Running}}' "$CONTAINER_NAME")" != "true" ]; then
    echo "Iniciando container $CONTAINER_NAME..."
    drun start "$CONTAINER_NAME" >/dev/null
  fi
else
  echo "Criando container $CONTAINER_NAME..."
  drun run --name "$CONTAINER_NAME" \
    -e POSTGRES_PASSWORD="$DB_PASSWORD" \
    -e POSTGRES_DB="$DB_NAME" \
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

echo "Subindo aplicacao em modo dev..."
npm run dev
