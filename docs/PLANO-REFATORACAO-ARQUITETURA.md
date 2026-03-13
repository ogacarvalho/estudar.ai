# Plano de Refatoração Arquitetural

Este documento define a execução incremental da refatoração arquitetural do monólito, mantendo entrega contínua e baixo risco.

## Objetivos

- Separar responsabilidades por camada: `presentation`, `application`, `domain`, `infrastructure`.
- Reduzir acoplamento entre Next.js, Prisma e regras de negócio.
- Aumentar testabilidade e previsibilidade.
- Melhorar manutenção sem reescrever o sistema.

## Princípios de execução

- Sem big-bang rewrite.
- Cada fase deve ser mergeável e funcional por si só.
- Compatibilidade de API e comportamento preservada sempre que possível.
- Primeiro mover estrutura, depois consolidar regras.

## Fase 1: Fundação de arquitetura

### Escopo

- Criar núcleo compartilhado para erros e resultado de casos de uso.
- Introduzir pastas modulares iniciais (`modules/*`) e contratos básicos.
- Migrar primeiro endpoint para padrão novo sem alterar regra existente.

### Entregáveis

- `src/shared/kernel/app-error.ts`
- `src/shared/kernel/result.ts`
- `src/shared/kernel/http-error-mapper.ts`
- Estrutura inicial em `src/modules/courses/**`
- `POST /api/courses` passando por `controller -> use case`

### Critério de saída

- Endpoint `/api/courses` funciona igual ao atual.
- Route handler sem lógica de negócio.
- Erros HTTP usando mapper padrão.

## Fase 2: Módulo Courses completo

### Escopo

- Extrair criação, leitura e exclusão de curso para `modules/courses`.
- Introduzir porta/repositório de curso e adapter Prisma.
- Mover validações de entrada/saída para DTO/schema de apresentação.

### Entregáveis

- Use cases: `create`, `get`, `delete`.
- `CourseRepositoryPort` + `PrismaCourseRepository`.
- Controllers e DTOs do módulo.

### Critério de saída

- Rotas `/api/courses` e `/api/courses/:id` dependem só de controllers do módulo.
- Nenhum `prisma.*` dentro de `presentation`/`application`.

## Fase 3: Módulo Learning (substeps + conteúdo)

### Escopo

- Extrair geração de substeps e conteúdo para `modules/learning`.
- Separar portas de IA por operação (`planner`, `substeps`, `lesson`).
- Centralizar validações de aula e regras de desbloqueio/progresso em `domain`.

### Entregáveis

- Use cases: `generate-substeps`, `generate-lesson-content`.
- `LearningRepositoryPort` + adapter Prisma.
- `ProgressPolicy` e `PhaseUnlockPolicy` unificadas.

### Critério de saída

- Fluxos de geração não chamam Prisma diretamente fora de repository.
- Regras de desbloqueio/progresso usadas por todos os fluxos críticos.

## Fase 4: Idempotência e concorrência estável

### Escopo

- Substituir deduplicação apenas em memória por deduplicação persistida.
- Introduzir status de geração em banco para substeps e conteúdo.

### Entregáveis

- Campos de status de geração (migration Prisma).
- Operações `tryStart/markDone/markFailed`.
- Timeout/recuperação de geração travada.

### Critério de saída

- Operações de geração são idempotentes entre múltiplas instâncias/processos.
- Ausência de dependência crítica de `Map` in-memory para consistência.

## Fase 5: Refatoração de UI (StepViewer)

### Escopo

- Dividir `StepViewer` em componentes e hooks menores.
- Isolar integração TTS em hook/adapter.

### Entregáveis

- `components/step/*` com composição clara.
- Hooks: geração de substeps, geração de conteúdo, conclusão de etapa, TTS e foco.

### Critério de saída

- `StepViewer` (ou container equivalente) com responsabilidades reduzidas.
- Melhor cobertura de testes em hooks de fluxo.

## Fase 6: Padronização final e hardening

### Escopo

- Padronizar DTOs, contratos, naming e tratamento de erros em todas rotas críticas.
- Consolidar documentação e estratégia de testes.

### Entregáveis

- Convenções finais em documentação.
- Testes mínimos por camada.
- Remoção de código legado substituído.

### Critério de saída

- Arquitetura consistente por módulo/camada.
- Fluxos críticos cobertos por testes de aplicação e integração.

## Backlog técnico recomendado por prioridade

1. `POST /api/courses`: controller/use case/repository.
2. `POST /api/steps/:id/generate-substeps`: extração para módulo learning.
3. `POST /api/lesson-nodes/:id/generate-content`: extração + validação centralizada.
4. `POST /api/steps/:id/complete`: use case com regras de domínio.
5. `GET /api/courses/:id`: view model a partir de use case.

## Riscos e mitigação

- Risco: regressão funcional durante extração.
  - Mitigação: manter assinatura de API; usar testes de contrato HTTP.
- Risco: duplicação temporária de código.
  - Mitigação: remover legado por fase, nunca no mesmo PR da criação da fundação.
- Risco: refatoração ficar longa e sem fechamento.
  - Mitigação: cada fase com critério de saída objetivo e deployável.

