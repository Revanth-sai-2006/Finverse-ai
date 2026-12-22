"""finVerse AI – FastAPI application entrypoint."""
import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from sqlalchemy import text

from app.api.routers import assistant, auth, goals, insights, profile, transactions
from app.core.cache import cache
from app.core.config import settings
from app.core.database import SessionLocal, engine, init_db

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("finverse")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.AUTO_CREATE_TABLES:
        init_db()
    if settings.SEED_DEMO_ON_STARTUP:
        try:
            from app.services.demo import seed_demo_user

            with SessionLocal() as db:
                seed_demo_user(db)
            log.info("Demo user ready: %s / %s", settings.DEMO_EMAIL, settings.DEMO_PASSWORD)
        except Exception as exc:  # pragma: no cover
            log.warning("Demo seed skipped: %s", exc)
    # warm up the (heavy, lazily imported) LSTM in the background so the first
    # Time Machine request is fast; the API is already serving meanwhile
    import threading

    from app.ml import forecast

    threading.Thread(target=forecast.lstm_available, daemon=True).start()
    yield


app = FastAPI(
    title="finVerse AI API",
    version=settings.APP_VERSION,
    description=(
        "AI-powered Financial Operating System: personalised planning, explainable health score, "
        "LSTM wealth forecasting, what-if simulation, XGBoost risk profiling, anomaly detection and an AI assistant. "
        "KL University final-year project Y23-HTE-PROJECT-107."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials="*" not in settings.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1024)


@app.middleware("http")
async def timing(request: Request, call_next):
    t0 = time.perf_counter()
    response = await call_next(request)
    response.headers["X-Process-Time-ms"] = f"{(time.perf_counter() - t0) * 1000:.1f}"
    return response


@app.get("/", tags=["meta"])
def root():
    return {"name": settings.APP_NAME, "version": settings.APP_VERSION, "docs": "/docs", "health": "/health"}


@app.get("/health", tags=["meta"])
def health():
    db_ok = True
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    from app.ml import forecast

    return {
        "status": "ok" if db_ok else "degraded",
        "database": engine.dialect.name if db_ok else "unreachable",
        "cache": cache.backend_name,
        "lstm_artifact": forecast.LSTM_PATH.exists(),
        "version": settings.APP_VERSION,
    }


for r in (auth.router, profile.router, transactions.router, insights.router, goals.router, assistant.router):
    app.include_router(r, prefix=settings.API_PREFIX)
