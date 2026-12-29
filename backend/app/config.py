"""Application configuration loaded from environment variables."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Settings for the GridCast AI FastAPI backend."""

    app_name: str = "GridCast AI API"
    app_version: str = "1.0.0"
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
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
        """Parse comma-separated CORS origins into a clean list."""
        origins = [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]
        return origins or ["http://localhost:3000"]


settings = Settings()
