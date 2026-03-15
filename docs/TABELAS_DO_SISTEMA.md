# Tabelas do Sistema (Guia Simples)

Este documento explica, em linguagem simples, as tabelas atuais do banco e para que cada coluna serve.

Observacao:
- Os nomes abaixo seguem o nome real da tabela no PostgreSQL (`@@map` do Prisma).
- O sistema hoje esta organizado em 4 blocos: catalogo, geracao IA, assets e progresso do usuario.

## 1) Catalogo de cursos

### `category`
O que e:
- Armazena categorias hierarquicas (ex: Tecnologia > Linguagens > .NET).

Colunas:
- `id`: identificador unico da categoria.
- `parent_id` (`parentId`): categoria pai (quando existe).
- `name`: nome exibido.
- `slug`: identificador textual unico.
- `depth`: nivel da arvore (1, 2, 3...).
- `path`: caminho completo da hierarquia (unico).
- `created_at` (`createdAt`): data de criacao.
- `updated_at` (`updatedAt`): data da ultima atualizacao.

### `course_family`
O que e:
- Representa o curso conceitual (ex: "Curso de Veleiros"), independente de idioma/nivel.

Colunas:
- `id`: identificador unico da familia.
- `slug`: slug unico da familia.
- `primary_category_id` (`primaryCategoryId`): categoria principal.
- `status`: estado da familia (`draft`, `active`, `archived`).
- `created_at` (`createdAt`): data de criacao.
- `updated_at` (`updatedAt`): data de atualizacao.

### `course_variant`
O que e:
- Representa uma variacao da familia por idioma e nivel.
- Exemplo: Veleiros (PT, basic) e Veleiros (EN, medium).

Colunas:
- `id`: identificador unico da variante.
- `family_id` (`familyId`): referencia para `course_family`.
- `language`: idioma (`pt`, `en`, `es`).
- `level`: nivel (`basic`, `medium`, `advanced`).
- `title`: titulo exibido.
- `description`: subtitulo/resumo exibido.
- `status`: estado da variante (`draft`, `active`, `archived`).
- `current_version_id` (`currentVersionId`): versao atual publicada/parcial.
- `created_at` (`createdAt`): data de criacao.
- `updated_at` (`updatedAt`): data de atualizacao.

### `course_version`
O que e:
- Versiona o curso de uma variante.
- Permite evoluir conteudo sem perder historico.

Colunas:
- `id`: identificador unico da versao.
- `variant_id` (`variantId`): referencia para `course_variant`.
- `version_number` (`versionNumber`): numero da versao (1,2,3...).
- `generation_job_id` (`generationJobId`): job que gerou esta versao.
- `source_prompt_id` (`sourcePromptId`): prompt origem da geracao.
- `generated_title` (`generatedTitle`): titulo final gerado por IA.
- `generated_summary` (`generatedSummary`): resumo final gerado por IA.
- `outline_hash`: hash da trilha/roadmap (deduplicacao).
- `content_hash`: hash de conteudo consolidado.
- `status`: estado da versao (`draft`, `partial`, `published`, `archived`, `failed`).
- `generation_stage` (`generationStage`): etapa atual da geracao (`outline`, `substeps`, `lesson_content`, `tts`, `cover`).
- `published_at` (`publishedAt`): data de publicacao.
- `created_at` (`createdAt`): data de criacao.
- `updated_at` (`updatedAt`): data de atualizacao.

### `module`
O que e:
- Modulo/fase dentro de uma versao de curso.

Colunas:
- `id`: identificador unico do modulo.
- `course_version_id` (`courseVersionId`): referencia para `course_version`.
- `title`: titulo do modulo.
- `sort_order` (`sortOrder`): ordem de exibicao.
- `created_at` (`createdAt`): data de criacao.
- `updated_at` (`updatedAt`): data de atualizacao.

### `lesson`
O que e:
- Licao/etapa dentro de um modulo.

