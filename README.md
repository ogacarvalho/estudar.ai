# AI Course Generator MVP

MVP monolitico local com Next.js + Prisma + PostgreSQL para gerar cursos via IA.

## Stack
- Next.js (App Router + Route Handlers)
- TypeScript
- Prisma + PostgreSQL
- Tailwind CSS

## Fluxo implementado
1. Tela de novo curso (input livre + modo automatico ou override manual)
2. Inferencia de modo (`foundational|market`) + selecao manual de escopo (`small|medium|large`)
3. Gera plano de curso dinamico (fases e etapas variaveis por escopo)
4. Salva no banco
5. Home mostra lista de cursos criados (abrir/apagar)
6. Tela do curso com bloqueio/desbloqueio por fase
7. Tela da etapa com geracao de aula estruturada sob demanda (JSON)
8. Conclusao da etapa e liberacao progressiva

## Configuracao
1. Copie variaveis de ambiente:
```bash
cp .env.example .env
```

2. Suba seu PostgreSQL local e ajuste `DATABASE_URL` (default deste projeto: porta `5433`).

3. Instale dependencias:
```bash
npm install
```

4. Gere client Prisma e aplique migration:
```bash
npm run prisma:generate
npm run prisma:migrate -- --name init
```

5. Rode o projeto:
```bash
npm run dev
```

6. Em outro terminal, rode o worker de geracao assincrona (quando `ASYNC_GENERATION_ENABLED=1`):
```bash
npm run worker:generation
```

7. Para migrar cursos legados para o novo catalogo (idempotente):
```bash
npm run backfill:catalog
```

8. Para migrar assets legados (`LessonAsset`) para tabela unificada `asset`:
```bash
npm run backfill:assets
```

9. Para auditar cobertura de vinculacao `LessonAsset -> Asset`:
```bash
npm run audit:assets
```

Ou rode tudo de uma vez (sobe PostgreSQL Docker + migrate + dev):
```bash
npm run dev:up
# ou
make up
```

## Provider de IA
- O adapter aceita `ai.provider` e `ai.model` por parametro nas rotas de geracao.
- Provider default: `openai`.
- Roteamento de modelo por escopo (`scope`):
  - `small`: curso/trilha em `gpt-4.1-mini`; subetapas em `gpt-4.1-mini`
  - `medium`: curso/trilha em `gpt-4.1-mini`; subetapas em `gpt-5`
  - `large`: curso/trilha em `gpt-5`; subetapas em `gpt-5`
- Conteudo da subetapa: `gpt-4.1-mini` (fluxo atual).
- `OPENAI_API_KEY` e a unica chave obrigatoria para o fluxo default.
- `OLLAMA_BASE_URL` e opcional (apenas quando `provider=ollama`).
- `AI_DEBUG_LOGS=1` habilita logs tecnicos de entrada/saida dos providers de IA.
- `ASYNC_GENERATION_ENABLED=1` ativa enfileiramento para geracao de subetapas e conteudo de aula (retorno `202` com `job`).
- `CATALOG_MODE_ENABLED=1` troca a home para modo catalogo (listagem + filtros por idioma/nivel/categoria).
- `LEGACY_COURSE_CREATION_ENABLED` controla `POST /api/courses`:
  - vazio: comportamento por modo (desliga legado quando `CATALOG_MODE_ENABLED=1`)
  - `1`: permite legado mesmo em modo catalogo
  - `0`: bloqueia legado sempre
