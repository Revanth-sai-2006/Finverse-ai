# finVerse AI backend – FastAPI + ML
FROM python:3.11-slim AS base
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 TF_CPP_MIN_LOG_LEVEL=3
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 curl && rm -rf /var/lib/apt/lists/*

# INSTALL_ML=true also installs TensorFlow for the LSTM forecaster (adds ~600 MB)
ARG INSTALL_ML=true
COPY requirements.txt requirements-ml.txt ./
RUN pip install -r requirements.txt && if [ "$INSTALL_ML" = "true" ]; then pip install "tensorflow-cpu>=2.16" || pip install "tensorflow>=2.16" || echo "TensorFlow unavailable – statistical forecaster will be used"; fi

COPY . .
RUN useradd -m appuser && chown -R appuser /app
USER appuser
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD curl -fs http://localhost:8000/health || exit 1
# run migrations, then serve
CMD ["sh", "-c", "alembic upgrade head && python -m scripts.seed && uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers ${WEB_CONCURRENCY:-2}"]
