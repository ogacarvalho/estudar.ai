# Guia Simples do Sistema (Para Dev JR)

Este documento explica, em linguagem simples, como o sistema funciona hoje.

## 1) O que esse sistema faz

O sistema gera cursos com IA a partir de um texto livre do usuário.

Exemplo:
- "Quero aprender ingles"
- "Quero virar desenvolvedor senior"

Fluxo principal:
1. Usuario escreve o que quer aprender.
2. Sistema decide (automaticamente, ou por override) o tipo de curso:
- `foundational` (base solida)
- `market` (foco mercado)
3. Sistema estima o tamanho do curso (`small|medium|large`).
4. Sistema gera fases e etapas.
5. Usuario abre uma etapa.
6. Sistema gera a aula dessa etapa em JSON estruturado.
7. Usuario conclui a etapa e desbloqueia progresso.

## 2) Stack e arquitetura

- Monolito local (um projeto so)
- Next.js fullstack (frontend + backend)
- App Router
- API via Route Handlers (`src/app/api/...`)
- PostgreSQL + Prisma
- Adapter de IA (OpenAI/Ollama/Mock)

Sem microservicos, sem filas, sem workers.

## 3) Estrutura de pastas (o que importa)

### `src/app`
- Páginas da interface e rotas de API.

Arquivos importantes:
- `src/app/page.tsx`: tela inicial (novo curso + lista de cursos)
- `src/app/course/[id]/page.tsx`: tela de visualização do curso
- `src/app/course/[id]/step/[stepId]/page.tsx`: tela da etapa/aula

APIs:
- `src/app/api/courses/route.ts` -> cria curso
- `src/app/api/courses/[id]/route.ts` -> busca curso e também apaga curso
- `src/app/api/steps/[id]/generate-content/route.ts` -> gera aula estruturada da etapa
- `src/app/api/steps/[id]/complete/route.ts` -> conclui etapa

### `src/components`
- Componentes de UI.

Arquivos importantes:
- `new-course-input.tsx`: formulário para criar curso
- `course-library.tsx`: lista de cursos criados (abrir/apagar)
- `phase-list.tsx`: lista de fases e etapas no curso
- `step-viewer.tsx`: tela da etapa

Render da aula (blocos visuais):
- `components/lesson/lesson-renderer.tsx`
- `lesson-header.tsx`, `lesson-section.tsx`, `lesson-example.tsx`, `lesson-exercise.tsx`, `lesson-checklist.tsx`

### `src/lib`
- Regras de negócio e integração.

#### `lib/course-generation` (pipeline de criação do curso)
- `infer-intent.ts`: normaliza e interpreta o prompt
- `infer-ordering-mode.ts`: decide `foundational` ou `market`
- `estimate-scope.ts`: decide `small|medium|large`
- `build-course-plan.ts`: pede plano para IA
- `expand-phases.ts`: garante minimo de fases
- `expand-steps.ts`: garante minimo de etapas por fase
- `validate-course-plan.ts`: valida consistência
- `create-course.ts`: orquestra tudo e salva no banco

#### `lib/content-generation` (pipeline da aula)
- `load-step-context.ts`: carrega etapa + fase + curso
- `load-course-context.ts`: extrai contexto do curso
- `load-phase-context.ts`: extrai contexto da fase
- `decide-lesson-depth.ts`: decide profundidade da aula (`light|normal|deep`)
- `generate-structured-lesson.ts`: chama IA para gerar JSON da aula
- `validate-lesson.ts`: valida JSON da aula
- `generate-step-content.ts`: orquestra geração e persiste

#### `lib/ai` (adapter de IA)
- `provider.ts`: interface `AIProvider` e seleção de provider
- `openai.ts`: implementação OpenAI
- `ollama.ts`: implementação Ollama
- `config.ts`: default de provider/model

#### Outros
- `lib/db/prisma.ts`: instância do Prisma Client
- `lib/validation/course.ts`: valida payload de entrada
- `lib/progress.ts`: calcula progresso e desbloqueio
- `lib/course-access.ts`: regra de fase bloqueada/liberada
- `lib/types/course.ts` e `lib/types/lesson.ts`: tipos centrais

## 4) Como funciona a criação de curso (passo a passo)

Quando chama `POST /api/courses`:
1. API valida entrada (`parseGenerateCourseInput`).
2. `createCourse()` executa pipeline:
- infer intent
- infer mode (se não veio manual)
- estimate scope
- build plan via IA
- expandir fases/etapas
- validar plano
- salvar Course/Phase/Step no banco
3. API retorna o curso criado.

## 5) Como funciona a geração de aula da etapa

Quando chama `POST /api/steps/:id/generate-content`:
1. Carrega contexto completo da etapa.
2. Verifica se a fase está desbloqueada.
3. Se já existe `contentJson`, reutiliza.
4. Decide profundidade da aula.
5. Chama IA para gerar aula estruturada (JSON, não markdown cru).
6. Valida JSON da aula.
7. Salva em `StepContent.contentJson` (e `contentRaw` para rastreio).

## 6) Regras de desbloqueio

Regra simples:
- Fase 1 sempre liberada.
- Fase N só libera quando todas as etapas da fase N-1 estão concluídas.

Quem faz isso:
- `lib/progress.ts`
- `lib/course-access.ts`

## 7) Banco de dados (resumo)

Entidades principais:
- `Course`: curso (titulo, prompt, summary, orderingMode, scope)
- `Phase`: fases do curso
- `Step`: etapas da fase
- `StepContent`: conteúdo da aula da etapa (JSON)

Observação:
- O conteúdo agora é estruturado em `contentJson`.
- Isso permite renderizar uma UI melhor e não depender de markdown gigante.

## 8) Onde mexer para evoluir (atalho rápido)

Se quiser melhorar...
- Qualidade do roadmap: `lib/course-generation/*`
- Qualidade da aula: `lib/content-generation/*` + prompts em `lib/ai/openai.ts`/`ollama.ts`
- Aparência da leitura: `components/lesson/*`
- Regras de progresso: `lib/progress.ts`
- Contratos/tipos: `lib/types/*`

## 9) Como rodar localmente

Comando único:
```bash
make up
```

Isso sobe banco docker, roda migrate e inicia `next dev`.

## 10) Dicas de debug para Dev JR

1. Se a API falhar 400, veja mensagem retornada no JSON da rota.
2. Se tiver erro Prisma de campo inexistente, geralmente falta migration/client atualizado.
3. Se o build falhar por páginas com banco, confira `dynamic = "force-dynamic"` nas páginas server-side.
4. Se IA vier superficial, ajuste prompt em `openai.ts`/`ollama.ts` e validação em `validate-lesson.ts`.

---
Se quiser, no próximo passo eu crio também uma versao "mapa visual" (diagrama em texto) com o caminho exato de cada request de API.
