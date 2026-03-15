# Arquitetura Atual do Sistema (Monolito Modular)

Atualizado em: 2026-03-15

## Header Comercial do Projeto

**Nome de produto (estado atual):** AI Course Generator MVP  
**Proposta de valor:** transformar um objetivo de estudo livre em uma trilha estruturada, progressiva e acionavel, com conteudo por subetapa gerado sob demanda e suporte multimodal (texto, imagem contextual opcional e TTS).  
**Problema que resolve:** usuarios travam na curadoria do que estudar, na ordem de aprendizado e na conversao de teoria em execucao pratica.  
**Entregavel de negocio:** plano de curso + progresso rastreavel + microconteudos orientados por objetivo, reduzindo tempo entre "quero aprender" e "estou executando".  
**Diferencial atual:** combinacao de sequenciamento pedagogico/mercado, granularidade por subetapa, bloqueio progressivo de fases e pipeline opcional de assets didaticos sem exigir infraestrutura distribuida.  
**Perfil de uso atual:** operacao local/dev e MVP funcional para validacao rapida de produto.

## 1. Visao Geral

O sistema e um **monolito Next.js App Router** com organizacao em **modular monolith**:

- modulo `courses`: criacao, leitura e remocao de cursos;
- modulo `learning`: subetapas, conteudo de aula, assets de imagem e conclusao de etapa;
- modulo `shared`: erros, mapeamento HTTP e utilitarios transversais.

Persistencia em PostgreSQL via Prisma. Integracoes de IA sao feitas por adapters (OpenAI e Ollama para texto; OpenAI Images para imagem). O frontend usa SSR + client components, consumindo APIs internas para mutacoes.

## 2. Decisoes de Arquitetura Vigentes

1. **Monolito modular em vez de microservicos**
- Escolha intencional para reduzir custo de entrega e complexidade operacional.

2. **Fluxo API com camadas (route -> controller -> use case -> repository/policies)**
- Regras de negocio nao ficam em route handlers.

3. **Leitura principal via SSR direto no Prisma; mutacoes via API interna**
- Paginas `app/` consultam banco direto no servidor para renderizar estado inicial.
- Acoes do usuario no client usam `/api/*`.

4. **Idempotencia por estado persistido no banco**
- Status de geracao impedem corrida e reentrada em subetapas/conteudo/assets.

5. **Pipeline de imagem desacoplado e opcional**
- Conteudo textual nao depende de sucesso da imagem para concluir fluxo.

6. **CreateCourse ainda encapsula nucleo legado (`lib/course-generation`)**
- Ja isolado em use case, mas nao totalmente migrado para portas de repositorio como os demais fluxos.

## 3. Stack e Ambiente

- Next.js `15.2.2` (App Router)
- React `19`
- TypeScript `5.8`
- Prisma `6.5` + PostgreSQL
- Vitest para testes unitarios
- Tailwind CSS

Scripts relevantes:

- `npm run dev`
- `npm run dev:up` (sobe Kokoro + Postgres + migrate + dev)
- `npm run test`
- `npm run prisma:migrate`

## 4. Estrutura Logica do Codigo

```text
src/
  app/
    api/...
    page.tsx
    course/[id]/page.tsx
    course/[id]/step/[stepId]/page.tsx
  modules/
    courses/
      application/
      domain/
      infrastructure/
      presentation/
    learning/
      application/
      domain/
      infrastructure/
      presentation/
  lib/
    ai/
    course-generation/
    content-generation/
    tts/
    db/
  shared/
    infra/
    kernel/
    validation/
  components/
    ...
prisma/schema.prisma
docs/ARQUITETURA.md
```

## 5. Modelo de Dados (Prisma)

Entidades centrais:

- `Course` -> `Phase[]`
- `Phase` -> `Step[]`
- `Step` -> `LessonNode[]`
- `LessonNode` -> `LessonContent?` e `LessonAsset[]`

Enums relevantes:

- `OrderingMode`: `foundational | market`
- `CourseScope`: `small | medium | large`
- `GenerationStatus`: `idle | running | succeeded | failed`
- `LessonAssetStatus`: `pending | processing | succeeded | failed`
- `LessonImageKind`: `photo | illustration`

Campos de controle arquitetural:

