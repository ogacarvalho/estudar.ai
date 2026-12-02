-- Gêneros em que os cursos costumam praticar num arquivo de dados (planilhas, finanças, negócios). Nesses gêneros, um
-- papel próprio descreve a base depois do roteiro (o schema do roteiro está no limite das saídas estruturadas).
ALTER TABLE courseai.genero ADD COLUMN IF NOT EXISTS arquivo_pratica boolean NOT NULL DEFAULT false;