Colunas:
- `id`: identificador unico da licao.
- `module_id` (`moduleId`): referencia para `module`.
- `title`: titulo da licao.
- `sort_order` (`sortOrder`): ordem no modulo.
- `status`: estado (`draft`, `active`, `archived`).
- `substeps_generation_status` (`substepsGenerationStatus`): status da geracao de subetapas.
- `substeps_generation_error` (`substepsGenerationError`): ultimo erro da geracao de subetapas.
- `substeps_generation_at` (`substepsGenerationAt`): data/hora da ultima tentativa de gerar subetapas.
- `created_at` (`createdAt`): data de criacao.
- `updated_at` (`updatedAt`): data de atualizacao.

### `lesson_content`
O que e:
- Conteudo principal da licao (markdown + status de TTS).

Colunas:
- `id`: identificador unico.
- `lesson_id` (`lessonId`): referencia unica para `lesson`.
- `markdown`: texto markdown da licao.
- `tts_status` (`ttsStatus`): status da geracao de audio.
- `audio_asset_id` (`audioAssetId`): referencia para `asset` (audio da licao).
- `created_at` (`createdAt`): data de criacao.
- `updated_at` (`updatedAt`): data de atualizacao.

### `lesson_node`
O que e:
- Subetapa da licao (granularidade menor para estudo incremental).

Colunas:
- `id`: identificador unico.
- `lesson_id` (`lessonId`): referencia para `lesson`.
- `title`: titulo da subetapa.
- `objective`: objetivo da subetapa.
- `sort_order` (`sortOrder`): ordem da subetapa.
- `depth`: profundidade (`light`, `normal`, `deep`).
- `expected_concepts` (`expectedConcepts`): conceitos esperados (JSON).
- `content_generation_status` (`contentGenerationStatus`): status da geracao de conteudo da subetapa.
- `content_generation_error` (`contentGenerationError`): ultimo erro da geracao de conteudo.
- `content_generation_at` (`contentGenerationAt`): data/hora da ultima tentativa.
- `created_at` (`createdAt`): data de criacao.
- `updated_at` (`updatedAt`): data de atualizacao.

### `lesson_node_content`
O que e:
- Conteudo gerado da subetapa (estrutura JSON e bruto).

Colunas:
- `id`: identificador unico.
- `lesson_node_id` (`lessonNodeId`): referencia unica para `lesson_node`.
- `content_json` (`contentJson`): conteudo estruturado em JSON.
- `content_raw` (`contentRaw`): conteudo bruto.
- `version`: versao do conteudo da subetapa.
- `generated_at` (`generatedAt`): data/hora de geracao.

### `course_family_category`
O que e:
- Tabela de relacionamento N:N entre `course_family` e `category`.

Colunas:
- `family_id` (`familyId`): referencia da familia.
- `category_id` (`categoryId`): referencia da categoria.
- `is_primary` (`isPrimary`): indica se e categoria principal.
- `created_at` (`createdAt`): data de criacao do vinculo.

## 2) Geracao por IA

### `prompt_template`
O que e:
- Armazena templates padrao de prompts por tipo.

Colunas:
- `id`: identificador unico.
- `kind`: tipo (`outline`, `substeps`, `lesson_content`, `tts`, `cover`).
- `template`: texto base do template.
- `version`: versao do template.
- `created_at` (`createdAt`): data de criacao.
- `updated_at` (`updatedAt`): data de atualizacao.

### `generation_prompt`
O que e:
- Armazena o prompt efetivamente usado numa geracao.
- Base para auditoria e deduplicacao.

Colunas:
- `id`: identificador unico.
- `template_id` (`templateId`): template usado (quando houver).
- `rendered_prompt` (`renderedPrompt`): prompt final enviado.
- `normalized_prompt` (`normalizedPrompt`): prompt normalizado.
- `prompt_hash` (`promptHash`): hash do prompt normalizado.
- `title_normalized` (`titleNormalized`): titulo normalizado para dedup.
- `language`: idioma do curso.
- `level`: nivel do curso.
- `category_id` (`categoryId`): categoria de referencia.
- `created_at` (`createdAt`): data de criacao.

