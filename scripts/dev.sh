#!/usr/bin/env bash
# Sobe o ambiente de desenvolvimento do backend: banco (Docker) + API com recarga automática.
# Uso: ./scripts/dev.sh
set -euo pipefail

cd "$(dirname "$0")/.."

# .NET 10 instalado no usuário tem prioridade sobre o do sistema.
if [ -x "$HOME/.dotnet/dotnet" ]; then
  export DOTNET_ROOT="$HOME/.dotnet"
  export PATH="$DOTNET_ROOT:$PATH"
fi

echo "→ Banco de dados"
docker compose up -d
for _ in $(seq 1 30); do
  docker exec courseai-v2-banco pg_isready -U courseai -d courseai >/dev/null 2>&1 && break
  sleep 1
done

echo "→ API em http://localhost:5080 (Ctrl+C para parar)"
exec dotnet watch run --project src/CourseAi --launch-profile http