- `Step.substepsGenerationStatus/Error/At`
- `LessonNode.contentGenerationStatus/Error/At`
- `LessonAsset` com chave unica por (`lessonNodeId`, `promptHash`, `model`, `quality`, `width`, `height`) para deduplicacao de pedido.

## 6. Fluxos HTTP Implementados

### 6.1 `POST /api/courses`

- Route: `src/app/api/courses/route.ts`
- Controller: `create-course.controller`
- Use case: `CreateCourseUseCase`
- Nucleo chamado: `lib/course-generation/create-course`

Fluxo funcional:

1. valida payload (`prompt`, `scope`, `orderingMode?`, `ai?`);
2. infere intencao/ordering;
3. gera plano com IA;
4. expande/valida fases e etapas;
5. persiste curso completo (inclui substeps iniciais);
6. retorna curso criado.

### 6.2 `GET /api/courses/:id`

- Use case calcula progresso e desbloqueio por fase.
- Retorna curso enriquecido com `progress` e `phase.isUnlocked`.

### 6.3 `DELETE /api/courses/:id`

- Verifica existencia antes de remover.
- Delete cascata pelo schema relacional.

### 6.4 `POST /api/steps/:id/generate-substeps`

- Aplica policy de fase desbloqueada.
- Se ja existir `lessonNodes`, retorna sem regerar.
- Garante exclusao mutua por `substepsGenerationStatus=running`.
- Gera com IA, normaliza para 3..6 itens, faz upsert e marca status final.

### 6.5 `POST /api/lesson-nodes/:id/generate-content`

- Aplica policy de fase desbloqueada.
- Se conteudo ja existe, retorna cache persistido e ultimo asset bem-sucedido.
- Garante exclusao mutua por `contentGenerationStatus=running`.
- Gera aula estruturada (JSON), valida contrato e persiste `LessonContent`.
- Normaliza `imagePlan`; se permitido por limites, cria `LessonAsset` pendente.

### 6.6 `POST /api/lesson-nodes/:id/generate-asset`

- Seleciona asset pendente/falho por `lessonNodeId` (ou `assetId` explicito).
- Aplica policy de geracao de imagem.
- Marca `processing` via update atomico.
- Chama provider de imagem, faz upload local e marca `succeeded`.
- Em erro, marca `failed` e retorna `skipped` sem quebrar fluxo de conteudo.

### 6.7 `POST /api/steps/:id/complete`

- Revalida fase desbloqueada.
- Exige todas as subetapas com conteudo.
- Marca etapa concluida.

### 6.8 `POST /api/tts/synthesize`

- Proxy para endpoint Kokoro (configuravel por env).
- Retorna audio binario (`Content-Type` do upstream).

### 6.9 Jobs de Geracao (`POST /api/generation-jobs` e `GET /api/generation-jobs/:id`)

- `POST` cria job assíncrono com metadados de estagio (`outline|substeps|lesson_content|tts|cover`), target e provider/model.
- `GET` consulta estado (`pending|running|succeeded|failed`), tentativas, erros e timestamps.
- Consumidos por `worker/generation-worker.ts` com lock `FOR UPDATE SKIP LOCKED`.

## 7. Frontend e Orquestracao de UX

Paginas server-side:

- `src/app/page.tsx`: lista cursos e progresso (SSR Prisma).
- `src/app/course/[id]/page.tsx`: curso, fases, desbloqueio e barra de progresso.
- `src/app/course/[id]/step/[stepId]/page.tsx`: etapa, subetapas, conteudo e ultimo asset.

Comportamento client importante:

- `NewCourseInput`: cria curso via API e redireciona.
- `useStepLearningFlow`:
  - gera subetapas automaticamente se etapa desbloqueada e vazia;
  - gera conteudo por subetapa;
  - dispara geracao de asset opcional;
  - conclui etapa quando elegivel.
- `StepViewer` integra leitura, foco e TTS (`useReadingModeTts`).

Decisao de UX atual:

- Falha de imagem e tratada como nao-bloqueante (`optional-image` no console), mantendo continuidade pedagogica.

## 8. Integracao com IA

Camada de abstracao:

- `AIProvider` define contratos para:
  - `generateCoursePlan`
  - `generateStepSubsteps`
  - `generateStructuredLesson`

Implementacoes:

- `OpenAIProvider`: `POST /v1/responses`
- `OllamaProvider`: `POST /api/generate`

Roteamento de modelos por escopo (`model-routing.ts`):