### `generation_job`
O que e:
- Fila de jobs assincros para geracao (outline, substeps, conteudo, tts, capa).

Colunas:
- `id`: identificador unico do job.
- `target_type` (`targetType`): tipo do alvo (`course_variant`, `lesson`, `lesson_node` etc.).
- `target_id` (`targetId`): id do alvo.
- `stage`: etapa da geracao.
- `status`: estado (`pending`, `running`, `succeeded`, `failed`, `canceled`).
- `provider`: provedor IA (ex: `openai`).
- `model`: modelo usado.
- `attempts`: tentativas ja executadas.
- `max_attempts` (`maxAttempts`): limite de tentativas.
- `error`: erro atual/resumido.
- `last_error` (`lastError`): ultimo erro detalhado.
- `idempotency_key` (`idempotencyKey`): chave para evitar job duplicado.
- `priority`: prioridade da fila.
- `available_at` (`availableAt`): quando o job pode ser processado.
- `locked_by` (`lockedBy`): worker que bloqueou o job.
- `locked_at` (`lockedAt`): instante de lock.
- `started_at` (`startedAt`): inicio do processamento.
- `finished_at` (`finishedAt`): fim do processamento.
- `created_at` (`createdAt`): criacao.
- `updated_at` (`updatedAt`): atualizacao.

## 3) Assets (arquivos)

### `asset`
O que e:
- Tabela unificada de arquivos (capa, audio, PDF, EPUB etc.).

Colunas:
- `id`: identificador unico.
- `kind`: tipo de asset (`cover`, `lesson_audio`, `audiobook`, `pdf`, `epub`, `certificate`).
- `storage_provider` (`storageProvider`): backend de armazenamento (`local`, `r2`, `supabase`, `b2`).
- `path`: caminho/chave do arquivo no storage.
- `public_url` (`publicUrl`): URL publica para consumo pelo frontend.
- `mime_type` (`mimeType`): tipo MIME do arquivo.
- `size_bytes` (`sizeBytes`): tamanho em bytes.
- `checksum`: hash/verificacao de integridade.
- `status`: estado (`pending`, `processing`, `succeeded`, `failed`).
- `created_by_job_id` (`createdByJobId`): job que criou o asset.
- `created_at` (`createdAt`): criacao.
- `updated_at` (`updatedAt`): atualizacao.

### `lesson_node_asset`
O que e:
- Metadados de imagem por subetapa (prompt, modelo, tamanho etc.).
- Pode apontar para um registro unificado em `asset`.

Colunas:
- `id`: identificador unico.
- `lesson_node_id` (`lessonNodeId`): referencia para `lesson_node`.
- `unified_asset_id` (`unifiedAssetId`): referencia para `asset`.
- `type`: tipo do asset da subetapa (`image`).
- `status`: estado (`pending`, `processing`, `succeeded`, `failed`).
- `kind`: estilo da imagem (`photo`, `illustration`).
- `prompt`: prompt usado para gerar imagem.
- `prompt_hash` (`promptHash`): hash do prompt.
- `model`: modelo de imagem.
- `quality`: qualidade solicitada.
- `width`: largura.
- `height`: altura.
- `alt_text` (`altText`): texto alternativo.
- `caption`: legenda.
- `storage_key` (`storageKey`): chave no storage.
- `url`: URL legada/direta (quando aplicavel).
- `error`: erro de geracao.
- `generated_at` (`generatedAt`): quando foi gerado.
- `created_at` (`createdAt`): criacao.
- `updated_at` (`updatedAt`): atualizacao.

## 4) Progresso do usuario

### `user_course_enrollment`
O que e:
- Matricula do usuario numa variante de curso.

Colunas:
- `id`: identificador unico da matricula.
- `user_id` (`userId`): identificador do usuario.
- `course_variant_id` (`courseVariantId`): curso associado.
- `started_at` (`startedAt`): inicio da matricula.
- `completed_at` (`completedAt`): quando concluiu 100%.
- `progress_percent` (`progressPercent`): percentual agregado (cache).
- `last_lesson_id` (`lastLessonId`): ultima licao acessada/concluida.
- `created_at` (`createdAt`): criacao.
- `updated_at` (`updatedAt`): atualizacao.

