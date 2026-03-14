# Refatoracao em Fases

## Objetivo
Evoluir a base atual para uma implementacao mais limpa e desacoplada, removendo pontos legados e duplicacoes sem overengineering.

## Principios
- Uma regra em um lugar: evitar funcoes de normalizacao duplicadas.
- Contratos consistentes: eliminar adaptacoes de legado no caminho quente.
- Mudancas pequenas e verificaveis: fases curtas com criterio de aceite.

## Fase 1 - Limpeza segura (baixo risco)
### Escopo
- Centralizar normalizacao de `LessonImagePlan`.
- Remover componente sem uso.
- Reduzir repeticao no hook de geracao de asset.
- Ajustar documentacao inconsistente.
- Evitar versionar arquivos gerados de runtime.

### Arquivos-alvo
- `src/modules/learning/domain/services/lesson-image-plan.ts` (novo)
- `src/lib/ai/openai.ts`
- `src/lib/ai/ollama.ts`
- `src/modules/learning/application/use-cases/generate-lesson-content.use-case.ts`
- `src/components/step/hooks/use-step-learning-flow.ts`
- `src/components/lesson/lesson-renderer.tsx` (remocao)
- `.gitignore`
- `README.md`

### Criterios de aceite
- Nao existe mais duplicacao de `normalizeImagePlan`.
- `lesson-renderer.tsx` removido sem quebrar build.
- Hook usa funcao unica para chamada de `generate-asset`.
- README cita `LessonContent.contentJson`.
- `public/generated-assets/` ignorado no git.

## Fase 2 - Remocao de legado estrutural (medio risco)
### Escopo
- Remover `diagram` do enum de imagem no schema atual.
- Criar migracao para converter dados legados (`diagram -> illustration`).
- Remover mapeamentos temporarios de compatibilidade no backend/frontend.

### Arquivos-alvo
- `prisma/schema.prisma`
- `prisma/migrations/*` (nova migracao de normalizacao)
- `src/modules/learning/infrastructure/persistence/prisma-lesson-asset.repository.ts`
- `src/app/course/[id]/step/[stepId]/page.tsx`

### Criterios de aceite
- Dominio e banco alinhados em `photo|illustration`.
- Sem `if kind === "diagram"` no codigo de runtime.
- Testes e migracao executam em ambiente limpo.

## Fase 3 - Simplificacao de regras e infraestrutura (medio risco)
### Escopo
- Simplificar assinatura da policy de geracao de imagem para apenas entradas usadas.
- Revisar migrations recentes com ruido de rename de indice.
- Consolidar logging tecnico para providers de IA com formato unico.

### Criterios de aceite
- Policy sem parametros mortos.
- Historico de migrations sem drift desnecessario.
- Logs de IA padronizados e com nivel configuravel.

## Ordem recomendada de execucao
1. Fase 1
2. Fase 2
3. Fase 3
