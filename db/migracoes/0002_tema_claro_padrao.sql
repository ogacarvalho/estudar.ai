-- 0002 — Tema claro passa a ser o padrão (visual fiel ao projeto original).
-- Ninguém escolheu tema até aqui (o padrão era "escuro"), então todos passam para o claro.

ALTER TABLE courseai.usuario ALTER COLUMN tema SET DEFAULT 'claro';
UPDATE courseai.usuario SET tema = 'claro', atualizado_em = now() WHERE tema = 'escuro';
