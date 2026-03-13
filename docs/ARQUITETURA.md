# Arquitetura Atual (Monólito Modular)

Documento atualizado para o estado atual do repositório.

## 1. Visão geral

O sistema continua monolítico em Next.js (App Router), mas foi refatorado para um estilo **modular monolith pragmático**.

Objetivo da organização:
- separar responsabilidades por camada,
- reduzir acoplamento entre UI/HTTP e regra de negócio,
- isolar infraestrutura (Prisma e integrações externas),
- facilitar testes e evolução incremental.

## 2. Fluxo base (request-first)

Todo fluxo de API segue este caminho:

1. `Request` entra em `src/app/api/**/route.ts`.
2. Route handler valida parâmetros básicos (ex.: id) e delega.
3. Controller em `modules/*/presentation/http/controllers`:
   - parseia DTO de entrada,
   - chama use case,
   - mapeia sucesso/erro para HTTP.
4. Use case em `modules/*/application/use-cases`:
   - orquestra regra,
   - consulta portas de infraestrutura (repository/adapters),
   - aplica policies de domínio.
5. Repository/adapters em `modules/*/infrastructure` executam detalhes técnicos (Prisma, IA, etc.).
6. Resposta volta padronizada (`NextResponse.json`) e erros passam por `mapErrorToHttpResponse`.

## 3. Árvore de diretórios (com descrição)

```text
src/
  app/
    api/
      courses/
        route.ts
          POST /api/courses (criação de curso)
      courses/[id]/
        route.ts
          GET/DELETE /api/courses/:id
      steps/[id]/generate-substeps/
        route.ts
          POST geração de subetapas
      steps/[id]/complete/
        route.ts
          POST conclusão de etapa
      lesson-nodes/[id]/generate-content/
        route.ts
          POST geração de conteúdo da subetapa

    page.tsx
      Home (lista cursos + entrada de novo curso)
    course/[id]/page.tsx
      Página do curso (fases, progresso, desbloqueio)
    course/[id]/step/[stepId]/page.tsx
      Página da etapa (subetapas e conteúdo)

  modules/
    courses/
      application/
        ports/
          course-repository.port.ts
            Contrato de persistência para cursos
        use-cases/
          create-course.use-case.ts
            Caso de uso de criação
          get-course.use-case.ts
            Caso de uso de leitura detalhada
          delete-course.use-case.ts
            Caso de uso de remoção

      domain/
        errors/
          course-error-codes.ts
            Códigos de erro do domínio courses

      infrastructure/
        persistence/
          prisma-course.repository.ts
            Implementação Prisma do repositório de courses

      presentation/
        http/
          controllers/
            create-course.controller.ts
            get-course.controller.ts
            delete-course.controller.ts
          dto/
            create-course.input.ts
              Parser/validação de payload de criação
            course-id.input.ts
              Parser de courseId de rota
            course.output.ts
              Mapeadores de saída HTTP

    learning/
      application/
        ports/
          learning-repository.port.ts
            Contrato de persistência e controle de geração
        use-cases/
          generate-substeps.use-case.ts
            Gera subetapas com idempotência persistida
          generate-lesson-content.use-case.ts
            Gera conteúdo de subetapa com idempotência persistida
          complete-step.use-case.ts
            Conclui etapa com validações de negócio

      domain/
        errors/
          learning-error-codes.ts
            Códigos de erro do domínio learning
        policies/
          progress.policy.ts
            Cálculo de progresso e ordem desbloqueada
          phase-unlock.policy.ts
            Regra de desbloqueio por fase

      infrastructure/
        persistence/
          prisma-learning.repository.ts
            Implementação Prisma para fluxos learning

      presentation/
        http/
          controllers/
            generate-substeps.controller.ts
            generate-lesson-content.controller.ts
            complete-step.controller.ts
          dto/
            generate-lesson-content.input.ts
              Parser/validação de payload de geração

  shared/
    infra/
      prisma/
        client.ts
          Export único do client Prisma
    kernel/
      app-error.ts
        Tipo de erro de aplicação e códigos
      http-error-mapper.ts
        Mapeamento de erro para resposta HTTP
      result.ts
        Tipo utilitário Result (ok/error)
    validation/
      parse-id.ts
        Validação simples de ids de rota

  components/
    step-viewer.tsx
      Container visual da etapa (com hooks de fluxo)
    step/
      types.ts
        Tipos de UI da etapa
      reading-utils.ts
        Utilitários de leitura
      hooks/
        use-step-learning-flow.ts
          Hook de geração/conclusão da etapa
        use-reading-mode-tts.ts
          Hook de modo leitura + TTS
        use-focus-mode.ts
          Hook de modo foco
```

## 4. Camadas e responsabilidades

### Presentation (`app/api` + `modules/*/presentation`)
Entra:
- HTTP, parsing de request, DTO de entrada/saída, mapeamento de erro.

Não entra:
- query Prisma, regra de negócio complexa, decisão de domínio.

### Application (`modules/*/application`)
Entra:
- orquestração do caso de uso,
- chamadas de repositório/adapters,
- coordenação de policies de domínio,
- controle de idempotência por status persistido.

