-- 0001 — Schema inicial do CourseAI (MVP fase 2)
-- Referência: docs/BANCO.md

CREATE SCHEMA IF NOT EXISTS courseai;
CREATE EXTENSION IF NOT EXISTS pg_trgm SCHEMA public;
CREATE EXTENSION IF NOT EXISTS unaccent SCHEMA public;

SET search_path TO courseai, public;

-- unaccent() não é IMMUTABLE; este wrapper permite usá-la em colunas geradas e índices.
CREATE OR REPLACE FUNCTION courseai.sem_acento(texto text)
RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, texto) $$;

-- Vetor de busca textual do curso (português, sem acento). IMMUTABLE para uso em coluna gerada.
CREATE OR REPLACE FUNCTION courseai.vetor_busca_curso(titulo text, descricao text, palavras_chave text[])
RETURNS tsvector
LANGUAGE sql IMMUTABLE PARALLEL SAFE
AS $$
    SELECT to_tsvector('portuguese'::regconfig, courseai.sem_acento(
        coalesce(titulo, '') || ' ' || coalesce(descricao, '') || ' ' || coalesce(array_to_string(palavras_chave, ' '), '')))
$$;

-- ───────────────────────────── usuario ─────────────────────────────
CREATE TABLE usuario (
    id                 uuid PRIMARY KEY,
    email              text NOT NULL,
    email_normalizado  text NOT NULL UNIQUE,
    senha_hash         text NOT NULL,
    carimbo_seguranca  text NOT NULL,
    nome_exibicao      text NOT NULL,
    nome_certificado   text NULL,
    plano              text NOT NULL DEFAULT 'free'    CHECK (plano IN ('free', 'assinante')),
    papel              text NOT NULL DEFAULT 'usuario' CHECK (papel IN ('usuario', 'admin')),
    tema               text NOT NULL DEFAULT 'escuro'  CHECK (tema IN ('escuro', 'claro')),
    tentativas_falhas  int  NOT NULL DEFAULT 0,
    bloqueado_ate      timestamptz NULL,
    criado_em          timestamptz NOT NULL DEFAULT now(),
    atualizado_em      timestamptz NOT NULL DEFAULT now()
);

-- ───────────────────────────── genero ──────────────────────────────
CREATE TABLE genero (
    id                   uuid PRIMARY KEY,
    slug                 text NOT NULL UNIQUE,
    nome                 text NOT NULL,
    descricao            text NOT NULL,
    blocos_permitidos    text[] NOT NULL,
    estilo_imagem        text NOT NULL,
    orientacoes_roteiro  text NOT NULL,
    orientacoes_redator  text NOT NULL,
    evitar               text NOT NULL,
    hash_conteudo        text NOT NULL,
    versao               int  NOT NULL DEFAULT 1,
    ativo                bool NOT NULL DEFAULT true,
    criado_em            timestamptz NOT NULL DEFAULT now(),
    atualizado_em        timestamptz NOT NULL DEFAULT now()
);

-- ───────────────────────────── arquivo ─────────────────────────────
-- Criada antes de curso/aula porque ambos a referenciam; curso_id é adicionado depois.
CREATE TABLE arquivo (
    id             uuid PRIMARY KEY,
    tipo           text NOT NULL CHECK (tipo IN ('capa', 'imagem_aula', 'audio_aula', 'audiolivro', 'pdf', 'certificado')),
    status         text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'processando', 'pronto', 'falhou')),
    armazenamento  text NOT NULL DEFAULT 'local' CHECK (armazenamento IN ('local', 'r2')),
    caminho        text NULL,
    mime           text NULL,
    tamanho_bytes  bigint NULL,
    prompt         text NULL,
    provedor       text NULL,
    custo_usd      numeric(8,4) NOT NULL DEFAULT 0,
    erro           text NULL,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    atualizado_em  timestamptz NOT NULL DEFAULT now()
);

