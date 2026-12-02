#!/usr/bin/env bash
# Desliga o CourseAI inteiro: site, API, Kokoro e banco. Os dados do banco são preservados.
# Uso: ./parar.sh
set -uo pipefail

RAIZ="$(cd "$(dirname "$0")" && pwd)"
ok() { printf '  \033[32m✓\033[0m %s\n' "$1"; }

# Encerra os processos que estão escutando numa porta (sem matar este próprio script).
parar_porta() {
  local pids
  pids=$(ss -ltnpH "sport = :$1" 2>/dev/null | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u)
  [ -n "$pids" ] && kill $pids 2>/dev/null
  return 0
}

echo "Desligando o CourseAI..."

parar_porta 4200
pkill -f '[n]g serve --port 4200' 2>/dev/null
ok "Site"

parar_porta 5080
pkill -f 'dotnet [r]un --project src/CourseAi' 2>/dev/null
pkill -f 'dotnet [w]atch run --project src/CourseAi' 2>/dev/null
ok "API"

if [ -x "$RAIZ/../TTS/service.sh" ]; then "$RAIZ/../TTS/service.sh" stop >/dev/null 2>&1; fi
ok "Kokoro"

docker compose -f "$RAIZ/backend/docker-compose.yml" stop >/dev/null 2>&1
ok "Banco de dados (os dados continuam salvos)"

echo
echo "Tudo desligado. Para ligar de novo: ./iniciar.sh"