- `LEGACY_COURSE_DISABLE_OBSERVED_AT` (ISO8601) define inicio da janela de observacao para fechamento da Fase 8 no `report:phases`.
- `CATALOG_LESSON_MAX_IN_FLIGHT_PER_VARIANT` limita jobs `lesson_content` simultaneos por curso/variante (default `8`).
- `CATALOG_LESSON_MAX_IN_FLIGHT_GLOBAL` limita jobs `lesson_content` simultaneos globais (default `80`).
- `CATALOG_ADMIN_TOKEN` protege endpoints internos de operacao em lote.
- `ASSET_STORAGE_PROVIDER=s3` ativa upload de novos assets em storage S3-compatible.
- Para `ASSET_STORAGE_PROVIDER=s3`, configure: `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
- `S3_STORAGE_VENDOR` define metadado do provider no banco (`r2|supabase|b2`, default `r2`).
- Para cutover de assets legados `local -> S3-compatible` use `npm run migrate:assets:s3 -- --dry-run` e depois execute sem `--dry-run`.
- Para seed em escala (arquivo de topicos), use `npm run seed:catalog:scale -- --topics-file=scripts/data/catalog-topics.example.txt --max-topics=1000 --languages=pt,en,es --levels=basic --enqueue-outline=1`.
- Para avaliar prontidao de fechamento das fases (3/4/5/7/8), rode `npm run report:phases`.
- Para gerar evidencia minima de progresso (Fase 5), rode `npm run smoke:phase5`.

## Estrutura de conteudo da aula
- A aula nao e mais markdown bruto.
- O backend salva em `LessonContent.contentJson`.
- O frontend renderiza em blocos:
  - cabecalho + objetivo
  - secoes com explicacao
  - exemplos destacados
  - exercicios
  - resumo
  - checklist

## Endpoints principais
- `POST /api/courses`
- `GET /api/courses/:id`
- `POST /api/lesson-nodes/:id/generate-content`
- `POST /api/lesson-nodes/:id/generate-asset`
- `POST /api/steps/:id/complete`
- `POST /api/generation-jobs` (enfileirar geracao)
- `GET /api/generation-jobs/:id` (consultar status de job)
- `GET /api/catalog/courses` (catalogo publicado com filtros e paginacao)
- `GET /api/catalog/courses/:variantId` (detalhe publicado por variante)
- `POST /api/catalog/enrollments` (matricula em variante do catalogo)
- `GET /api/catalog/enrollments` (listar matriculas do usuario)
- `GET /api/catalog/enrollments/by-variant?courseVariantId=...` (matricula/progresso do usuario para uma variante)
- `POST /api/catalog/enrollments/:enrollmentId/progress` (atualizar progresso por licao)
- `POST /api/catalog/lessons/:lessonId/generate-content` (geracao sob demanda de conteudo de licao no catalogo)
- `POST /api/catalog/lessons/:lessonId/generate-tts` (geracao sob demanda de audio/TTS da licao)
- `POST /api/catalog/lessons/:lessonId/generate-export` (geracao sob demanda de export `pdf|epub` da licao)
- `GET /api/catalog/ops/lazy-stats?hours=24` (metricas operacionais da geracao lazy)
- `POST /api/catalog/admin/batch-outline-jobs` (enqueue interno em lote de jobs `outline`, requer `x-admin-token`)
- `GET /api/catalog/admin/dedup-report?maxGroups=30` (relatorio admin de duplicidade por `prompt_hash` e `outline_hash`, requer `x-admin-token`)
- `POST /api/catalog/admin/seed-catalog` (seed em lote de `course_family`/`course_variant` com enqueue opcional de `outline`, requer `x-admin-token`)
- `POST /api/catalog/admin/publish-variants` (publicacao em lote de `current_version` para `partial|published`, requer `x-admin-token`)
- `GET /api/catalog/admin/catalog-overview` (visao executiva de catalogo e pipeline de jobs, requer `x-admin-token`)
- `GET /api/catalog/admin/phase-readiness` (relatorio de prontidao operacional das fases 3/4/5/7/8, requer `x-admin-token`)
- `POST /api/catalog/admin/promote-ready-variants` (promove `partial -> published` por cobertura minima de conteudo, com `dryRun`, requer `x-admin-token`)
- `GET /api/catalog/admin/qa-sample` (amostragem QA estratificada de variantes para revisao de qualidade, requer `x-admin-token`)
- `POST /api/catalog/admin/requeue-failed-jobs` (reencaminha jobs falhos/cancelados com filtros e opcional reset de tentativas, requer `x-admin-token`)
- `POST /api/catalog/admin/requeue-stuck-jobs` (reencaminha jobs `running` com `lockedAt` expirado, com filtros por stage/targetType, requer `x-admin-token`)

Painel operacional:
- `GET /catalog/admin` (UI para operar seed/batch/publicacao/QA/overview/dedupe)
- `GET /catalog/me?userId=...` (dashboard simples de progresso e continuidade por usuario)

Fluxo de imagem (opcional):
- `generate-content` retorna `imagePlan` e pode enfileirar `LessonAsset` pendente.
- `generate-asset` processa esse plano de forma assíncrona/idempotente.

Exemplo de parametro de IA:
```json
{
  "ai": {
    "provider": "openai",
    "model": "gpt-4.1-mini"
  }
}
```

## Observacoes
- Arquitetura propositalmente simples para entrega rapida de MVP.
- Sem Redis, microservicos ou multiagente real.
- Fila assincrona e workers ja estao ativos via PostgreSQL (`generation_job` + `worker:generation`).
- Assets legados ainda existem em `public/generated-assets`, com migracao gradual para storage unificado (`asset`) e provider S3-compatible.
- Endpoints de catalogo/progresso aceitam `x-user-id`; quando ausente, usam fallback `demo-user` para facilitar testes locais.
- Geracao lazy de licao no catalogo pode agendar prefetch simples da proxima licao (`prefetchNext/prefetchCount`).
- Em carga alta, o endpoint lazy pode retornar `429` para proteger throughput/custo.
- Worker `outline` aplica deduplicacao deterministica para evitar versoes duplicadas (por `prompt_hash + metadados normalizados` e `outline_hash`).
- Endpoint de batch `outline` aplica pre-checagem e ignora variantes com job em voo ou prompt equivalente ja publicado/parcial.

## Fluxo de desenvolvimento (GitFlow basico)
- Guia completo em `docs/GITFLOW.md`.

## Operacao de banco (backup/restore)
- Backup manual: `bash scripts/db-backup.sh`
- Restore manual: `bash scripts/db-restore.sh <arquivo.dump>`
- Guia operacional: `docs/BACKUP_RESTORE.md`

## Operacao do catalogo
- Runbook de operacao: `docs/CATALOG_OPERATIONS.md`
