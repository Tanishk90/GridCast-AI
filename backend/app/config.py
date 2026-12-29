"""Application configuration loaded from environment variables."""

from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_ALLOWED_ORIGINS = (
    "https://grid-cast-ai.vercel.app,"
    "http://localhost:3000,"
    "http://127.0.0.1:3000"
)


class Settings(BaseSettings):
    """Settings for the GridCast AI FastAPI backend."""

    app_name: str = "GridCast AI API"
    app_version: str = "1.0.0"
    allowed_origins: str = DEFAULT_ALLOWED_ORIGINS
    demo_days: int = 90
    min_history_hours: int = 168
    forecast_horizon_hours: int = 24

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated CORS origins, normalizing slashes and excluding wildcards."""
        parsed: list[str] = []
        seen: set[str] = set()
        for raw in self.allowed_origins.split(","):
            origin = raw.strip().rstrip("/")
            if not origin or origin == "*" or origin in seen:
                continue
            seen.add(origin)
            parsed.append(origin)

        if not parsed:
            return [o.strip() for o in DEFAULT_ALLOWED_ORIGINS.split(",")]
        return parsed


settings = Settings()
