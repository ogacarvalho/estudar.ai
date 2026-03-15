# Plano de População de Catálogo (Faseado)

## Objetivo
Popular o catálogo com cursos gerados por IA, priorizando volume de cursos `basic/small`, mantendo arquitetura simples (monólito + PostgreSQL + jobs) e preparando evolução para níveis `medium`/`advanced`, exports e creator plan.

## Princípios
- Primeiro volume e consistência: `basic/small` + `outline` apenas.
- Conteúdo completo é gerado sob demanda pelo usuário.
- Sem microserviços.
- Baixo custo operacional e alta rastreabilidade.
- Deduplicação e governança desde o início.

---

## Fase 0 - Baseline e Segurança Operacional
**Objetivo:** garantir estabilidade para iniciar carga de dados.

**Entregas**
- Banco com volume persistente (Docker volume).
- Backup operacional (`make backup`) e restore testado.
- Auditoria de chamadas de modelo ativa (sem salvar base64).

**Critério de saída**
- Backup/restore executados com sucesso.
- Logs e auditoria funcionando em dev.

---

## Fase 1 - Taxonomia de Categorias (2-3 camadas)
**Objetivo:** criar base semântica para organizar catálogo e guiar prompts.

**Entregas**
- Definição da árvore de categorias:
  - nível 1: domínio
  - nível 2: subdomínio
  - nível 3: tópico (quando necessário)
- Script `seed-categories` idempotente.
- Regras de validação:
  - `slug` único
  - `path` único
  - `depth` coerente

**Critério de saída**
- Árvore completa carregada no banco.
- Navegação por categoria consistente.

---

## Fase 2 - Camada de Planejamento do Catálogo
**Objetivo:** separar planejamento comercial da execução de geração.

**Entregas**
- Nova tabela de planejamento (exemplo: `catalog_seed_item`):
  - `categoryId`
  - `titleBase`
  - `language`
  - `targetLevel` (inicialmente `basic`)
  - `priority`
  - `status` (`pending`, `queued`, `generated`, `failed`)
  - `promptBase`/`promptRendered`
- Regras de idempotência por combinação:
  - categoria + título normalizado + idioma + nível

**Critério de saída**
- Backlog de cursos planejados e consultáveis por status.

---

## Fase 3 - Geração em Lote (Small/Basic, Outline Only)
**Objetivo:** gerar catálogo inicial grande sem custo de conteúdo completo.

**Entregas**
- Script de lote (ex.: `seed:catalog:basic-outline`) que:
  - lê itens `pending`
  - cria/atualiza `course_family`, `course_variant`, `course_version`
  - enfileira job `outline`
  - marca status de execução por item
- Controle de throughput por lote (ex.: limite por rodada).
- Publicação em estado `partial`.

**Critério de saída**
- Catálogo inicial de cursos básicos com trilha pronta (`partial`).

---

## Fase 4 - Sugestão de Capa (Sem Gerar Imagem Ainda)
**Objetivo:** preparar geração de capa posterior, sem bloquear escala inicial.

**Entregas**
- Novo atributo em versão do curso (recomendado):
  - `course_version.coverPromptSuggestion`
- Preenchimento da sugestão no estágio de outline.
- Job de capa permanece opcional/posterior.

**Critério de saída**
- Cada versão gerada possui sugestão de capa disponível.

---

## Fase 5 - Evolução por Níveis (Basic -> Medium -> Advanced)
**Objetivo:** expandir o mesmo título para múltiplos níveis com controle comercial.

**Entregas**
- Estratégia de expansão por família:
  - primeiro `basic`
  - depois `medium`
  - depois `advanced`
- Reuso de `course_family` para manter vínculo de tema.
- Política de assinatura por nível.

**Critério de saída**
- Famílias com variantes por nível e regra de acesso definida.

---

## Fase 6 - Governança Comercial de Acesso
**Objetivo:** preparar base para assinaturas e segmentação futura.

**Entregas**
- Mapeamento de plano -> níveis permitidos.
- Validação de acesso em endpoints de catálogo.
- Métricas por nível (consumo, conclusão, engajamento).

**Critério de saída**
- Controle de acesso por nível ativo e auditável.

---

## Fase 7 - Exports e Certificação (Produto Evolutivo)
**Objetivo:** habilitar ativos de valor para cursos completos.

**Entregas**
- Pipeline para `pdf`, `epub`, `audiobook` com storage unificado.
- Certificado de conclusão (futuro próximo):
  - geração após critérios de conclusão.
- Versionamento de assets por curso/versão.

**Critério de saída**
- Download de exports disponível para cursos elegíveis.

---

## Fase 8 - Creator Plan (Futuro)
**Objetivo:** permitir criação de cursos por usuários creators sem quebrar base atual.

**Entregas**
- Reuso da mesma engine (jobs, prompts, versionamento).
- Fluxo de criação creator separado do seed interno.
- Regras de moderação/publicação por creator.

**Critério de saída**
- Creator consegue criar curso mantendo governança e qualidade.

---

## Métricas de acompanhamento (todas as fases)
- Quantidade de cursos `basic` ativos.
- Tempo médio de geração de outline.
- Taxa de falha por stage/job.
- Duplicidade detectada por hash (prompt/outline).
- Cobertura de categorias (% com pelo menos N cursos).
- Engajamento inicial (início de curso, avanço, conclusão).

---

## Próxima discussão recomendada
1. Confirmar estrutura exata da árvore de categorias (domínio/subdomínio/tópico).
2. Confirmar esquema da tabela de planejamento (`catalog_seed_item`).
3. Definir tamanho do primeiro lote (ex.: 200, 500, 1000).
4. Definir prioridade de idiomas na primeira onda (`pt` primeiro ou `pt+en`).

---

## Rodada Piloto Definida (2026-03-15)

Shape aprovado:
- 10 categorias principais
- 3 subcategorias por categoria
- 3 cursos por subcategoria
- idioma `pt`
- nivel `basic`

Scripts operacionais:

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

```bash
npm run catalog:round:enqueue -- \
  --round-key=2026-03-wave-01 \
  --limit=5000 \
  --enqueue-outline=1
```

```bash
npm run catalog:round:report -- --round-key=2026-03-wave-01
```
