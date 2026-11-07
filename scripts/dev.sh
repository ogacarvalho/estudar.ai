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

# Kokoro (áudio das aulas). Opcional: sem ele, o frontend usa a voz do navegador.
KOKORO_DIR="${KOKORO_DIR:-$(cd .. && cd ../TTS 2>/dev/null && pwd || true)}"
if [ -n "$KOKORO_DIR" ] && [ -x "$KOKORO_DIR/service.sh" ]; then
  if curl -fsS -m 2 http://127.0.0.1:8880/health >/dev/null 2>&1; then
    echo "→ Kokoro já está rodando"
  else
    echo "→ Kokoro"
    "$KOKORO_DIR/service.sh" start || echo "  (não foi possível iniciar o Kokoro; o áudio vai usar a voz do navegador)"
  fi
else
  echo "→ Kokoro não encontrado em ../../TTS (defina KOKORO_DIR); o áudio vai usar a voz do navegador"
fi

echo "→ API em http://localhost:5080 (Ctrl+C para parar)"
exec dotnet watch run --project src/CourseAi --launch-profile http
