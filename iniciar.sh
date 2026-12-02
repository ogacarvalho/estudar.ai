#!/usr/bin/env bash
# Sobe o CourseAI inteiro em segundo plano: banco (Docker), Kokoro (áudio), API (.NET) e site (Angular).
# Uso: ./iniciar.sh        Para parar: ./parar.sh        Logs: pasta .logs/
set -uo pipefail

RAIZ="$(cd "$(dirname "$0")" && pwd)"
LOGS="$RAIZ/.logs"
mkdir -p "$LOGS"

ok()    { printf '  \033[32m✓\033[0m %s\n' "$1"; }
falha() { printf '  \033[31m✗\033[0m %s\n' "$1"; }

esperar() {   # esperar <url> <segundos>
  for _ in $(seq 1 "$2"); do curl -s -o /dev/null -m 2 "$1" && return 0; sleep 1; done
  return 1
}

echo "Iniciando o CourseAI..."

# 1. Banco
if docker compose -f "$RAIZ/backend/docker-compose.yml" up -d >"$LOGS/banco.log" 2>&1; then
  for _ in $(seq 1 30); do docker exec courseai-banco pg_isready -U courseai -d courseai >/dev/null 2>&1 && break; sleep 1; done
  ok "Banco de dados (porta 5444)"
else
  falha "Banco de dados: veja .logs/banco.log (o Docker está aberto?)"; exit 1
fi

# 2. Kokoro (opcional: sem ele, o áudio usa a voz do navegador)
KOKORO="$RAIZ/../TTS/service.sh"
if curl -fsS -m 2 http://127.0.0.1:8880/health >/dev/null 2>&1; then
  ok "Kokoro já estava rodando (porta 8880)"
elif [ -x "$KOKORO" ] && "$KOKORO" start >"$LOGS/kokoro.log" 2>&1; then
  ok "Kokoro (porta 8880)"
else
  falha "Kokoro não iniciou (o áudio vai usar a voz do navegador): veja .logs/kokoro.log"
fi

# 3. API
if curl -s -o /dev/null -m 2 http://localhost:5080/api/contas/eu; then
  ok "API já estava rodando (porta 5080)"
else
  export DOTNET_ROOT="$HOME/.dotnet" PATH="$HOME/.dotnet:$PATH"
  (cd "$RAIZ/backend" && nohup dotnet run --project src/CourseAi --launch-profile http >"$LOGS/api.log" 2>&1 &)
  if esperar http://localhost:5080/api/contas/eu 90; then ok "API (porta 5080)"; else falha "API não respondeu: veja .logs/api.log"; fi
fi

# 4. Site
if curl -s -o /dev/null -m 2 http://localhost:4200; then
  ok "Site já estava rodando (porta 4200)"
else
  export NVM_DIR="$HOME/.nvm"
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh" >/dev/null
  (cd "$RAIZ/frontend" && nvm use >/dev/null && nohup npx ng serve --port 4200 >"$LOGS/site.log" 2>&1 &)
  if esperar http://localhost:4200 120; then ok "Site (porta 4200)"; else falha "Site não respondeu: veja .logs/site.log"; fi
fi

echo
echo "Pronto: abra http://localhost:4200"
