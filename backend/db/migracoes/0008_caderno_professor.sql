-- Recursos de experiência (PRODUTO.md §6): marca-texto e notas do aluno (caderno) e dúvidas respondidas pelo professor.

-- Um trecho marcado numa aula. "trecho" é o texto selecionado, "bloco" o índice do bloco em que ele está e
-- "ocorrencia" qual repetição do trecho dentro do bloco (0 = a primeira). Com nota = anotação; sem nota = marca-texto.
CREATE TABLE IF NOT EXISTS courseai.marcacao (
    id             uuid PRIMARY KEY,
    usuario_id     uuid NOT NULL REFERENCES courseai.usuario (id) ON DELETE CASCADE,
    curso_id       uuid NOT NULL REFERENCES courseai.curso (id) ON DELETE CASCADE,
    aula_id        uuid NOT NULL REFERENCES courseai.aula (id) ON DELETE CASCADE,
    bloco          int  NOT NULL,
    trecho         text NOT NULL,
    ocorrencia     int  NOT NULL DEFAULT 0,
    nota           text NULL,
    criado_em      timestamptz NOT NULL DEFAULT now(),
    atualizado_em  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS marcacao_usuario_curso_idx ON courseai.marcacao (usuario_id, curso_id);
CREATE INDEX IF NOT EXISTS marcacao_usuario_aula_idx ON courseai.marcacao (usuario_id, aula_id);

-- Uma dúvida respondida pelo professor. "modo": pergunta livre ou um dos pedidos de "explicar de outro jeito".
-- "guardada" = o aluno guardou a resposta no caderno. O custo fica aqui e em uso_ia (fora do orçamento do curso).
CREATE TABLE IF NOT EXISTS courseai.duvida (
    id          uuid PRIMARY KEY,
    usuario_id  uuid NOT NULL REFERENCES courseai.usuario (id) ON DELETE CASCADE,
    curso_id    uuid NOT NULL REFERENCES courseai.curso (id) ON DELETE CASCADE,
    aula_id     uuid NOT NULL REFERENCES courseai.aula (id) ON DELETE CASCADE,
    modo        text NOT NULL CHECK (modo IN ('pergunta', 'simples', 'exemplo', 'analogia')),
    trecho      text NULL,
    pergunta    text NULL,
    resposta    text NOT NULL,
    guardada    boolean NOT NULL DEFAULT false,
    custo_usd   numeric(8,5) NOT NULL DEFAULT 0,
    criado_em   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS duvida_usuario_dia_idx ON courseai.duvida (usuario_id, criado_em);
CREATE INDEX IF NOT EXISTS duvida_usuario_aula_idx ON courseai.duvida (usuario_id, aula_id);

-- Novas etapas de IA: professor (dúvidas) e locutor (texto para narração).
ALTER TABLE courseai.uso_ia DROP CONSTRAINT IF EXISTS uso_ia_etapa_check;
ALTER TABLE courseai.uso_ia ADD CONSTRAINT uso_ia_etapa_check
    CHECK (etapa IN ('triagem', 'roteiro', 'aula', 'revisao', 'imagem', 'professor', 'locutor'));
