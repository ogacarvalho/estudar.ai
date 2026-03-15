# Plano de Evolucao para Catalogo de Cursos IA

Data de referencia: 2026-03-15

## 1. Contexto e Objetivo

Este documento detalha a evolucao do sistema atual (geracao de curso por prompt em tempo de request) para um **catalogo grande de cursos gerados por IA**, mantendo a arquitetura simples:

- monolito Next.js
- PostgreSQL
- Prisma
- workers internos
- sem microservicos

Objetivo de negocio:

- suportar 1.000 a 10.000 cursos no catalogo
- suportar PT/EN/ES e niveis basic/medium/advanced
- publicar cursos de forma incremental
- habilitar progresso por usuario
- habilitar assets multiplos (cover, TTS, audiobook, PDF, EPUB)
- versionar cursos e registrar prompts de geracao
- preparar mecanismo anti-duplicacao

## 2. Principios Arquiteturais

1. Nenhum processamento pesado dentro de request HTTP.
2. Toda geracao vira job assincrono em fila Postgres.
3. Modelo legado continua ativo durante transicao.
4. Migrations aditivas primeiro, remocoes so no fim.
5. Assets fora de `/public`, com metadados centralizados em banco.
6. Idempotencia obrigatoria em jobs e geracao de assets.

## 3. Estado Atual (Resumo Tecnico)

- API em camadas (route -> controller -> use case -> repository).
- Geracao de substeps/conteudo com status persistido (`running/succeeded/failed`).
- Asset de imagem ja possui fluxo e persistencia (`LessonAsset`), mas storage local.
- Progresso hoje e do curso (nao por usuario).
- Create course ainda usa nucleo legado (`lib/course-generation`).

## 4. Visao Geral das Fases

- Fase 0: Fundacao operacional
- Fase 1: Novo modelo de dados (catalog layer)
- Fase 2: Fila Postgres + workers
- Fase 3: Migracao de storage de assets
- Fase 4: Catalogo grande + publicacao parcial
- Fase 5: Progresso individual por usuario
- Fase 6: Geracao incremental sob demanda de consumo
- Fase 7: Deteccao de duplicidade
- Fase 8: Consolidacao e descomissionamento legado

## 4.1 Status Atual de Execucao (2026-03-15)

- `Fase 0`: **concluida (baseline)**  
  `scripts/db-backup.sh`, `scripts/db-restore.sh` e `docs/BACKUP_RESTORE.md` entregues.
- `Fase 1`: **concluida**  
  schema Prisma com catalog layer + jobs + assets + progresso por usuario; migration aplicada; backfill catalogo executado (`npm run backfill:catalog`).
- `Fase 2`: **concluida (MVP funcional)**  
  `worker/generation-worker.ts` ativo com `SKIP LOCKED`, retry/backoff, watchdog e APIs de job (`POST /api/generation-jobs`, `GET /api/generation-jobs/:id`); fluxo assincrono habilitavel por `ASYNC_GENERATION_ENABLED=1`.
- `Fase 3`: **em andamento (quase concluida)**  
  adapter S3-compatible implementado, tabela `asset` ativa, backfill de assets executado (`npm run backfill:assets`), vinculacao `lesson_asset.unified_asset_id` aplicada e runbook operacional atualizado (`docs/CATALOG_OPERATIONS.md`).  
  Entregue script de cutover `npm run migrate:assets:s3` (com `--dry-run`) para migrar assets `local -> S3-compatible` e atualizar `asset.public_url/storage_provider`.  
  Leitura do catalogo e derivados ajustada para consumir URL publica via `asset.public_url` (sem fallback em `asset.path`).  
  Pendente: executar cutover no ambiente alvo e validar auditoria final pos-migracao.
- `Fase 4`: **iniciada (primeira entrega)**  
  APIs `GET /api/catalog/courses` e `GET /api/catalog/courses/:variantId`, home em modo catalogo por `CATALOG_MODE_ENABLED=1` e pagina de detalhe `/catalog/[variantId]`.  
  Entregue endpoint interno de lote `POST /api/catalog/admin/batch-outline-jobs` para acelerar publicacao parcial em escala.  
  Entregue endpoint admin `POST /api/catalog/admin/seed-catalog` para criar familias/variantes em massa (multi-idioma e niveis) com enqueue opcional de `outline`.  
  Entregues endpoints admin de operacao de publicacao (`POST /api/catalog/admin/publish-variants`), promocao por prontidao de conteudo (`POST /api/catalog/admin/promote-ready-variants`), amostragem QA (`GET /api/catalog/admin/qa-sample`) e visao executiva (`GET /api/catalog/admin/catalog-overview`).  
  Entregue painel operacional `/catalog/admin` para operacao dos fluxos de seed, batch, publicacao, QA, overview e dedupe.  
  Entregue endpoint de recovery `POST /api/catalog/admin/requeue-failed-jobs` para reprocessar falhas de pipeline com filtros operacionais.  
  Entregue endpoint admin `POST /api/catalog/admin/requeue-stuck-jobs` para recuperar jobs travados em `running` por timeout de lock.  
  Entregue runbook operacional `docs/CATALOG_OPERATIONS.md` com rotinas diaria/semanal e playbooks de recovery/publicacao.  
  Entregue script de seed em escala `npm run seed:catalog:scale` (arquivo de topicos, 1000+ entradas, multi-idioma/nivel e enqueue idempotente de `outline`).
