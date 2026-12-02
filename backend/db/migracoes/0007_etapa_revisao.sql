-- Nova etapa de IA: o revisor confere cada aula (fatos, respostas dos exercícios, coerência com a ficha) antes de salvar.
ALTER TABLE courseai.uso_ia DROP CONSTRAINT IF EXISTS uso_ia_etapa_check;
ALTER TABLE courseai.uso_ia ADD CONSTRAINT uso_ia_etapa_check CHECK (etapa IN ('triagem', 'roteiro', 'aula', 'revisao', 'imagem'));
