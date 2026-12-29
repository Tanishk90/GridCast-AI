"""Pydantic response schemas for the GridCast AI API."""

from typing import Literal
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: Literal["ok"]
    app_name: str
    version: str
    model_ready: bool
    data_source: Literal["demo", "uploaded"]
    row_count: int
    last_updated: str


class HistoricalPoint(BaseModel):
    timestamp: str
    demand_mw: float
    temperature_c: float | None = None


class ForecastPoint(BaseModel):
    timestamp: str
    predicted_mw: float
    baseline_mw: float
    temperature_used_c: float | None = None
    is_weather_fallback: bool


class ForecastResponse(BaseModel):
    latest_observed_mw: float
    latest_timestamp: str
    predicted_peak_mw: float
    predicted_peak_hour: str
    last_data_update: str
    data_source: Literal["demo", "uploaded"]
    is_demo: bool
    dataset_name: str
    has_temperature: bool
    weather_fallback_active: bool
    weather_fallback_note: str
    historical_tail: list[HistoricalPoint]
    forecast: list[ForecastPoint]


class HistoryStats(BaseModel):
    total_hours: int
    mean_demand_mw: float
    min_demand_mw: float
    max_demand_mw: float
    start_timestamp: str
    end_timestamp: str


class HistoryResponse(BaseModel):
    data_source: Literal["demo", "uploaded"]
    is_demo: bool
    dataset_name: str
    has_temperature: bool
    stats: HistoryStats
    records: list[HistoricalPoint]


class AnomalyRecord(BaseModel):
    timestamp: str
    observed_mw: float
    expected_min_mw: float
    expected_max_mw: float
    expected_mean_mw: float
    z_score: float
    deviation_pct: float
    direction: Literal["high", "low"]
    severity: Literal["moderate", "severe"]
    reason: str


class AnomaliesResponse(BaseModel):
    data_source: Literal["demo", "uploaded"]
    is_demo: bool
    total_hours: int
    total_anomalies: int
    high_count: int
    low_count: int
    anomaly_rate_pct: float
    methodology: str
    anomalies: list[AnomalyRecord]


class SplitRange(BaseModel):
    name: str
    rows: int
    pct: float
    start_timestamp: str
    end_timestamp: str


class ModelErrorMetrics(BaseModel):
    model_name: str
    validation_mae: float
    validation_rmse: float
    test_mae: float
    test_rmse: float


class FeatureImportanceItem(BaseModel):
    feature: str
    label: str
    importance: float


class TestPredictionPoint(BaseModel):
    timestamp: str
    actual_mw: float
    xgboost_mw: float
    baseline_mw: float


class ModelPerformanceResponse(BaseModel):
    data_source: Literal["demo", "uploaded"]
    is_demo: bool
    dataset_name: str
    has_temperature: bool
    weather_fallback_note: str
    features_used: list[str]
    splits: list[SplitRange]
    baseline: ModelErrorMetrics
    xgboost: ModelErrorMetrics
    best_model: Literal["xgboost", "baseline"]
    evaluation_note: str
    feature_importances: list[FeatureImportanceItem]
    test_predictions: list[TestPredictionPoint] = Field(
        default_factory=list,
        description="Chronological held-out test set predictions (actual vs XGBoost vs baseline).",
    )


class UploadResponse(BaseModel):
    message: str
    dataset_name: str
    data_source: Literal["demo", "uploaded"]
    rows_loaded: int
    has_temperature: bool
    start_timestamp: str
    end_timestamp: str
    anomalies_detected: int
    test_mae_xgboost: float
    test_mae_baseline: float
