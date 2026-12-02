-- Registro completo de cada chamada de IA de texto (pedido + resposta), para a ferramenta "Inspecionar" do admin.
-- uso_ia continua sendo o livro de custos; esta tabela guarda o conteúdo, inclusive das chamadas que falharam.
CREATE TABLE IF NOT EXISTS courseai.chamada_ia (
    id                   uuid PRIMARY KEY,
    curso_id             uuid NULL REFERENCES courseai.curso (id) ON DELETE CASCADE,
    -- Sem FK: re-gerar o roteiro apaga as aulas, mas o histórico das chamadas continua útil.
    aula_id              uuid NULL,
    etapa                text NOT NULL,
    provedor             text NOT NULL,
    modelo               text NOT NULL,
    esforco              text NOT NULL,
    max_tokens           int  NOT NULL,
    system               jsonb NOT NULL,          -- lista de blocos de system, na ordem enviada
    mensagem             text NOT NULL,
    schema               jsonb NOT NULL,
    resposta             jsonb NULL,              -- JSON devolvido pelo modelo, antes de qualquer filtro
    sucesso              boolean NOT NULL,
    erro                 text NULL,
    tokens_entrada       int NOT NULL DEFAULT 0,
    tokens_saida         int NOT NULL DEFAULT 0,
    tokens_cache_leitura int NOT NULL DEFAULT 0,
    tokens_cache_escrita int NOT NULL DEFAULT 0,
    custo_usd            numeric(8,5) NOT NULL DEFAULT 0,
    duracao_ms           int NOT NULL DEFAULT 0,
    criado_em            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chamada_ia_curso_idx ON courseai.chamada_ia (curso_id, criado_em);
CREATE INDEX IF NOT EXISTS chamada_ia_aula_idx ON courseai.chamada_ia (aula_id, criado_em) WHERE aula_id IS NOT NULL;
