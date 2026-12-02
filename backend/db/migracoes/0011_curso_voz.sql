-- Voz da narração escolhida para o curso (id de uma voz de Tts:Vozes). Null = a voz padrão. Só pode mudar antes do
-- primeiro áudio de aula e da primeira aula concluída: depois disso o curso inteiro fala com a mesma voz.
ALTER TABLE courseai.curso ADD COLUMN IF NOT EXISTS voz text NULL;
