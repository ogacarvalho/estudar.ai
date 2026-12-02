# Banco de Dados — CourseAI (MVP fase 2)

Atualizado em: 2026-11-07
Status: **aprovado; implementado em `db/migracoes/0001_inicial.sql`**

## Convenções
- PostgreSQL 16+, schema `courseai`.
- Nomes em português, `snake_case`, tabelas no singular.
- Chave primária `id uuid` (gerada pela aplicação, UUID v7, que é ordenável).
- Datas em `timestamptz`; toda tabela de domínio tem `criado_em` e, se mutável, `atualizado_em`.
- Enums como `text` com `CHECK`. É mais simples de evoluir que tipos `enum` do Postgres.
- Extensões: `pg_trgm`, `unaccent`.

## Diagrama

```
usuario ─┬─< curso (dono) ─< modulo ─< aula
         │      │                       │
         │      └─< uso_ia              │
         └─< inscricao >── curso        │
                │                       │
                ├─< progresso_aula >────┘
                └── certificado

genero ─< curso
arquivo  (capa, imagens, áudios, PDF, audiolivro, certificado)
job      (fila)
```

## Tabelas

### `usuario`
Contas e dados do ASP.NET Core Identity num lugar só.

| Coluna | Tipo | Observação |
|---|---|---|
| id | uuid PK | |
| email | text | como digitado |
| email_normalizado | text unique | normalizado pelo Identity (maiúsculas); é também o "nome de usuário" |
| senha_hash | text | Identity |
| carimbo_seguranca | text | Identity (`SecurityStamp`) |
| nome_exibicao | text | |
| nome_certificado | text null | pedido na primeira emissão |
| plano | text | `free` · `assinante` |
| papel | text | `usuario` · `admin` |
| tema | text | `escuro` · `claro` |
| tentativas_falhas | int | bloqueio de conta |
| bloqueado_ate | timestamptz null | |
| criado_em / atualizado_em | timestamptz | |

> Login social e 2FA, no futuro, entram em tabelas próprias (`usuario_login_externo`, `usuario_token`) sem alterar esta.

### `genero`
Templates de gênero carregados dos arquivos em `generos/` (seed na subida).

| Coluna | Tipo | Observação |
|---|---|---|
| id | uuid PK | |
| slug | text unique | ex.: `culinaria` |
| nome | text | |
| descricao | text | usado pela triagem para classificar |
| blocos_permitidos | text[] | |
| estilo_imagem | text | sufixo de prompt de imagem |
| orientacoes_roteiro | text | |
| orientacoes_redator | text | |
| evitar | text | |
| hash_conteudo | text | SHA-256 do arquivo; detecta mudanças no seed |
| versao | int | incrementa quando o arquivo muda |
| ativo | bool | |

### `curso`

| Coluna | Tipo | Observação |
|---|---|---|
| id | uuid PK | |
| dono_id | uuid FK usuario | |
| origem | text | `plataforma` · `usuario` |
| visibilidade | text | `privado` · `publico` |
| status | text | `gerando_roteiro` · `pronto` · `completando` · `completo` · `falhou` · `arquivado` |
| genero_id | uuid FK genero | |
| pedido_original | text | texto digitado pelo usuário |
| titulo | text | |
| titulo_canonico | text | triagem |
| descricao | text | |
| palavras_chave | text[] | triagem |
| roteiro_json | jsonb | saída completa da etapa de roteiro |
| versao_roteiro | int | incrementa ao re-gerar roteiro |
| capa_arquivo_id | uuid FK arquivo null | |
| arquivo_pratica_id | uuid FK arquivo null | planilha de prática (migração 0009); `prompt` do arquivo guarda o nome de download |
| voz | text null | voz da narração (id de `Tts:Vozes`; null = a padrão). Migração 0011 |
| total_aulas | int | |
| aulas_geradas | int | |
| minutos_estimados | int | soma das aulas |
| custo_usd | numeric(8,4) | acumulado (soma de `uso_ia`) |
| orcamento_usd | numeric(8,4) | padrão 1.0000 |
| busca | tsvector | gerado de `titulo` + `descricao` + `palavras_chave` (português, sem acento) |
| publicado_em | timestamptz null | |
| criado_em / atualizado_em | timestamptz | |

Índices: GIN em `busca`; GIN trigram em `titulo_canonico`; GIN em `palavras_chave`; `(visibilidade, status)`; `(dono_id)`.

### `modulo`

| Coluna | Tipo | Observação |
|---|---|---|
| id | uuid PK | |
| curso_id | uuid FK curso | cascade |
| ordem | int | unique `(curso_id, ordem)` |
| titulo | text | |
| objetivo | text | |

### `aula`

| Coluna | Tipo | Observação |
|---|---|---|
| id | uuid PK | |
| modulo_id | uuid FK modulo | cascade |
| ordem | int | unique `(modulo_id, ordem)` |
| titulo | text | |
| plano_json | jsonb | plano da aula vindo do roteiro |
| status | text | `pendente` · `gerando` · `pronta` · `falhou` |
| conteudo_json | jsonb null | `{ "blocos": [...] }` |
| audio_arquivo_id | uuid FK arquivo null | |
| minutos_estimados | int | |
| versao_conteudo | int | incrementa ao re-gerar conteúdo |
| erro | text null | |
| gerada_em | timestamptz null | |

### `inscricao`

| Coluna | Tipo | Observação |
|---|---|---|
| id | uuid PK | |
| usuario_id | uuid FK usuario | |
| curso_id | uuid FK curso | unique `(usuario_id, curso_id)` |
| ultima_aula_id | uuid FK aula null | para o "Continuar" |
| percentual | int | cache do progresso (0–100) |
| iniciada_em | timestamptz | |
| concluida_em | timestamptz null | |
| cancelada_em | timestamptz null | desinscrição (exclusão lógica) |