- Course plan:
  - `small|medium` -> `gpt-4.1-mini`
  - `large` -> `gpt-5`
- Substeps:
  - `small` -> `gpt-4.1-mini`
  - `medium|large` -> `gpt-5`
- Conteudo estruturado:
  - default resolvido por `resolveAISelection` (`gpt-4.1-mini`, salvo override).

Observabilidade:

- `AI_DEBUG_LOGS=1` ativa logs detalhados de prompt e resposta tratada.

## 9. Pipeline de Imagens de Aula

Decisoes ativas:

- provider unico de imagem: OpenAI (`gpt-image-1.5` por padrao);
- formato default `webp`, qualidade `low`;
- limite por subetapa: `1` imagem;
- limite por curso: env `LESSON_IMAGE_MAX_PER_COURSE` (default `120`);
- `photo` pode ser desabilitado por env (`LESSON_IMAGE_ALLOW_PHOTO`).

Persistencia/storage:

- provider `local` legado: arquivos em `public/generated-assets` com URL local (`/generated-assets/...`);
- provider S3-compatible ja suportado via `ASSET_STORAGE_PROVIDER=s3` e adapter dedicado;
- metadados centralizados em `asset` (incluindo `publicUrl`, `checksum`, `sizeBytes`, `storageProvider`, `createdByJobId`).

## 10. Regras de Dominio

Politicas centrais:

- `progress.policy`:
  - progresso percentual considera etapa concluida = 1.0;
  - etapa nao concluida conta fracao pelas subetapas com conteudo.
- `phase-unlock.policy`:
  - desbloqueio sequencial por ordem da fase;
  - fase atual so libera quando anterior esta 100% concluida.
- `image-generation.policy`:
  - decide se gera e normaliza kind permitido.

## 11. Erros, Contratos e Validacao

- erro de aplicacao: `AppError` (`code`, `statusCode`, `message`, `details`);
- mapper unificado HTTP: `mapErrorToHttpResponse`;
- validacao de ids de rota: `parseResourceId`;
- validacoes de DTOs em presentation (`parseCreateCourseInput`, `parseGenerateLessonContentInput`).

Codes de dominio relevantes:

- `COURSE_NOT_FOUND`
- `STEP_NOT_FOUND`
- `LESSON_NODE_NOT_FOUND`
- `PHASE_LOCKED`
- `SUBSTEPS_GENERATION_IN_PROGRESS`
- `CONTENT_GENERATION_IN_PROGRESS`
- `LESSON_ASSET_GENERATION_IN_PROGRESS`
- `STEP_CONTENT_INCOMPLETE`

## 12. Testes Existentes (estado real)

Suite atual cobre principalmente regras puras e use cases criticos:

- `progress.policy.test.ts`
- `image-generation.policy.test.ts`
- `complete-step.use-case.test.ts`
- `generate-lesson-assets.use-case.test.ts`
- `generate-lesson-content.input.test.ts`
- testes de mapeadores/hooks e renderizacao de conteudo (`rich-content`, `step-learning-flow.mapper`, `use-node-card-compaction`)
- `model-routing.test.ts`

## 13. Limites e Debitos Arquiteturais Atuais

1. `CreateCourseUseCase` ainda depende do pacote legado em `lib/course-generation`.
2. Fila/worker ja existe para geracao assincrona, mas o rollout ainda e por feature flag (`ASYNC_GENERATION_ENABLED`) e com cobertura parcial de testes de integracao end-to-end.
3. Leitura SSR usa Prisma direto fora da camada `modules/*`, coexistindo com arquitetura em camadas das APIs.
4. Observabilidade ainda baseada em logs; sem tracing/metrica estruturada.
5. Migracao de assets para S3-compatible esta em andamento; ainda existe compatibilidade com storage local legado.

## 14. Proximos Passos Arquiteturais Recomendados

1. Extrair `course-generation` para portas/use cases do modulo `courses` (eliminar zona legada).
2. Adicionar testes de contrato HTTP para rotas criticas (`generate-substeps`, `generate-content`, `generate-asset`).
3. Introduzir fila assíncrona opcional para assets de imagem e retry controlado.
4. Evoluir storage de assets para backend externo (S3-like) quando houver deploy multi-instancia.
5. Padronizar leituras SSR atraves de query services para diminuir acoplamento de pagina com Prisma.
