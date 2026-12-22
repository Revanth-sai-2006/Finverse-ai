# finVerse AI – developer shortcuts
PY ?= python3
VENV ?= backend/.venv
PIP := $(VENV)/bin/pip
PYBIN := $(VENV)/bin/python

.PHONY: help install install-backend install-ml install-frontend dev-backend dev-frontend dev test train seed migrate build static docker-up docker-down zip clean

help:            ## list targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

install: install-backend install-frontend   ## install backend + frontend deps

install-backend: ## create venv and install API deps (no TensorFlow)
	$(PY) -m venv $(VENV) && $(PIP) install -U pip && $(PIP) install -r backend/requirements.txt

install-ml:      ## also install TensorFlow (enables the LSTM forecaster)
	$(PIP) install -r backend/requirements-ml.txt

install-frontend: ## npm install
	cd frontend && npm install

dev-backend:     ## run FastAPI on :8000 (SQLite by default)
	cd backend && ../$(VENV)/bin/uvicorn app.main:app --reload --port 8000

dev-frontend:    ## run Next.js on :3000
	cd frontend && npm run dev

test:            ## run backend tests
	cd backend && ../$(PYBIN) -m pytest -q

train:           ## retrain ML artifacts (XGBoost risk + LSTM forecaster)
	cd backend && ../$(PYBIN) -m app.ml.training.train_risk && ../$(PYBIN) -m app.ml.training.train_lstm --epochs 15

seed:            ## (re)seed the demo user with 24 months of data
	cd backend && ../$(PYBIN) -m scripts.seed --reset

migrate:         ## apply Alembic migrations to $$DATABASE_URL
	cd backend && ../$(VENV)/bin/alembic upgrade head

build:           ## production build of the frontend
	cd frontend && npm run build

static:          ## static export (demo mode only) → frontend/out
	cd frontend && npm run build:static

docker-up:       ## full stack with Postgres + Redis
	docker compose up --build -d

docker-down:
	docker compose down

zip:             ## package source (no node_modules/.next/venv/caches)
	cd .. && rm -f finverse-ai.zip && zip -rq finverse-ai.zip finverse-ai -x '*/node_modules/*' '*/.next/*' '*/out/*' '*/.venv/*' '*/venv/*' '*/__pycache__/*' '*.pyc' '*/.pytest_cache/*' '*.db' '*.tsbuildinfo'

clean:
	rm -rf frontend/.next frontend/out backend/.pytest_cache backend/*.db