### `user_lesson_progress`
O que e:
- Progresso detalhado por licao (fonte de verdade do progresso).

Colunas:
- `id`: identificador unico.
- `enrollment_id` (`enrollmentId`): referencia para matricula.
- `lesson_id` (`lessonId`): licao rastreada.
- `status`: status da licao (`not_started`, `in_progress`, `completed`).
- `consumed_seconds` (`consumedSeconds`): tempo consumido.
- `completed_at` (`completedAt`): data de conclusao.
- `created_at` (`createdAt`): criacao.
- `updated_at` (`updatedAt`): atualizacao.

---

## Resumo rapido de relacoes

- `course_family` 1:N `course_variant`
- `course_variant` 1:N `course_version`
- `course_version` 1:N `module`
- `module` 1:N `lesson`
- `lesson` 1:N `lesson_node`
- `lesson_node` 1:1 `lesson_node_content`
- `lesson` 1:1 `lesson_content`
- `generation_prompt` 1:N `course_version`
- `generation_job` pode estar ligado a `course_version` e `asset`
- `asset` pode estar ligado a `lesson_content` (audio) e `lesson_node_asset` (imagem)
- `user_course_enrollment` 1:N `user_lesson_progress`

---

## Queries relevantes (PostgreSQL)

### 1) Listar catalogo ativo (variantes com versao parcial/publicada)
```sql
SELECT
  cv.id,
  cv.title,
  cv.description,
  cv.language,
  cv.level,
  cv.status,
  v.status AS version_status,
  v.published_at
FROM course_variant cv
JOIN course_version v ON v.id = cv.current_version_id
WHERE cv.status = 'active'
  AND v.status IN ('partial', 'published')
ORDER BY cv.created_at DESC;
```

### 2) Ver arvore de categorias
```sql
SELECT id, parent_id, name, slug, depth, path
FROM category
ORDER BY path;
```

### 3) Listar modulos e licoes da versao atual de um curso
```sql
SELECT
  m.id AS module_id,
  m.title AS module_title,
  m.sort_order AS module_order,
  l.id AS lesson_id,
  l.title AS lesson_title,
  l.sort_order AS lesson_order
FROM course_variant cv
JOIN course_version v ON v.id = cv.current_version_id
JOIN module m ON m.course_version_id = v.id
JOIN lesson l ON l.module_id = m.id
WHERE cv.id = $1
  AND l.status <> 'archived'
ORDER BY m.sort_order, l.sort_order;
```

### 4) Buscar cursos por texto
```sql
SELECT id, title, description, language, level
FROM course_variant
WHERE status = 'active'
  AND (
    title ILIKE '%' || $1 || '%'
    OR description ILIKE '%' || $1 || '%'
  )
ORDER BY created_at DESC
LIMIT 50;
```

### 5) Pegar proximo job da fila com lock seguro (worker)
```sql
SELECT *
FROM generation_job
WHERE status = 'pending'
  AND available_at <= now()
ORDER BY priority DESC, created_at ASC
FOR UPDATE SKIP LOCKED
LIMIT 1;
```

### 6) Dashboard rapido da fila
```sql
SELECT stage, status, COUNT(*) AS total
FROM generation_job
GROUP BY stage, status
ORDER BY stage, status;
```

### 7) Jobs travados ha mais de 10 minutos
```sql
SELECT id, stage, target_type, target_id, locked_by, locked_at
FROM generation_job
WHERE status = 'running'
  AND locked_at < now() - interval '10 minutes'
ORDER BY locked_at ASC;
```

### 8) Reenfileirar jobs travados
```sql
UPDATE generation_job
SET
  status = 'pending',
  locked_by = NULL,
  locked_at = NULL,
  available_at = now()
WHERE status = 'running'
  AND locked_at < now() - interval '10 minutes';
```