- `Fase 5`: **iniciada (backend base)**  
  APIs de matricula/progresso (`POST/GET /api/catalog/enrollments`, `GET /api/catalog/enrollments/by-variant`, `POST /api/catalog/enrollments/:enrollmentId/progress`) com calculo de `progress_percent` e `last_lesson_id`, tela de detalhe `/catalog/[variantId]` integrada com acoes de "iniciar curso" e "concluir licao", e dashboard `/catalog/me` para continuidade por usuario.
- `Fase 6`: **iniciada (base tecnica)**  
  endpoint `POST /api/catalog/lessons/:lessonId/generate-content` para lazy generation por consumo, com processamento assíncrono em `generation_job` (`stage=lesson_content`, `targetType=lesson`), polling no frontend, prefetch controlado das proximas licoes e guardrails de throughput/custo (limites por variante e globais + retorno 429 em alta carga).  
  Observabilidade operacional adicionada via `GET /api/catalog/ops/lazy-stats` (taxa de sucesso/falha/retry, fila em voo e latencia media).  
  Derivado sob demanda entregue para audio via `POST /api/catalog/lessons/:lessonId/generate-tts` (stage `tts` no worker).  
  Derivados sob demanda de export entregues via `POST /api/catalog/lessons/:lessonId/generate-export` (`pdf|epub`) com registro em `asset` e links de download na UI.
- `Fase 7`: **iniciada (deduplicacao base)**  
  deduplicacao deterministica no worker de `outline`: reutilizacao de versao por `prompt_hash + title_normalized + category_id + language + level` e por `outline_hash` (no mesmo variant), evitando criar versoes duplicadas.  
  pre-checagem tambem aplicada no endpoint admin de batch (`outline`) para nao enfileirar variantes com job em voo ou prompt equivalente ja atendido.  
  endpoint admin de auditoria `GET /api/catalog/admin/dedup-report` entregue para visibilidade de duplicidade (grupos por `prompt_hash` e `outline_hash`).
- `Fase 8`: **iniciada (hardening de transicao)**  
  guard de desativacao do fluxo legado `POST /api/courses` entregue (por default desabilita legado quando `CATALOG_MODE_ENABLED=1`, com override `LEGACY_COURSE_CREATION_ENABLED`).  
  script de prontidao de fases entregue (`npm run report:phases`) para consolidar decisao de fechamento operacional de 3/4/5/7/8.  
  endpoint admin `GET /api/catalog/admin/phase-readiness` e painel `/catalog/admin` agora exibem prontidao operacional consolidada das fases.  
  janela de observacao de desligamento do legado pode ser marcada por `LEGACY_COURSE_DISABLE_OBSERVED_AT` (ISO8601).

Proxima fase recomendada: **fechar Fase 3** e iniciar **Fase 4 (catalogo publico)**.

## 5. Planejamento Detalhado por Fase

## Fase 0 - Fundacao Operacional

### Objetivo
Criar base segura para escalar geracao (backup, observabilidade minima e guardrails de rollout).

### Escopo

- definir rotina de backup de banco
- definir padrao de logs de job
- definir feature flags de transicao
- definir SLOs basicos

### Tarefas Tecnicas

1. Criar runbook de backup/restore com teste de restauracao.
2. Criar script de backup diario (`pg_dump`) com retencao.
3. Instrumentar logs estruturados para pipeline de geracao.
4. Criar flags:
- `CATALOG_MODE_ENABLED`
- `ASYNC_GENERATION_ENABLED`
- `S3_ASSET_STORAGE_ENABLED`
5. Criar endpoint de health para worker.

### Entregaveis

- documento operacional de backup e restore
- script agendavel de backup
- logs estruturados minimos para jobs

### Criterios de Aceite

