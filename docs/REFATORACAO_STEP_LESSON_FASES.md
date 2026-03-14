# Refatoracao em Fases: StepViewer e LessonNodeViewer

## Objetivo
Refatorar `StepViewer` e `LessonNodeViewer` sem alterar o comportamento atual, com foco em:
- dividir responsabilidades,
- simplificar o que for possivel sem overengineering,
- desacoplar ao maximo,
- padronizar comportamentos comuns,
- reduzir acoplamento entre logica de estado e renderizacao.

## Principios e restricoes
- Sem mudanca funcional perceptivel para usuario.
- Sem mudanca de contrato externo das props dos componentes principais.
- Mudancas pequenas, incrementais e verificaveis.
- Priorizar componentes puros e hooks pequenos com responsabilidade unica.
- Evitar criar abstrações genericas antes de necessidade real.

## Estado atual (resumo)
- `src/components/step-viewer.tsx` concentra:
  - orquestracao de fluxo de aprendizado,
  - logica de animacao/compactacao,
  - render de lista de cards,
  - modal de leitura.
- `src/components/lesson/lesson-node-viewer.tsx` concentra:
  - parsing de conteudo rico,
  - render de multiplos tipos de bloco,
  - comportamento de imagem (expandir/recolher),
  - layout de cabecalho e corpo.

## Meta de arquitetura (target)
- `StepViewer` como orquestrador.
- Subcomponentes de apresentacao para cada parte visual relevante.
- Hooks dedicados para estado/transicao nao trivial.
- Renderizacao de blocos de aula separada por tipo.

---

## Fase 1 - Extracao segura de UI (baixo risco)
### Escopo
- Extrair estruturas visuais sem regra:
  - `StepHeader` (cabecalho da etapa),
  - `StepCompletionAction` (botao de concluir),
  - `NodeCardHeader` (titulo + controles do card).
- Manter toda logica no `StepViewer` e apenas passar props.

### Arquivos alvo
- `src/components/step-viewer.tsx`
- novos em `src/components/step/`:
  - `step-header.tsx`
  - `step-completion-action.tsx`
  - `node-card-header.tsx`

### Criterios de aceite
- Sem alteracao visual/funcional.
- `StepViewer` menor e com menos JSX inline.
- Testes existentes passando (`npm test`).

---

## Fase 2 - Isolar estados de animacao/compactacao (medio risco)
### Escopo
- Extrair logica de compactacao do card ativo para hook dedicado:
  - `use-node-card-compaction`.
- Centralizar constantes de timing em um unico modulo.
- Padronizar eventos de transicao (`onTransitionEnd`) e cleanup de timeout.

### Arquivos alvo
- `src/components/step-viewer.tsx`
- novo:
  - `src/components/step/hooks/use-node-card-compaction.ts`
  - `src/components/step/animation.constants.ts`

### Criterios de aceite
- Fluxo atual preservado:
  - abre suave em 1s,
  - compacta apos termino da abertura,
  - fechamento sem corte visual.
- Sem regressao em casos: abrir, fechar, trocar card rapidamente.

---

## Fase 3 - Quebrar LessonNodeViewer por tipo de bloco (medio risco)
### Escopo
- Extrair parser/render de rich content para utilitario dedicado.
- Extrair componentes por bloco:
  - `LessonTextBlock`, `LessonListBlock`, `LessonExampleBlock`,
  - `LessonPracticeBlock`, `LessonTipBlock`, `LessonWarningBlock`.
- Extrair `LessonImageCard` (imagem com toggle expandir/recolher).

### Arquivos alvo
- `src/components/lesson/lesson-node-viewer.tsx`
- novos em `src/components/lesson/blocks/`:
  - `lesson-text-block.tsx`
  - `lesson-list-block.tsx`
  - `lesson-example-block.tsx`
  - `lesson-practice-block.tsx`
  - `lesson-tip-block.tsx`
  - `lesson-warning-block.tsx`
- novos:
  - `src/components/lesson/lesson-image-card.tsx`
  - `src/components/lesson/rich-content.tsx`

### Criterios de aceite
- Mesma renderizacao final e mesma interacao de imagem.
- `LessonNodeViewer` vira componente de composicao.
- Menos condicionais grandes em um unico arquivo.

---

## Fase 4 - Padronizacao de contratos internos (baixo/medio risco)
### Escopo
- Revisar nomes e shapes de props internas para consistencia.
- Remover duplicacao de classes utilitarias recorrentes.
- Consolidar tipos de UI em modulo unico do dominio de step/lesson.

### Arquivos alvo
- componentes de `src/components/step/**`
- componentes de `src/components/lesson/**`
- `src/components/step/types.ts` (ou modulo equivalente consolidado)

### Criterios de aceite
- Props internas previsiveis e consistentes.
- Menos duplicacao de estilos e handlers.
- Nenhum impacto em API externa dos componentes raiz.

---

## Fase 5 - Harden e testes de regressao (baixo risco, obrigatoria)
### Escopo
- Cobrir comportamento critico com testes/component smoke:
  - abrir/fechar card,
  - transicao e compactacao,
  - render de blocos por tipo,
  - toggle de imagem por click.
- Revisao de acessibilidade minima (aria-labels, foco em botoes).

### Criterios de aceite
- Testes automatizados cobrindo os fluxos sensiveis.
- `npm test` verde.
- Sem alteracoes funcionais percebidas no fluxo manual.

---

## Ordem recomendada
1. Fase 1
2. Fase 2
3. Fase 3
4. Fase 4
5. Fase 5

## Checklist de validacao por fase
- Rodar `npm test`.
- Validar manualmente:
  - abrir subetapa com conteudo,
  - fechar e reabrir rapidamente,
  - abrir outra subetapa em seguida,
  - expandir/recolher imagem por click.
- Se houver regressao visual, rollback da fase atual sem afetar fases concluidas.

## Resultado esperado
Ao final, teremos componentes menores, responsabilidades claras e fluxo atual preservado, com base mais segura para evoluir UX sem reintroduzir conflitos de animacao.