### 9) Ver falhas de geracao recentes
```sql
SELECT id, stage, target_type, target_id, attempts, max_attempts, error, last_error, updated_at
FROM generation_job
WHERE status = 'failed'
ORDER BY updated_at DESC
LIMIT 100;
```

### 10) Detectar possiveis cursos duplicados por prompt_hash
```sql
SELECT prompt_hash, language, level, COUNT(*) AS total
FROM generation_prompt
GROUP BY prompt_hash, language, level
HAVING COUNT(*) > 1
ORDER BY total DESC;
```

### 11) Detectar possiveis cursos duplicados por outline_hash
```sql
SELECT outline_hash, COUNT(*) AS total
FROM course_version
WHERE outline_hash IS NOT NULL
GROUP BY outline_hash
HAVING COUNT(*) > 1
ORDER BY total DESC;
```

### 12) Listar assets sem URL publica (pendencia de entrega)
```sql
SELECT id, kind, storage_provider, path, status, created_at
FROM asset
WHERE status = 'succeeded'
  AND public_url IS NULL
ORDER BY created_at DESC;
```

### 13) Auditoria de assets por subetapa
```sql
SELECT
  lna.id,
  lna.lesson_node_id,
  lna.status,
  lna.model,
  lna.url AS legacy_url,
  a.public_url AS unified_public_url
FROM lesson_node_asset lna
LEFT JOIN asset a ON a.id = lna.unified_asset_id
ORDER BY lna.updated_at DESC
LIMIT 200;
```

### 14) Progresso real do usuario por curso (fonte de verdade)
```sql
SELECT
  e.user_id,
  e.course_variant_id,
  COUNT(DISTINCT CASE WHEN p.status = 'completed' THEN p.lesson_id END) AS completed_lessons,
  COUNT(DISTINCT l.id) AS total_lessons,
  CASE
    WHEN COUNT(DISTINCT l.id) = 0 THEN 0
    ELSE ROUND(
      COUNT(DISTINCT CASE WHEN p.status = 'completed' THEN p.lesson_id END)::numeric
      * 100
      / COUNT(DISTINCT l.id),
      0
    )
  END AS percent_real
FROM user_course_enrollment e
JOIN course_variant cv ON cv.id = e.course_variant_id
JOIN course_version v ON v.id = cv.current_version_id
JOIN module m ON m.course_version_id = v.id
JOIN lesson l ON l.module_id = m.id AND l.status <> 'archived'
LEFT JOIN user_lesson_progress p
  ON p.enrollment_id = e.id
 AND p.lesson_id = l.id
WHERE e.user_id = $1
GROUP BY e.user_id, e.course_variant_id
ORDER BY e.course_variant_id;
```

### 15) Comparar percentual agregado x percentual real
```sql
WITH real_progress AS (
  SELECT
    e.id AS enrollment_id,
    CASE
      WHEN COUNT(DISTINCT l.id) = 0 THEN 0
      ELSE ROUND(
        COUNT(DISTINCT CASE WHEN p.status = 'completed' THEN p.lesson_id END)::numeric
        * 100
        / COUNT(DISTINCT l.id),
        0
      )::int
    END AS percent_real
  FROM user_course_enrollment e
  JOIN course_variant cv ON cv.id = e.course_variant_id
  JOIN course_version v ON v.id = cv.current_version_id
  JOIN module m ON m.course_version_id = v.id
  JOIN lesson l ON l.module_id = m.id AND l.status <> 'archived'
  LEFT JOIN user_lesson_progress p
    ON p.enrollment_id = e.id
   AND p.lesson_id = l.id
  GROUP BY e.id
)
SELECT
  e.id,
  e.user_id,
  e.course_variant_id,
  e.progress_percent,
  rp.percent_real,
  (e.progress_percent - rp.percent_real) AS diff
FROM user_course_enrollment e
JOIN real_progress rp ON rp.enrollment_id = e.id
WHERE e.progress_percent <> rp.percent_real
ORDER BY ABS(e.progress_percent - rp.percent_real) DESC;
```