- restauracao validada em ambiente de teste
- backup diario automatico funcionando
- logs de job com `job_id`, `stage`, `status`, `duration_ms`

### Riscos e Mitigacao

- risco: backup sem restauracao testada
- mitigacao: restore drill semanal no inicio

## Fase 1 - Modelo de Dados (Catalog Layer)

### Objetivo
Introduzir o modelo de catalogo sem quebrar o legado.

### Escopo
Criar tabelas novas mantendo tabelas atuais.

### Tabelas Novas

- `course_family`
- `course_variant`
- `course_version`
- `module`
- `lesson`
- `lesson_content`
- `category`
- `course_family_category`
- `prompt_template`
- `generation_prompt`
- `generation_job`
- `asset`
- `user_course_enrollment`
- `user_lesson_progress`

### Regras de Integridade e Indices

1. `course_variant`: `UNIQUE(family_id, language, level)`.
2. `course_version`: `UNIQUE(variant_id, version_number)`.
3. `course_family.slug`: unico.
4. `course_version` deve incluir `status` e `generation_stage` para rastrear versoes parciais.
5. `category.slug` e `category.path` indexados.
6. `category.parent_id` indexado para navegacao hierarquica.
7. `generation_job(status, available_at)` para poll eficiente.
8. `generation_prompt(prompt_hash, language, level, category_id)` indexado.
9. `asset(storage_provider, path)` unico.
10. `asset.created_by_job_id` como FK para rastreabilidade de origem.
11. `user_lesson_progress(enrollment_id, lesson_id)` unico.

### Tarefas Tecnicas

1. Migrations Prisma aditivas.
2. Criar novos ports e repositories (`modules/catalog`, `modules/generation`).
3. Criar mapeamento de status de publicacao.
4. Backfill inicial 1:1 do legado para `family/variant/version`.

### Entregaveis

- schema Prisma atualizado
- migrations aplicadas
- backfill inicial executavel

### Criterios de Aceite

- aplicacao sobe sem regressao
- leitura legado continua funcionando
- um curso legado pode ser representado no novo modelo

### Riscos e Mitigacao

- risco: divergencia entre modelo legado e novo
- mitigacao: reconciliacao diaria por script de consistencia

## Fase 2 - Fila de Geracao em PostgreSQL

### Objetivo
Retirar processamento pesado das requests e mover para workers.

### Escopo

- criar worker de geracao
- transformar endpoints de geracao em enfileiramento
- implementar idempotencia e retry

### Design de Job

Campos recomendados adicionais:

- `idempotency_key`
- `priority`
- `available_at`
- `locked_by`
- `locked_at`
- `max_attempts`
- `last_error`

Controle minimo de execucao:

- usar `attempts` + `max_attempts` para interromper retries infinitos
- persistir ultimo erro em `last_error`
- aplicar backoff exponencial em caso de falha
- reencaminhar jobs travados quando `locked_at` ultrapassar timeout definido

Query base de consumo:

```sql
SELECT * FROM generation_job
WHERE status = 'pending' AND available_at <= now()
ORDER BY priority DESC, created_at ASC
FOR UPDATE SKIP LOCKED
LIMIT 1;
```

### Tarefas Tecnicas

1. Criar `worker/generation-worker.ts`.
2. Criar loop de consumo com transacao e lock pessimista.
3. Implementar estagios:
- `outline`
- `substeps`
- `lesson_content`
- `tts`
- `cover`
4. Endpoints HTTP retornam `202 Accepted` com `jobId`.
5. Implementar retry exponencial com limite de tentativas.
6. Implementar dead-letter logico (`status=failed` + erro final).
7. Implementar guarda por `max_attempts`.
8. Implementar watchdog para jobs travados (`locked_at` vencido).

### Entregaveis

- worker rodando local/prod
- API de criacao/consulta de job
- pipeline assincrono funcional

### Criterios de Aceite

- nenhuma geracao pesada em request HTTP
- multiplos workers sem conflito
- jobs nao processados em duplicidade

### Riscos e Mitigacao

- risco: job preso em `running`
- mitigacao: watchdog para requeue por timeout de lock

## Fase 3 - Storage S3-Compatible

### Objetivo
Remover dependencia de `/public` para assets.

### Escopo

- adicionar provider S3-compatible
- migrar covers e audios novos para bucket
- registrar 100% dos assets em tabela unica `asset`

### Tarefas Tecnicas

