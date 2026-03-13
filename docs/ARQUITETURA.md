# Arquitetura Atual (MVP)

Documento de referência da arquitetura atual do repositório `ai-course-mvp`.
Escopo desta versão: estado observado em 13/03/2026.

## 1. Visão Geral

O projeto é um monólito web com:

- Frontend e backend no mesmo app Next.js (App Router).
- API interna via Route Handlers (`src/app/api/**`).
- Persistência relacional com Prisma + PostgreSQL.
- Geração de roadmap e conteúdo por IA com adaptador de provider (`openai`, `ollama`, `mock`).

Objetivo funcional: gerar cursos com fases/etapas/subetapas e liberar progresso de forma incremental, com geração de conteúdo sob demanda por subetapa.

## 2. Stack e Dependências

- Framework: Next.js 15 (`src/app`)
- Linguagem: TypeScript
- Banco: PostgreSQL + Prisma (`prisma/schema.prisma`)
- UI: React 19 + Tailwind CSS
- IA:
  - OpenAI Responses API (`src/lib/ai/openai.ts`)
  - Ollama local (`src/lib/ai/ollama.ts`)
  - Mock provider (`src/lib/ai/provider.ts`)
- TTS opcional (cliente): endpoint Kokoro (`src/lib/tts/kokoro-reader.ts`)

## 3. Estrutura de Pastas

```text
prisma/
  schema.prisma
  migrations/

src/
  app/
    page.tsx
    layout.tsx
    globals.css
    course/[id]/page.tsx
    course/[id]/step/[stepId]/page.tsx
    api/**/route.ts

  components/
    *.tsx
    lesson/*.tsx

  lib/
    ai/*.ts
    course-generation/*.ts
    content-generation/*.ts
    db/prisma.ts
    progress.ts
    course-access.ts
    validation/course.ts
    types/*.ts
    focus-mode.ts
    tts/kokoro-reader.ts
```

## 4. Modelo de Dados (Prisma)

Arquivo principal: `prisma/schema.prisma`

### 4.1 Entidades

- `Course`
  - metadados do curso (`title`, `summary`, `prompt`, `orderingMode`, `scope`, etc.)
  - relação 1:N com `Phase`
- `Phase`
  - bloco de progressão do curso (`order`, `objective`, `estimatedDepth`)
  - relação 1:N com `Step`
- `Step`
  - etapa executável com status de conclusão (`isCompleted`)
  - relação 1:N com `LessonNode`
- `LessonNode`
  - subetapa granular (objetivo, profundidade, conceitos esperados)
  - relação 1:1 opcional com `LessonContent`
- `LessonContent`
  - conteúdo gerado (JSON estruturado + raw do provider + versionamento)

### 4.2 Regras importantes no schema

- Ordem única por escopo:
  - `Phase`: `@@unique([courseId, order])`
  - `Step`: `@@unique([phaseId, order])`
  - `LessonNode`: `@@unique([stepId, order])`
- Cascata de remoção:
  - apagar curso remove fases, etapas, subetapas e conteúdo relacionado.

## 5. Camadas e Responsabilidades

### 5.1 Camada de apresentação (App Router + Components)

- Páginas server-rendered para busca inicial de dados:
  - `src/app/page.tsx` (home)
  - `src/app/course/[id]/page.tsx` (visão de curso)
  - `src/app/course/[id]/step/[stepId]/page.tsx` (visão de etapa)
- Componentes client para interações:
  - criação de curso, geração de conteúdo, conclusão de etapa, toggle de foco, etc.

### 5.2 Camada de API HTTP interna

Route handlers em `src/app/api/**` encapsulam:

- parsing/validação de payload
- chamada da lógica de domínio
- serialização de resposta e tratamento de erro

### 5.3 Camada de domínio (lib)

`src/lib/course-generation/*`
- inferência de intenção/modo, expansão de plano, validação e criação de curso.

`src/lib/content-generation/*`
- carregamento de contexto da subetapa, geração de aula estruturada, validação, persistência.

`src/lib/ai/*`
- contrato `AIProvider` e adapters concretos.

### 5.4 Camada de dados

- Cliente Prisma singleton: `src/lib/db/prisma.ts`
- Sem repositório separado; queries feitas diretamente nos serviços de domínio.

## 6. Fluxos Principais

### 6.1 Fluxo A: Criar Curso

Objetivo: transformar um prompt em curso persistido com fases e etapas.

1. UI envia `POST /api/courses`
   - Arquivo: `src/components/new-course-input.tsx`
2. API valida payload
   - Arquivo: `src/app/api/courses/route.ts`
   - Parser: `src/lib/validation/course.ts` (`parseGenerateCourseInput`)
3. Serviço de criação processa domínio
   - Arquivo: `src/lib/course-generation/create-course.ts`
   - passos internos:
     - `inferIntent`
     - `inferOrderingMode`
     - `buildCoursePlan` (chamada ao provider)
     - `expandPhases`
     - `expandSteps`
     - `validateCoursePlan`
4. Persistência em transação implícita do `prisma.course.create` com nested create.
5. API retorna curso criado; UI redireciona para `/course/:id`.