Não entra:
- código de framework de UI, JSX, detalhes de transporte HTTP.

### Domain (`modules/*/domain`)
Entra:
- regras puras (progresso/desbloqueio),
- catálogo de erros sem dependência de framework.

Não entra:
- Prisma, Next.js, fetch externo.

### Infrastructure (`modules/*/infrastructure`)
Entra:
- implementação de persistência (Prisma),
- detalhes de banco e atualização de status.

Não entra:
- regra de negócio de alto nível.

## 5. Fluxos principais (começando pela requisição)

### 5.0 Roteamento de modelo por scope

- `small`:
  - criacao de curso/trilha: `gpt-4.1-mini`
  - geracao de subetapas: `gpt-4.1-mini`
- `medium`:
  - criacao de curso/trilha: `gpt-4.1-mini`
  - geracao de subetapas: `gpt-5`
- `large`:
  - criacao de curso/trilha: `gpt-5`
  - geracao de subetapas: `gpt-5`
- Geracao de conteudo da subetapa permanece em `gpt-4.1-mini`.

### 5.1 Criar curso

1. `POST /api/courses` (`src/app/api/courses/route.ts`)
2. `createCourseController`
3. `parseCreateCourseInput` (DTO)
4. `CreateCourseUseCase.execute`
5. (legado ainda encapsulado) geração de plano e persistência
6. `course.output` + `NextResponse` (201)

### 5.2 Obter curso por id

1. `GET /api/courses/:id`
2. parse de id (`parseCourseIdInput`)
3. `getCourseController`
4. `GetCourseUseCase.execute`
5. `PrismaCourseRepository.findById`
6. policies de progresso/desbloqueio
7. retorno do curso enriquecido

### 5.3 Remover curso

1. `DELETE /api/courses/:id`
2. parse de id
3. `deleteCourseController`
4. `DeleteCourseUseCase.execute`
5. `PrismaCourseRepository.existsById` + `deleteById`
6. retorno `{ ok: true }`

### 5.4 Gerar subetapas

1. `POST /api/steps/:id/generate-substeps`
2. parse de id (`stepId`)
3. `generateSubstepsController`
4. `GenerateSubstepsUseCase.execute`
5. `PrismaLearningRepository.findStepForSubsteps`
6. policy `isPhaseUnlockedById`
7. idempotência persistida:
   - verifica status,
   - `tryStartSubstepsGeneration`,
   - gera com provider IA,
   - persiste subetapas,
   - marca `succeeded`/`failed`
8. retorna `lessonNodes`

### 5.5 Gerar conteúdo da subetapa

1. `POST /api/lesson-nodes/:id/generate-content`
2. parse de id (`lessonNodeId`) e payload (`parseGenerateLessonContentInput`)
3. `generateLessonContentController`
4. `GenerateLessonContentUseCase.execute`
5. `PrismaLearningRepository.findLessonNodeForContent`
6. policy `isPhaseUnlockedById`
7. idempotência persistida:
   - verifica status,
   - `tryStartLessonContentGeneration`,
   - gera conteúdo,
   - valida lesson,
   - upsert conteúdo,
   - marca `succeeded`/`failed`
8. retorna `content`

### 5.6 Concluir etapa

1. `POST /api/steps/:id/complete`
2. parse de id
3. `completeStepController`
4. `CompleteStepUseCase.execute`
5. `findStepForCompletion`
6. valida desbloqueio de fase
7. valida conteúdo completo das subetapas
8. `markStepCompleted`
9. retorna `step` atualizado

## 6. Erros e contratos

- Erro base: `AppError` (`code`, `statusCode`, `message`, `details`)
- Mapper HTTP central: `mapErrorToHttpResponse`
- Códigos de domínio explícitos:
  - courses: `COURSE_NOT_FOUND`
  - learning: `STEP_NOT_FOUND`, `LESSON_NODE_NOT_FOUND`, `PHASE_LOCKED`, `SUBSTEPS_GENERATION_IN_PROGRESS`, `CONTENT_GENERATION_IN_PROGRESS`, `STEP_CONTENT_INCOMPLETE`

## 7. Testes atuais

Runner:
- `vitest` (`npm test`)

Cobertura atual:
- domínio: `progress.policy.test.ts`
- aplicação: `complete-step.use-case.test.ts`
- apresentação/DTO: `generate-lesson-content.input.test.ts`

## 8. Banco e idempotência de geração

No schema Prisma:
- `Step.substepsGenerationStatus|Error|At`
- `LessonNode.contentGenerationStatus|Error|At`

Finalidade:
- evitar dupla geração concorrente por recurso,
- manter estado auditável da geração,
- reduzir dependência de deduplicação somente em memória.

## 9. Estado atual e próximos passos naturais

Estado atual:
- fluxo crítico de API já está modularizado,
- regras centrais de progresso/desbloqueio concentradas em policies,
- controllers e DTOs principais já padronizados.

Próximos passos naturais:
1. aumentar cobertura de testes para `generate-substeps` e `generate-lesson-content` (use case + repository fake),
2. adicionar testes de contrato HTTP para rotas críticas,
3. evoluir `create-course` para remover o restante de dependência de lógica legada interna.