1. Criar `S3AssetStorageAdapter` (R2/Supabase/B2 via S3 API).
2. Ajustar `AssetStoragePort` para URL publica/assinada.
3. Migrar fluxo de image asset atual para tabela `asset` com `public_url`.
4. Script de migracao de arquivos legados (`public/generated-assets` -> bucket).
5. Registrar `created_by_job_id` no asset para auditoria de pipeline.
6. Ajustar servico de leitura para usar `public_url` sem recalculo em runtime quando aplicavel.

### Entregaveis

- adapter S3 pronto
- pipeline de upload em producao
- migracao de assets legados concluida

### Criterios de Aceite

- assets novos nao gravam em disco local
- metadados completos no banco (`mime`, `size`, `checksum`, `status`)

### Riscos e Mitigacao

- risco: quebra de URL de assets antigos
- mitigacao: camada de compatibilidade temporaria com fallback

## Fase 4 - Catalogo Grande e Publicacao Parcial

### Objetivo
Operar como catalogo e nao como gerador interativo principal.

### Escopo

- criar navegacao de catalogo
- publicar curso parcialmente (cover + roadmap + modulos)
- mover geracao por prompt para fluxo interno/admin

### Tarefas Tecnicas

1. Criar APIs de catalogo:
- listagem por categoria
- filtros por idioma/nivel
- pagina de variante e versao publicada
2. Implementar estados de publicacao:
- `draft`, `partial`, `published`, `archived`
3. Criar painel interno para enfileirar geracao em lote.
4. Job de seed para gerar ~1.000 cursos basicos.

### Entregaveis

- frontend de catalogo
- pipeline de publicacao parcial
- lote inicial de cursos

### Criterios de Aceite

- usuario consegue navegar e consumir catalogo sem fluxo de prompt
- 1.000 cursos com cover + estrutura publicados

### Riscos e Mitigacao

- risco: baixa qualidade em lote
- mitigacao: amostragem QA por categoria e bloqueio de publicacao automatica em erro

## Fase 5 - Progresso Individual por Usuario

### Objetivo
Persistir progresso por usuario e por aula.

### Escopo

- matricula em variante
- trilha de progresso por aula
- resume de progresso por curso

### Tarefas Tecnicas

1. Criar endpoints de enrollment.
2. Criar endpoints de update de progresso.
3. Calcular `progress_percent` de `user_course_enrollment`.
4. Atualizar UI para "continuar de onde parei".

### Entregaveis

- progresso por usuario funcional
- dashboards basicos de conclusao

### Criterios de Aceite

- dois usuarios com progresso independente na mesma variante
- `last_lesson_id` e `consumed_seconds` atualizados corretamente

### Riscos e Mitigacao

- risco: race condition no update de progresso
- mitigacao: upsert com chave unica e controle por `updated_at`

## Fase 6 - Geracao Incremental por Consumo

### Objetivo
Gerar conteudo detalhado apenas quando houver demanda de consumo.

### Escopo

- ao abrir modulo/aula sem conteudo, enfileirar job
- prefetch opcional de proximas aulas
- gerar TTS/audiobook/PDF/EPUB sob demanda

### Tarefas Tecnicas

1. Hook de consumo dispara job se `lesson_content` ausente.
2. Endpoint de polling de status de geracao por aula.
3. Caches curtos para reduzir latencia de leitura.
4. Politica de pre-geracao para top cursos.

### Entregaveis

- pipeline lazy de `lesson_content`
- assets derivados sob demanda

### Criterios de Aceite

- curso parcial pode ser consumido sem bloquear usuario
- conteudo aparece apos job concluir sem erro manual

### Riscos e Mitigacao

- risco: latencia alta na primeira leitura
- mitigacao: placeholder + prefetch de proximas licoes

## Fase 7 - Anti-Duplicacao

### Objetivo
Reduzir proliferacao de cursos equivalentes.

### Escopo

- normalizacao de prompt
- hash de prompt
- hash de outline
- metadados normalizados para deduplicacao
- decisao de reaproveitamento

### Tarefas Tecnicas

1. Criar normalizador canonico de prompt.
2. Salvar `prompt_hash` em `generation_prompt`.
3. Salvar `outline_hash` em `course_version`.
4. Salvar `title_normalized`, `category_id`, `language`, `level` para comparacao deterministica.
5. Antes de gerar:
- buscar por `prompt_hash` equivalente
- buscar por `outline_hash` equivalente
- buscar por `title_normalized + category_id + language + level`
6. Se duplicado, vincular em familia/variante existente.

### Entregaveis

- fluxo de deduplicacao deterministico
- relatorio de taxa de reaproveitamento

### Criterios de Aceite

- reducao mensuravel de duplicados
- mesma entrada nao gera curso novo indevidamente

### Riscos e Mitigacao

