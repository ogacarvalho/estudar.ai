-- Arquivo de prática (PRODUTO.md §6.8): a planilha de dados que o curso usa nas aulas, gerada pelo código a partir da
-- descrição do roteiro. Gerada uma vez, junto com o roteiro; os fatos calculados dela ficam no roteiro (ficha).
ALTER TABLE courseai.arquivo DROP CONSTRAINT IF EXISTS arquivo_tipo_check;
ALTER TABLE courseai.arquivo ADD CONSTRAINT arquivo_tipo_check
    CHECK (tipo IN ('capa', 'imagem_aula', 'audio_aula', 'audiolivro', 'pdf', 'certificado', 'arquivo_pratica'));

ALTER TABLE courseai.curso ADD COLUMN IF NOT EXISTS arquivo_pratica_id uuid NULL REFERENCES courseai.arquivo (id) ON DELETE SET NULL;
