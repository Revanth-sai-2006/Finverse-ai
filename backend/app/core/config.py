"""Application settings loaded from environment variables / .env."""
from functools import lru_cache
from typing import List, Optional

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    APP_NAME: str = "finVerse AI"
    APP_VERSION: str = "1.0.0"
    API_PREFIX: str = "/api/v1"
    ENVIRONMENT: str = "development"

    # Database: PostgreSQL in docker, SQLite fallback for local development
    DATABASE_URL: str = "sqlite:///./finverse.db"
    AUTO_CREATE_TABLES: bool = True
    SEED_DEMO_ON_STARTUP: bool = True

    # Redis (optional - in-memory cache fallback)
    REDIS_URL: Optional[str] = "redis://localhost:6379/0"
    CACHE_TTL_SECONDS: int = 300

    # Auth
    SECRET_KEY: str = "change-me-in-production-finverse-ai-secret"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24

    CORS_ORIGINS: List[str] = ["*"]

    # ML
    FORECAST_USE_LSTM: bool = True
    MONTE_CARLO_PATHS: int = 500

    # Optional LLMs for the assistant
    OPENAI_API_KEY: Optional[str] = None
    OPENAI_MODEL: str = "gpt-4o-mini"
    GEMINI_API_KEY: Optional[str] = None
    GEMINI_MODEL: str = "gemini-1.5-flash"

    DEMO_EMAIL: str = "demo@finverse.ai"
    DEMO_PASSWORD: str = "demo1234"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def split_origins(cls, v):
        if isinstance(v, str):
            v = v.strip()
            if v.startswith("["):
                import json

                return json.loads(v)
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def normalise_db_url(cls, v: str):
        # Heroku/Render style URLs
        if isinstance(v, str) and v.startswith("postgres://"):
            return v.replace("postgres://", "postgresql+psycopg2://", 1)
        return v


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