-- ───────────────────────────── curso ───────────────────────────────
CREATE TABLE curso (
    id                 uuid PRIMARY KEY,
    dono_id            uuid NOT NULL REFERENCES usuario(id),
    origem             text NOT NULL CHECK (origem IN ('plataforma', 'usuario')),
    visibilidade       text NOT NULL DEFAULT 'privado' CHECK (visibilidade IN ('privado', 'publico')),
    status             text NOT NULL DEFAULT 'gerando_roteiro'
                       CHECK (status IN ('gerando_roteiro', 'pronto', 'completando', 'completo', 'falhou', 'arquivado')),
    genero_id          uuid NOT NULL REFERENCES genero(id),
    pedido_original    text NOT NULL,
    titulo             text NOT NULL,
    titulo_canonico    text NOT NULL,
    descricao          text NOT NULL DEFAULT '',
    palavras_chave     text[] NOT NULL DEFAULT '{}',
    roteiro_json       jsonb NULL,
    versao_roteiro     int NOT NULL DEFAULT 1,
    capa_arquivo_id    uuid NULL REFERENCES arquivo(id),
    total_aulas        int NOT NULL DEFAULT 0,
    aulas_geradas      int NOT NULL DEFAULT 0,
    minutos_estimados  int NOT NULL DEFAULT 0,
    custo_usd          numeric(8,4) NOT NULL DEFAULT 0,
    orcamento_usd      numeric(8,4) NOT NULL DEFAULT 1.0000,
    busca              tsvector GENERATED ALWAYS AS (courseai.vetor_busca_curso(titulo, descricao, palavras_chave)) STORED,
    publicado_em       timestamptz NULL,
    criado_em          timestamptz NOT NULL DEFAULT now(),
    atualizado_em      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ix_curso_busca            ON curso USING gin (busca);
CREATE INDEX ix_curso_titulo_trgm      ON curso USING gin (titulo_canonico gin_trgm_ops);
CREATE INDEX ix_curso_palavras_chave   ON curso USING gin (palavras_chave);
CREATE INDEX ix_curso_visibilidade     ON curso (visibilidade, status);
CREATE INDEX ix_curso_dono             ON curso (dono_id, criado_em);

ALTER TABLE arquivo ADD COLUMN curso_id uuid NULL REFERENCES curso(id) ON DELETE CASCADE;
CREATE INDEX ix_arquivo_curso ON arquivo (curso_id);

-- ───────────────────────────── modulo / aula ───────────────────────
CREATE TABLE modulo (
    id        uuid PRIMARY KEY,
    curso_id  uuid NOT NULL REFERENCES curso(id) ON DELETE CASCADE,
    ordem     int  NOT NULL,
    titulo    text NOT NULL,
    objetivo  text NOT NULL DEFAULT '',
    UNIQUE (curso_id, ordem)
);

CREATE TABLE aula (
    id                 uuid PRIMARY KEY,
    modulo_id          uuid NOT NULL REFERENCES modulo(id) ON DELETE CASCADE,
    ordem              int  NOT NULL,
    titulo             text NOT NULL,
    plano_json         jsonb NOT NULL,
    status             text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'gerando', 'pronta', 'falhou')),
    conteudo_json      jsonb NULL,
    audio_arquivo_id   uuid NULL REFERENCES arquivo(id),
    minutos_estimados  int NOT NULL DEFAULT 0,
    versao_conteudo    int NOT NULL DEFAULT 1,
    erro               text NULL,
    gerada_em          timestamptz NULL,
    UNIQUE (modulo_id, ordem)
);

-- ───────────────────────────── inscricao / progresso ───────────────
CREATE TABLE inscricao (
    id              uuid PRIMARY KEY,
    usuario_id      uuid NOT NULL REFERENCES usuario(id),
    curso_id        uuid NOT NULL REFERENCES curso(id) ON DELETE CASCADE,
    ultima_aula_id  uuid NULL REFERENCES aula(id) ON DELETE SET NULL,
    percentual      int  NOT NULL DEFAULT 0 CHECK (percentual BETWEEN 0 AND 100),
    iniciada_em     timestamptz NOT NULL DEFAULT now(),
    concluida_em    timestamptz NULL,
    cancelada_em    timestamptz NULL,
    UNIQUE (usuario_id, curso_id)
);

CREATE INDEX ix_inscricao_curso ON inscricao (curso_id) WHERE cancelada_em IS NULL;

CREATE TABLE progresso_aula (
    inscricao_id  uuid NOT NULL REFERENCES inscricao(id) ON DELETE CASCADE,
    aula_id       uuid NOT NULL REFERENCES aula(id) ON DELETE CASCADE,
    concluida_em  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (inscricao_id, aula_id)
);

-- ───────────────────────────── certificado ─────────────────────────
CREATE TABLE certificado (
    id                  uuid PRIMARY KEY,
    inscricao_id        uuid NOT NULL UNIQUE REFERENCES inscricao(id),
    codigo_verificacao  text NOT NULL UNIQUE,
    nome_aluno          text NOT NULL,
    titulo_curso        text NOT NULL,
    horas               numeric(5,1) NOT NULL,
    temas               text[] NOT NULL DEFAULT '{}',
    arquivo_id          uuid NULL REFERENCES arquivo(id),
    emitido_em          timestamptz NOT NULL DEFAULT now()
);

-- ───────────────────────────── job (fila) ──────────────────────────
CREATE TABLE job (
    id                  uuid PRIMARY KEY,
    tipo                text NOT NULL,
    alvo_id             uuid NOT NULL,
    status              text NOT NULL DEFAULT 'pendente'
                        CHECK (status IN ('pendente', 'executando', 'concluido', 'falhou', 'cancelado')),
    prioridade          int  NOT NULL DEFAULT 0,
    tentativas          int  NOT NULL DEFAULT 0,
    max_tentativas      int  NOT NULL DEFAULT 3,
    disponivel_em       timestamptz NOT NULL DEFAULT now(),
    travado_por         text NULL,
    travado_em          timestamptz NULL,
    chave_idempotencia  text NOT NULL UNIQUE,
    erro                text NULL,
    criado_em           timestamptz NOT NULL DEFAULT now(),
    iniciado_em         timestamptz NULL,
    finalizado_em       timestamptz NULL
);

CREATE INDEX ix_job_fila      ON job (prioridade DESC, criado_em) WHERE status = 'pendente';
CREATE INDEX ix_job_executando ON job (travado_em) WHERE status = 'executando';

-- ───────────────────────────── uso_ia ──────────────────────────────
CREATE TABLE uso_ia (
    id                    uuid PRIMARY KEY,
    curso_id              uuid NULL REFERENCES curso(id) ON DELETE SET NULL,
    etapa                 text NOT NULL CHECK (etapa IN ('triagem', 'roteiro', 'aula', 'imagem')),
    modelo                text NOT NULL,
    tokens_entrada        int NOT NULL DEFAULT 0,
    tokens_saida          int NOT NULL DEFAULT 0,
    tokens_cache_leitura  int NOT NULL DEFAULT 0,
    custo_usd             numeric(8,5) NOT NULL DEFAULT 0,
    duracao_ms            int NOT NULL DEFAULT 0,
    criado_em             timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ix_uso_ia_curso ON uso_ia (curso_id);
