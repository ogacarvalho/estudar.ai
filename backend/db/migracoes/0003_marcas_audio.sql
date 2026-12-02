-- Em que segundo começa cada bloco no áudio da aula (destaque do bloco lido no front).
ALTER TABLE courseai.aula ADD COLUMN IF NOT EXISTS audio_marcas jsonb NULL;
