# Convenience wrappers around docker compose
.PHONY: help up down build logs ps test migrate seed reset shell dbshell

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}'

up: ## Build and start the whole stack
	docker compose up --build -d

down: ## Stop all containers
	docker compose down

build: ## Build images without starting
	docker compose build

logs: ## Follow logs (make logs S=backend)
	docker compose logs -f $(S)

ps: ## Show container status
	docker compose ps

test: ## Run backend test suite
	docker compose run --rm --entrypoint python backend manage.py test -v 1

migrate: ## Apply migrations + create missing migrations
	docker compose exec backend python manage.py makemigrations
	docker compose exec backend python manage.py migrate

seed: ## (Re)seed demo data
	docker compose exec backend python manage.py seed_demo

shell: ## Django shell
	docker compose exec backend python manage.py shell

dbshell: ## PostgreSQL shell
	docker compose exec db psql -U ahoum -d ahoum

reset: ## Destroy containers + volumes and start fresh
	docker compose down -v
	docker compose up --build -d
