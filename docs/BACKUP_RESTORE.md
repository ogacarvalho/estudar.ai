# Backup e Restore do PostgreSQL

Data: 2026-03-15

## Scripts

- Backup: `scripts/db-backup.sh`
- Restore: `scripts/db-restore.sh`

## Pre-requisitos

1. `pg_dump` e `pg_restore` instalados no host.
2. `DATABASE_URL` no ambiente ou no arquivo `.env`.

## Backup manual

```bash
bash scripts/db-backup.sh
```

Variaveis opcionais:

- `BACKUP_DIR` (default: `backups/postgres`)
- `RETENTION_DAYS` (default: `7`)

## Restore manual

```bash
bash scripts/db-restore.sh backups/postgres/db-backup-YYYYMMDD-HHMMSS.dump
```

O restore usa `--clean --if-exists`, recriando objetos do dump.

## Agendamento sugerido (cron)

Exemplo de backup diario as 03:30:

```cron
30 3 * * * cd /caminho/do/projeto && /usr/bin/env bash scripts/db-backup.sh >> /tmp/ai-course-backup.log 2>&1
```

## Teste de restauracao (obrigatorio)

1. Restaurar o dump em banco de homologacao.
2. Subir aplicacao apontando para esse banco.
3. Validar leitura de cursos e consultas basicas.
