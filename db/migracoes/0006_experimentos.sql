-- Experimentos de qualidade: um curso pode sobrescrever modelo e esforço da IA (roteiro e aula)
-- e pertencer a um experimento nomeado, para comparar variantes lado a lado no Inspecionar.
ALTER TABLE courseai.curso ADD COLUMN IF NOT EXISTS config_ia jsonb NULL;
ALTER TABLE courseai.curso ADD COLUMN IF NOT EXISTS experimento text NULL;
CREATE INDEX IF NOT EXISTS curso_experimento_idx ON courseai.curso (experimento) WHERE experimento IS NOT NULL;