### `progresso_aula`

| Coluna | Tipo | Observação |
|---|---|---|
| inscricao_id | uuid FK inscricao | PK composta |
| aula_id | uuid FK aula | PK composta |
| concluida_em | timestamptz | |

Regra de desbloqueio: um módulo é liberado quando todas as aulas do módulo anterior estão em `progresso_aula`.

### `certificado`

| Coluna | Tipo | Observação |
|---|---|---|
| id | uuid PK | |
| inscricao_id | uuid FK inscricao unique | |
| codigo_verificacao | text unique | curto, legível (ex.: `CAI-7F3K-92QD`) |
| nome_aluno | text | cópia no momento da emissão |
| titulo_curso | text | cópia |
| horas | numeric(5,1) | |
| temas | text[] | títulos dos módulos |
| arquivo_id | uuid FK arquivo null | PDF |
| emitido_em | timestamptz | |

### `arquivo`

| Coluna | Tipo | Observação |
|---|---|---|
| id | uuid PK | |
| tipo | text | `capa` · `imagem_aula` · `audio_aula` · `audiolivro` · `pdf` · `certificado` · `arquivo_pratica` |
| status | text | `pendente` · `processando` · `pronto` · `falhou` |
| armazenamento | text | `local` · `r2` |
| caminho | text | chave no armazenamento |
| mime | text | |
| tamanho_bytes | bigint null | |
| curso_id | uuid FK curso null | para permissão e limpeza |
| prompt | text null | imagens |
| provedor | text null | ex.: `openai:gpt-image-2` |
| custo_usd | numeric(8,4) | |
| erro | text null | |
| criado_em / atualizado_em | timestamptz | |

### `job`

| Coluna | Tipo | Observação |
|---|---|---|
| id | uuid PK | |
| tipo | text | ver `GERACAO.md` §10 |
| alvo_id | uuid | |
| status | text | `pendente` · `executando` · `concluido` · `falhou` · `cancelado` |
| prioridade | int | maior primeiro (aula aberta pelo usuário > pré-carga > completar) |
| tentativas / max_tentativas | int | |
| disponivel_em | timestamptz | backoff |
| travado_por / travado_em | text / timestamptz | worker |
| chave_idempotencia | text unique | |
| erro | text null | |
| criado_em / iniciado_em / finalizado_em | timestamptz | |

Índice parcial: `(prioridade desc, criado_em) where status = 'pendente'`.

### `uso_ia`
Registro de cada chamada paga (texto e imagem). Base do orçamento e da auditoria de custo.

| Coluna | Tipo | Observação |
|---|---|---|
| id | uuid PK | |
| curso_id | uuid FK curso null | |
| etapa | text | `triagem` · `roteiro` · `aula` · `imagem` |
| modelo | text | |
| tokens_entrada / tokens_saida / tokens_cache_leitura | int | |
| custo_usd | numeric(8,5) | |
| duracao_ms | int | |
| criado_em | timestamptz | |

### `chamada_ia`
Pedido e resposta completos de cada chamada de IA de texto, para a ferramenta Inspecionar (migração `0004`).

| Coluna | Tipo | Observação |
|---|---|---|
| id | uuid PK | |
| curso_id | uuid FK curso null | a triagem é vinculada depois que o curso é criado |
| aula_id | uuid null | sem FK: o histórico sobrevive a re-gerar roteiro |
| etapa · provedor · modelo · esforco · max_tokens | | |
| system | jsonb | lista de blocos de system, na ordem enviada |
| mensagem | text | |
| schema | jsonb | saída estruturada pedida |
| resposta | jsonb null | JSON devolvido, antes de filtros e limites |
| sucesso · erro | bool · text | |
| tokens_entrada / saida / cache_leitura / cache_escrita | int | |
| custo_usd · duracao_ms · criado_em | | |

### `acesso_admin`
Quando um admin vê ou age sobre o curso de outra pessoa (migração `0005`, ver PRODUTO.md §2.1). No máximo um registro por (admin, curso, ação) a cada 30 minutos.

| Coluna | Tipo | Observação |
|---|---|---|
| id | uuid PK | |
| usuario_id | uuid FK usuario | o admin |
| curso_id | uuid FK curso | cascade |
| acao | text | `ver_curso` · `inspecionar` · `exportar` · `arquivar` |
| criado_em | timestamptz | |

## Consultas-chave

**Limite mensal do assinante**
```sql
SELECT count(*) FROM courseai.curso
WHERE dono_id = @UsuarioId AND origem = 'usuario'
  AND criado_em >= date_trunc('month', now());
```

**Pode arquivar / re-gerar (sem outros inscritos)**
```sql
SELECT NOT EXISTS (
  SELECT 1 FROM courseai.inscricao
  WHERE curso_id = @CursoId AND usuario_id <> @UsuarioId AND cancelada_em IS NULL
);
```

**Candidatos de similaridade**
```sql
SELECT id, titulo,
       0.4 * similarity(titulo_canonico, @Titulo)
     + 0.4 * (cardinality(ARRAY(SELECT unnest(palavras_chave) INTERSECT SELECT unnest(@Palavras::text[])))::float
              / NULLIF(cardinality(ARRAY(SELECT unnest(palavras_chave) UNION SELECT unnest(@Palavras::text[]))), 0))
     + 0.2 * ts_rank(busca, plainto_tsquery('portuguese', unaccent(@Titulo))) AS score
FROM courseai.curso
WHERE status <> 'arquivado'
  AND (visibilidade = 'publico' OR dono_id = @UsuarioId)
ORDER BY score DESC
LIMIT 10;
```