Observação: para criação de roadmap, o backend está forçando `openai + gpt-5` em `create-course.ts`.

### 6.2 Fluxo B: Carregar Home e Biblioteca de Cursos

Objetivo: listar cursos recentes com progresso agregado.

1. `src/app/page.tsx` faz `prisma.course.findMany`.
2. Calcula progresso via `calculateProgress` (`src/lib/progress.ts`).
3. Renderiza:
   - `CourseSidebar` (desktop)
   - `CourseLibrary` (mobile + sidebar)
   - `NewCourseInput`

No `CourseLibrary`, exclusão ocorre por `DELETE /api/courses/:id`.

### 6.3 Fluxo C: Visualizar Curso e Bloqueio por Fase

Objetivo: exibir fases/etapas e refletir o gating de progresso.

1. `src/app/course/[id]/page.tsx` carrega curso completo com fases/steps/nodes.
2. `getUnlockedPhaseOrder` define até qual fase está liberada.
3. `CoursePageShell` + `PhaseList` renderizam badge `Liberada/Bloqueada`.
4. Etapas bloqueadas não exibem link de abertura.

### 6.4 Fluxo D: Abrir Etapa e Gerar Subetapas

Objetivo: garantir que cada etapa tenha `LessonNode` antes da geração de conteúdo.

1. Página da etapa (`src/app/course/[id]/step/[stepId]/page.tsx`) carrega step.
2. `StepViewer` verifica:
   - se fase está desbloqueada
   - se já existem subetapas
3. Se não houver `lessonNodes`, chama `POST /api/steps/:id/generate-substeps`.
4. Handler delega para `generateStepSubsteps`.
5. Serviço:
   - valida desbloqueio (`isPhaseUnlocked`)
   - deduplica concorrência com `inFlightSubstepsGeneration`
   - chama provider IA para subetapas
   - normaliza quantidade/profundidade
   - persiste com `upsert` por `stepId + order`

### 6.5 Fluxo E: Gerar Conteúdo de Subetapa (on-demand)

Objetivo: gerar e armazenar `LessonContent` apenas quando necessário.

1. Usuário aciona geração em `StepViewer`.
2. UI chama `POST /api/lesson-nodes/:id/generate-content`.
3. Handler parseia `ai` opcional e chama `generateLessonNode`.
4. Serviço:
   - `loadLessonNodeContext` (carrega contexto completo)
   - valida desbloqueio da fase
   - short-circuit se conteúdo já existe
   - gera aula estruturada via `generateStructuredLesson`
   - valida blocos (`validateLesson`)
   - persiste via `lessonContent.upsert` incrementando `version`
   - deduplica concorrência com `inFlightLessonNodeGeneration`

### 6.6 Fluxo F: Concluir Etapa

Objetivo: marcar `Step` concluída e liberar fase seguinte quando aplicável.

1. `StepViewer` habilita botão de concluir apenas quando todas subetapas têm conteúdo.
2. UI chama `POST /api/steps/:id/complete`.
3. Handler:
   - busca etapa
   - valida desbloqueio da fase
   - atualiza `isCompleted = true`
4. Usuário retorna à tela do curso, onde o cálculo de desbloqueio é reavaliado.

### 6.7 Fluxo G: Excluir Curso

1. `CourseLibrary` confirma ação com `window.confirm`.
2. Chama `DELETE /api/courses/:id`.
3. Handler valida existência e remove o curso.
4. Cascata no banco remove entidades filhas.

## 7. Sistema de IA

### 7.1 Contrato único

`src/lib/ai/provider.ts` define interface `AIProvider` com três operações:

- `generateCoursePlan`
- `generateStepSubsteps`
- `generateStructuredLesson`

### 7.2 Seleção de provider/modelo

- `resolveAISelection` (`src/lib/ai/config.ts`) aplica defaults:
  - provider: `openai`
  - model: `gpt-4.1-mini`
- `getAIProvider` instancia adapter por chave `provider:model` com cache em memória.

### 7.3 Adapters

- `OpenAIProvider` (`src/lib/ai/openai.ts`)
  - usa `POST https://api.openai.com/v1/responses`
  - constrói prompts com formato JSON obrigatório
  - extrai texto e parseia JSON
- `OllamaProvider` (`src/lib/ai/ollama.ts`)
  - usa `POST {OLLAMA_BASE_URL}/api/generate`
  - parse de JSON equivalente
- `MockAIProvider` (`src/lib/ai/provider.ts`)
  - respostas deterministicamente locais para desenvolvimento.

## 8. Validações e Regras de Domínio

- Entrada de criação: `parseGenerateCourseInput`
  - prompt mínimo de 4 chars
  - scope obrigatório em `small|medium|large`
  - ordering mode opcional
- Plano: `validateCoursePlan`
  - mínimo de fases/etapas
  - deduplicação de títulos
  - normalização de ordem e strings
- Aula: `validateLesson`
  - limites de blocos, tipos válidos, conteúdo obrigatório por tipo
  - precisa de ao menos um bloco `text` e um bloco aplicável
