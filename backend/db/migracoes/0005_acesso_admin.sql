-- Registro de quando um administrador vê ou age sobre o curso de outra pessoa (privacidade e auditoria).
CREATE TABLE IF NOT EXISTS courseai.acesso_admin (
    id          uuid PRIMARY KEY,
    usuario_id  uuid NOT NULL REFERENCES courseai.usuario (id),
    curso_id    uuid NOT NULL REFERENCES courseai.curso (id) ON DELETE CASCADE,
    acao        text NOT NULL,          -- ver_curso · inspecionar · exportar · arquivar …
    criado_em   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS acesso_admin_curso_idx ON courseai.acesso_admin (curso_id, criado_em DESC);
