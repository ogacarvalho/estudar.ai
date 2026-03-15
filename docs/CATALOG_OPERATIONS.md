# Operacao do Catalogo (Runbook)

Atualizado em: 2026-03-15

Este runbook descreve a operacao diaria/semanal do catalogo usando os endpoints admin.

## 1. Pre-requisitos

- Aplicacao em execucao (`npm run dev` ou deploy ativo).
- Worker em execucao (`npm run worker:generation`).
- `CATALOG_ADMIN_TOKEN` definido no ambiente.

Variaveis auxiliares para exemplos:

```bash
export BASE_URL="http://localhost:3000"
export ADMIN_TOKEN="<seu_token_admin>"
```

## 2. Health rapido (inicio do dia)

1. Overview geral:

```bash
curl -s "$BASE_URL/api/catalog/admin/catalog-overview" \
  -H "x-admin-token: $ADMIN_TOKEN" | jq
```

2. Fila lazy (janela de 24h):

```bash
curl -s "$BASE_URL/api/catalog/ops/lazy-stats?hours=24" | jq
```

3. Relatorio de dedupe:

```bash
curl -s "$BASE_URL/api/catalog/admin/dedup-report?maxGroups=30" \
  -H "x-admin-token: $ADMIN_TOKEN" | jq
```

4. Prontidao de fases (3/4/5/7/8):

```bash
npm run report:phases
```

Para validar rapidamente a Fase 5 (matricula + progresso), execute:

```bash
npm run smoke:phase5
```

Opcional via endpoint admin:

```bash
curl -s "$BASE_URL/api/catalog/admin/phase-readiness" \
  -H "x-admin-token: $ADMIN_TOKEN" | jq
```

## 3. Seed de novos topicos

Use para adicionar novos temas ao catalogo (multi-idioma/nivel):

```bash
curl -s -X POST "$BASE_URL/api/catalog/admin/seed-catalog" \
  -H "Content-Type: application/json" \
  -H "x-admin-token: $ADMIN_TOKEN" \
  -d '{
    "topics": ["Rust", "Go", "Kubernetes", "React Native"],
    "languages": ["pt","en","es"],
    "levels": ["basic"],
    "enqueueOutline": true,
    "onlyWithoutCurrentVersion": true
  }' | jq
```

## 4. Enfileirar outlines em lote

Para reforcar backlog de geracao de estrutura:

```bash
curl -s -X POST "$BASE_URL/api/catalog/admin/batch-outline-jobs" \
  -H "Content-Type: application/json" \
  -H "x-admin-token: $ADMIN_TOKEN" \
  -d '{
    "limit": 200,
    "onlyWithoutCurrentVersion": true
  }' | jq
```

## 5. QA por amostragem antes de publicar

Gera amostra reprodutivel de variantes:

```bash
curl -s "$BASE_URL/api/catalog/admin/qa-sample?status=partial&sampleSize=30&seed=2026-03-15" \
  -H "x-admin-token: $ADMIN_TOKEN" | jq
```

## 6. Promocao por prontidao (coverage)

1. Dry-run:

```bash
curl -s -X POST "$BASE_URL/api/catalog/admin/promote-ready-variants" \
  -H "Content-Type: application/json" \
  -H "x-admin-token: $ADMIN_TOKEN" \
  -d '{
    "minCoveragePercent": 60,
    "limit": 200,
    "dryRun": true
  }' | jq
```

2. Execucao real:

```bash
curl -s -X POST "$BASE_URL/api/catalog/admin/promote-ready-variants" \
  -H "Content-Type: application/json" \
  -H "x-admin-token: $ADMIN_TOKEN" \
  -d '{
    "minCoveragePercent": 60,
    "limit": 200,
    "dryRun": false
  }' | jq
```

## 7. Publicacao manual em lote

Para casos de operacao assistida:

```bash
curl -s -X POST "$BASE_URL/api/catalog/admin/publish-variants" \
  -H "Content-Type: application/json" \
  -H "x-admin-token: $ADMIN_TOKEN" \
  -d '{
    "targetStatus": "published",
    "limit": 150
  }' | jq
```

## 8. Recovery de jobs falhos

Reencaminhar falhas de `lesson_content` (ultimas 24h):

```bash
curl -s -X POST "$BASE_URL/api/catalog/admin/requeue-failed-jobs" \
  -H "Content-Type: application/json" \
  -H "x-admin-token: $ADMIN_TOKEN" \
  -d '{
    "stage": "lesson_content",
    "targetType": "lesson",
    "sinceHours": 24,
    "limit": 300,
    "resetAttempts": true
  }' | jq
```

## 8.1 Recovery de jobs travados (running)

Reencaminhar jobs presos em `running` quando `locked_at` expirar:

```bash
curl -s -X POST "$BASE_URL/api/catalog/admin/requeue-stuck-jobs" \
  -H "Content-Type: application/json" \
  -H "x-admin-token: $ADMIN_TOKEN" \
  -d '{
    "stage": "lesson_content",
    "targetType": "lesson",
    "lockTimeoutMinutes": 30,
    "limit": 300
  }' | jq
```

## 9. Rotina recomendada

Diario:

1. `catalog-overview`
2. `lazy-stats`
3. `qa-sample`
4. `promote-ready-variants` (dry-run + execucao quando aprovado)

Semanal:

1. `dedup-report`
2. `seed-catalog`
3. `batch-outline-jobs`
4. `requeue-failed-jobs` (se houver backlog de falhas)
5. `requeue-stuck-jobs` (se houver jobs `running` antigos)

## 10. Alertas operacionais sugeridos

- `failureRatePercent` em lazy stats > 10%.
- `inFlight` muito alto por periodo prolongado.
- crescimento continuo de grupos no `dedup-report`.
- queda abrupta de cobertura em QA sample.

## 11. Cutover de assets local para S3-compatible

Use este fluxo para concluir migracao de assets legados (`asset.storage_provider=local`) para bucket.

Pre-requisitos:

- `ASSET_STORAGE_PROVIDER=s3`
- `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` configurados
- `S3_STORAGE_VENDOR` definido (`r2|supabase|b2`)
- Opcional: `S3_PUBLIC_BASE_URL` para URL publica canonica

1. Dry-run (sem upload e sem update em banco):

```bash
npm run migrate:assets:s3 -- --dry-run
```

2. Execucao real:

```bash
npm run migrate:assets:s3
```

3. Auditoria final:

```bash
npm run audit:assets
```

Saida esperada:

- `audit:assets` com `missingUnified=0`
- assets novos apontando para `public_url` remota

## 12. Seed de catalogo em escala (1000+ cursos)

Quando houver meta de expansao rapida, use o script local de seed por arquivo:

```bash
npm run seed:catalog:scale -- \
  --topics-file=scripts/data/catalog-topics.example.txt \
  --max-topics=1000 \
  --languages=pt,en,es \
  --levels=basic \
  --enqueue-outline=1 \
  --only-without-current-version=1
```

Opcoes uteis:

- `--category-slug=tecnologia-linguagens` para associar familias em uma categoria.
- `--enqueue-outline=0` para apenas criar familias/variantes sem carga de jobs.