- Acesso: `isPhaseUnlocked`
  - bloqueia geração/conclusão quando fase anterior não está completa.

## 9. UI: Organização e Componentes

### 9.1 Estrutura de páginas (`src/app`)

- `layout.tsx`
  - shell raiz com `<main>` e metadata.
- `globals.css`
  - tokens base (cores utilitárias), fonte, animações de entrada.
- `page.tsx`
  - composição da home.
- `course/[id]/page.tsx`
  - shell do curso com progresso e fases.
- `course/[id]/step/[stepId]/page.tsx`
  - viewer da etapa/subetapas.

### 9.2 Componentes de Home

- `NewCourseInput`
  - textarea + escopo + submit
  - chama API de criação
  - trata loading/erro/redirecionamento
- `ScopeSelector`
  - selector segmentado (`small|medium|large`)
- `CourseSidebar`
  - painel lateral desktop recolhível
- `CourseLibrary`
  - lista de cursos com expand/collapse, abrir/apagar e toggle de foco.

### 9.3 Componentes de Curso

- `CoursePageShell`
  - header do curso + barra de progresso + lista de fases
  - integra “modo foco”
- `ProgressBar`
  - status numérico + barra visual
- `PhaseList`
  - acordeão por fase
  - estado de bloqueio
  - CTA de abrir etapa quando liberada

### 9.4 Componentes de Etapa e Aula

- `StepViewer` (componente mais rico da UI)
  - controla geração de subetapas e conteúdo
  - valida pré-condições de conclusão
  - controla expansão de subetapas
  - integra leitura/TTS por subetapa
  - reage a focus mode (blur de elementos não ativos)
- `lesson/lesson-node-viewer.tsx`
  - renderizador de `LessonContent` por blocos
  - estilos específicos por tipo (`text`, `list`, `example`, `practice`, `tip`, `warning`)
  - parsing de blocos de código cercados por ``` no conteúdo
- `lesson/lesson-renderer.tsx`
  - wrapper simples para `LessonNodeViewer`
- `lesson/lesson-header.tsx`
  - header reutilizável de aula

## 10. Estado de UI e Interação

- Estado local via `useState` nos componentes client.
- Sem state manager global (Redux/Zustand/etc.).
- Sincronização pós-mutação via:
  - `router.refresh()` para revalidar árvores server.
  - `router.push()` para navegação após ações.

## 11. Modo Foco

- Persistência: `localStorage` key `focus_mode_enabled`.
- API utilitária: `src/lib/focus-mode.ts`.
- Comunicação intra-aba via evento customizado `focus-mode-change`.
- Componentes que reagem ao modo foco:
  - `CourseLibrary`
  - `CoursePageShell`
  - `StepViewer`
  - `PhaseList`

## 12. TTS (Leitura de Conteúdo)

- Implementação cliente em `src/lib/tts/kokoro-reader.ts`.
- Envia texto consolidado para endpoint HTTP de síntese.
- Retorna URL de blob para reprodução no navegador.
- `StepViewer` gerencia:
  - cache de áudio por subetapa
  - pause/resume/progresso
  - abort/cooldown e limpeza de URLs (`URL.revokeObjectURL`)

## 13. Observações de Arquitetura Atual

- Arquitetura é intencionalmente simples para MVP (sem filas/workers/event bus).
- Lógica crítica já está encapsulada em funções de domínio (`lib/**`), facilitando extração futura para serviços dedicados.
- Existem pontos de padronização documental a evoluir (ex.: README com endpoint legado).

## 14. Índice de Arquivos Principais

- Dados
  - `prisma/schema.prisma`
  - `src/lib/db/prisma.ts`
- API
  - `src/app/api/courses/route.ts`
  - `src/app/api/courses/[id]/route.ts`
  - `src/app/api/steps/[id]/generate-substeps/route.ts`
  - `src/app/api/lesson-nodes/[id]/generate-content/route.ts`
  - `src/app/api/steps/[id]/complete/route.ts`
- Domínio
  - `src/lib/course-generation/create-course.ts`
  - `src/lib/course-generation/build-course-plan.ts`
  - `src/lib/course-generation/generate-step-substeps.ts`
  - `src/lib/content-generation/generate-lesson-node.ts`
  - `src/lib/content-generation/generate-structured-lesson.ts`
  - `src/lib/validation/course.ts`
  - `src/lib/progress.ts`
  - `src/lib/course-access.ts`
- IA
  - `src/lib/ai/provider.ts`
  - `src/lib/ai/openai.ts`
  - `src/lib/ai/ollama.ts`
  - `src/lib/ai/config.ts`
- UI
  - `src/app/page.tsx`
  - `src/app/course/[id]/page.tsx`
  - `src/app/course/[id]/step/[stepId]/page.tsx`
  - `src/components/new-course-input.tsx`
  - `src/components/course-library.tsx`
  - `src/components/course-page-shell.tsx`
  - `src/components/phase-list.tsx`
  - `src/components/step-viewer.tsx`
  - `src/components/lesson/lesson-node-viewer.tsx`