- risco: falso positivo de duplicidade
- mitigacao: limiar conservador + override manual no painel interno

## Fase 8 - Consolidacao e Descomissionamento Legado

### Objetivo
Finalizar transicao para arquitetura de catalogo.

### Escopo

- remover caminhos legados de geracao sincronos
- consolidar dominio em modulos novos
- atualizar documentacao final

### Tarefas Tecnicas

1. Remover endpoints/fluxos antigos nao usados.
2. Remover tabelas legadas somente apos janela de observacao.
3. Atualizar `docs/ARQUITETURA.md` para estado final.
4. Revisar suite de testes e cobertura.

### Entregaveis

- plataforma em modo catalogo como padrao
- codigo legado minimizado

### Criterios de Aceite

- nenhuma dependencia funcional do fluxo antigo em producao
- arquitetura documentada e estavel

### Riscos e Mitigacao

- risco: remover legado cedo demais
- mitigacao: feature flag + deprecacao por etapas + rollback definido

## 6. Backlog Tecnico por Trilha

### Dados e Prisma

1. criar migrations aditivas de catalogo
2. criar indices de leitura e fila
3. criar scripts de backfill e reconciliacao

### API e Aplicacao

1. criar modulo `catalog`
2. criar modulo `generation`
3. converter endpoints de geracao para assincronos
4. criar APIs de status de job

### Worker

1. processo unico `generation-worker`
2. lock com `SKIP LOCKED`
3. retry/backoff
4. watchdog de jobs travados

### Frontend

1. home de catalogo com filtros
2. pagina de curso por variante/versao
3. estado de carregamento de licao em geracao
4. progresso por usuario

### Storage

1. adapter S3-compatible
2. migracao de assets antigos
3. validacao de checksum e mime

### Qualidade

1. testes unitarios de policies e use-cases novos
2. testes de integracao de job worker
3. testes de contrato HTTP (`202 + polling`)

## 7. Estrategia de Rollout

1. Deploy com tabelas novas sem uso em runtime.
2. Ativar worker em modo sombra (sem publicar resultado).
3. Ativar `ASYNC_GENERATION_ENABLED` para percentual baixo interno.
4. Migrar storage e ativar `S3_ASSET_STORAGE_ENABLED`.
5. Ativar `CATALOG_MODE_ENABLED` para trafego principal.
6. Desativar gradualmente fluxo legado.

## 8. Plano de Testes por Fase

- Fase 1: migration + integridade referencial + backfill.
- Fase 2: concorrencia com multiplos workers e idempotencia.
- Fase 3: upload/download/URL de assets e migracao legada.
- Fase 4: performance de listagem e filtros do catalogo.
- Fase 5: consistencia de progresso entre sessoes.
- Fase 6: UX de geracao lazy sem bloqueio.
- Fase 7: taxa de falso positivo/negativo na deduplicacao.
- Fase 8: regressao completa e smoke final.

## 9. Indicadores de Sucesso

1. tempo medio de publicacao parcial por curso
2. taxa de falha de jobs por estagio
3. throughput de jobs/hora por worker
4. tempo medio de primeira leitura de aula sob demanda
5. cobertura de assets gerados com sucesso
6. taxa de duplicados evitados
7. progresso medio por usuario inscrito

## 10. Definicao de Pronto (DoD)

Cada fase so encerra quando houver:

1. codigo entregue com migration e testes minimos
2. observabilidade e logs dos fluxos novos
3. documentacao tecnica atualizada
4. checklist de rollback validado
5. aceite funcional em ambiente de homologacao

## 11. Dependencias e Ordem Recomendada

- Fase 0 e pre-requisito para Fase 2+.
- Fase 1 e pre-requisito para Fases 2, 4, 5, 6, 7.
- Fase 3 deve ocorrer antes de escalar catalogo (Fase 4).
- Fase 5 pode iniciar em paralelo ao fim da Fase 4.
- Fase 7 depende de dados historicos de prompts/outline (Fases 1, 2, 4).
- Fase 8 apenas apos janela estavel de operacao do catalogo.

## 12. Recomendacao de Execucao em Sprints

Sugestao pragmatica (8 a 12 semanas, equipe enxuta):

- Sprint 1: Fase 0 + inicio Fase 1
- Sprint 2: concluir Fase 1 + inicio Fase 2
- Sprint 3: concluir Fase 2 + inicio Fase 3
- Sprint 4: concluir Fase 3 + inicio Fase 4
- Sprint 5: concluir Fase 4 + Fase 5
- Sprint 6: Fase 6 + inicio Fase 7
- Sprint 7: concluir Fase 7 + Fase 8
