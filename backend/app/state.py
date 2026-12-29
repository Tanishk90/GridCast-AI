"""In-memory application state managing the active dataset, model, and analysis."""

from datetime import datetime, timezone
from threading import Lock
import pandas as pd

from app.config import settings
from app.data.demo_data import generate_demo_dataset
from app.services.anomaly import detect_anomalies
from app.services.forecasting import (
    TrainedForecastPipeline,
    forecast_horizon_recursive,
    train_and_evaluate,
)


class GridCastState:
    """Thread-safe container holding the active dataset, trained model, and forecasts."""

    def __init__(self) -> None:
        self._lock = Lock()
        self.df: pd.DataFrame | None = None
        self.data_source: str = "demo"
        self.dataset_name: str = "Synthetic Regional Grid (90-Day Demo)"
        self.has_temperature: bool = True
        self.last_updated: str = ""
        self.pipeline: TrainedForecastPipeline | None = None
        self.forecast_points: list[dict] = []
        self.anomaly_report: dict | None = None

    def load_dataset(
        self,
        df: pd.DataFrame,
        has_temperature: bool,
        data_source: str,
        dataset_name: str,
    ) -> None:
        """Train models, generate 24h forecast, and detect anomalies for a dataset."""
        ordered = df.sort_values("timestamp").reset_index(drop=True)
        pipeline = train_and_evaluate(ordered, has_temperature=has_temperature)
        forecast_points = forecast_horizon_recursive(
            model=pipeline.model,
            history_df=ordered,
            horizon_hours=settings.forecast_horizon_hours,
            has_temperature=has_temperature,
        )
        anomaly_report = detect_anomalies(ordered)
        now_iso = datetime.now(timezone.utc).isoformat()

        with self._lock:
            self.df = ordered
            self.has_temperature = has_temperature
            self.data_source = data_source
            self.dataset_name = dataset_name
            self.last_updated = now_iso
            self.pipeline = pipeline
            self.forecast_points = forecast_points
            self.anomaly_report = anomaly_report

    def load_demo(self) -> None:
        """Reset state to the reproducible synthetic demo dataset."""
        demo_df = generate_demo_dataset(days=settings.demo_days, seed=42)
        self.load_dataset(
            df=demo_df,
            has_temperature=True,
            data_source="demo",
            dataset_name=f"Synthetic Regional Grid ({settings.demo_days}-Day Demo)",
        )


app_state = GridCastState()
