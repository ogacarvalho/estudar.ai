.PHONY: up backup

up:
	npm run dev:up

backup:
	bash scripts/db-backup.sh
