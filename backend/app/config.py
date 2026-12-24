"""Settings, read from environment variables or backend/.env."""
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", extra="ignore")

    # SQLite works with no setup on your laptop. Use PostgreSQL (Neon) when deployed.
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'local.db').as_posix()}"
    # No default on purpose: the app must not start with a guessable key.
    secret_key: str
    token_hours: int = 12
    # Comma-separated list of frontend addresses allowed to call this API.
    frontend_origins: str = "http://localhost:5173"
    max_upload_mb: int = 4  # Vercel refuses requests above 4.5 MB

    # AI question generation. Without a key the rest of the app still works.
    gemini_api_key: str = ""
    # Tried in order: if the first is busy or over its free limit, the next is used.
    gemini_models: str = "gemini-3.8-flash,gemini-3.5-flash-lite"
    # Stops one public demo account from using up the whole free quota.
    ai_questions_per_day: int = 100

    @field_validator("secret_key")
    @classmethod
    def key_is_long_enough(cls, value: str) -> str:
        if len(value) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters (see .env.example)")
        return value

    @field_validator("database_url")
    @classmethod
    def use_psycopg_driver(cls, value: str) -> str:
        # Neon gives "postgres://..." or "postgresql://..."; SQLAlchemy
        # needs to be told to use the psycopg 3 driver.
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value.removeprefix(prefix)
        return value

    @property
    def origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.frontend_origins.split(",") if o.strip()]


settings = Settings()
