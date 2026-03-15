# Plano de Rodadas de Catalogo (Agente GPT)

Atualizado em: 2026-03-15

## Objetivo
Criar uma ferramenta simples, desacoplada e idempotente para popular o catalogo com cursos `small/basic`, usando GPT como agente para:

1. propor categorias e subcategorias;
2. propor sugestoes de cursos por subcategoria;
3. enfileirar geracao de trilha (`outline`) no backend atual.

Escopo da rodada inicial:
- 10 categorias principais
- 3 subcategorias por categoria
- 3 cursos por subcategoria
- idioma inicial: `pt`
- nivel inicial: `basic`
- estrategia de idioma futuro: traducao do curso existente (nao regenerar curso completo por idioma)

Total esperado da rodada: 90 seed items.

## Decisoes de Arquitetura
- Manter monolito atual (Next.js + PostgreSQL + Prisma + worker).
- Nao introduzir microservicos.
- Implementar como scripts locais (`scripts/catalog-tool/*`), sem acoplamento ao fluxo principal do app.
- Idempotencia no banco para permitir reruns sem duplicar.
- Variantes de nivel (`basic`, `medium`, `advanced`) compartilham o mesmo tema base por `course_family`.
- Idioma internacional sera tratado por pipeline de traducao futura sobre conteudo existente.

## Componentes Implementados
- Script de geracao da rodada:
  - `scripts/catalog-tool/generate-round.ts`
  - Gera taxonomia + sugestoes via OpenAI Responses API.
  - Upsert de categorias (depth 1 e 2).
  - Insercao idempotente em `catalog_seed_item`.

- Script de enfileiramento:
  - `scripts/catalog-tool/enqueue-round.ts`
  - Converte `catalog_seed_item.status=pending` em `course_family/course_variant`.
  - Cria/atualiza `generation_prompt`.
  - Cria `course_version` draft como ponte para prompt real.
  - Enfileira `generation_job` stage `outline` para o worker.

- Script de observabilidade de rodada:
  - `scripts/catalog-tool/report-round.ts`
  - Mostra status, cobertura por categoria e falhas.

## Modelo de Dados Usado
Tabelas principais da tool:
- `category`
- `catalog_seed_item`
- `course_family`
- `course_family_category`
- `course_variant`
- `course_version`
- `generation_prompt`
- `generation_job`

Campos chave para idempotencia:
- `catalog_seed_item`:
  - unique (`categoryId`, `language`, `level`, `titleNormalized`)
  - unique (`promptHash`, `language`, `level`, `categoryId`)

Isso permite novas rodadas sem duplicar sugestoes iguais na mesma categoria/idioma/nivel.

## Fases de Execucao

### Fase 1 - Planejamento da Rodada
Definir:
- `roundKey` (ex: `2026-03-wave-01`)
- idioma e nivel
- shape da rodada (10x3x3)

Saida:
- parametros fechados da rodada.

### Fase 2 - Gerar Taxonomia + Seed Items (GPT)
Rodar:

```bash
npm run catalog:round:generate -- \
  --round-key=2026-03-wave-01 \
  --main-categories=10 \
  --subcategories-per-main=3 \
  --courses-per-subcategory=3 \
  --language=pt \
  --level=basic \
  --model=gpt-4.1-mini
```

Saida esperada:
- categorias criadas/atualizadas;
- `catalog_seed_item` em `pending`;
- resumo JSON final com contadores.

### Fase 3 - Enfileirar no Pipeline Atual
Rodar:

```bash
npm run catalog:round:enqueue -- \
  --round-key=2026-03-wave-01 \
  --limit=5000 \
  --enqueue-outline=1
```

Saida esperada:
- items em `queued`;
- variantes criadas/atualizadas;
- `generation_job` stage `outline` pendentes.

### Fase 4 - Processar com Worker
Rodar worker:

```bash
npm run worker:generation
```

Saida esperada:
- outlines processados;
- variantes com `currentVersion` `partial/published`.

### Fase 5 - Verificacao Operacional da Rodada
Rodar:

```bash
npm run catalog:round:report -- --round-key=2026-03-wave-01
```

Saida esperada:
- distribuicao de status;
- cobertura por categoria;
- top falhas para reprocesso.

### Fase 6 - Re-Rodadas sem Duplicacao
Para ampliar catalogo:
- novo `roundKey`;
- mesma execucao dos scripts;
- itens repetidos sao ignorados via constraints.

## Logs e Auditoria
- Todos os payloads enviados ao modelo nesse fluxo sao logados por `logModelInputPayload` no terminal.
- Auditoria completa de chamadas de modelo ja existe no sistema via `generation_audit` e `generation_audit_payload`.

## Limites e Riscos Conhecidos
- Deduplicacao atual e deterministica por hash/titulo normalizado; similaridade semantica ainda nao esta implementada.
- Qualidade de taxonomia/sugestoes depende do prompt e modelo; pode exigir curadoria por rodada.
- Rodadas grandes elevam custo e latencia de chamadas de modelo.

## Evolucao Recomendada (Proxima Conversa)
1. Adicionar etapa opcional de aprovacao humana entre Fase 2 e Fase 3.
2. Incluir `depth=3` em categorias para dominios que precisarem granularidade extra.
3. Criar script de `retry` para `catalog_seed_item.status=failed`.
4. Registrar `coverPromptSuggestion` tambem em versao de curso quando esse campo existir no schema.
5. Projetar pipeline de traducao (PT -> EN/ES) sem nova geracao de outline/conteudo base.
