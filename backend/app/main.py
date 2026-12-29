"""FastAPI entrypoint for GridCast AI – Electricity Demand Forecasting."""

from contextlib import asynccontextmanager
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
import pandas as pd

from app.config import settings
from app.schemas import (
    AnomaliesResponse,
    ForecastResponse,
    HealthResponse,
    HistoryResponse,
    HistoryStats,
    ModelPerformanceResponse,
    UploadResponse,
)
from app.services.validation import CSVValidationError, validate_and_parse_csv
from app.state import app_state


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Load the reproducible demo dataset and train the initial model at startup."""
    app_state.load_demo()
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "Hourly electricity demand forecasting API using an XGBoost regressor, "
        "a Same-Hour-Yesterday baseline, contextual anomaly detection, and leak-free chronological evaluation."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


def _ensure_ready() -> None:
    if app_state.df is None or app_state.pipeline is None or app_state.anomaly_report is None:
        app_state.load_demo()


def _format_history_records(df: pd.DataFrame) -> list[dict]:
    records: list[dict] = []
    has_temp = "temperature_c" in df.columns
    for _, row in df.iterrows():
        records.append(
            {
                "timestamp": pd.Timestamp(row["timestamp"]).isoformat(),
                "demand_mw": round(float(row["demand_mw"]), 2),
                "temperature_c": round(float(row["temperature_c"]), 2) if has_temp else None,
            }
        )
    return records


@app.get("/", tags=["System"])
def root() -> dict[str, str]:
    """Provide a lightweight service info response at the root path."""
    return {
        "service": settings.app_name,
        "version": settings.app_version,
        "status": "ok",
        "health": "/health",
        "docs": "/docs",
    }


@app.get("/health", response_model=HealthResponse, tags=["System"])
def health_check() -> HealthResponse:
    """Return service health, model readiness, and active dataset status."""
    _ensure_ready()
    return HealthResponse(
        status="ok",
        app_name=settings.app_name,
        version=settings.app_version,
        model_ready=app_state.pipeline is not None,
        data_source=app_state.data_source,  # type: ignore[arg-type]
        row_count=len(app_state.df),
        last_updated=app_state.last_updated,
    )


@app.get("/api/forecast", response_model=ForecastResponse, tags=["Forecasting"])
def get_forecast(
    history_hours: int = Query(default=48, ge=24, le=336, description="Trailing historical hours to include"),
) -> ForecastResponse:
    """Return summary KPIs, recent historical demand, and the next 24 hours of predicted demand."""
    _ensure_ready()
    df = app_state.df
    pipeline = app_state.pipeline
    assert df is not None and pipeline is not None

    latest_row = df.iloc[-1]
    peak_point = max(app_state.forecast_points, key=lambda item: item["predicted_mw"])
    tail_df = df.tail(history_hours)

    return ForecastResponse(
        latest_observed_mw=round(float(latest_row["demand_mw"]), 2),
        latest_timestamp=pd.Timestamp(latest_row["timestamp"]).isoformat(),
        predicted_peak_mw=peak_point["predicted_mw"],
        predicted_peak_hour=peak_point["timestamp"],
        last_data_update=app_state.last_updated,
        data_source=app_state.data_source,  # type: ignore[arg-type]
        is_demo=app_state.data_source == "demo",
        dataset_name=app_state.dataset_name,
        has_temperature=app_state.has_temperature,
        weather_fallback_active=app_state.has_temperature,
        weather_fallback_note=pipeline.weather_fallback_note,
        historical_tail=_format_history_records(tail_df),
        forecast=app_state.forecast_points,
    )


@app.get("/api/history", response_model=HistoryResponse, tags=["Historical Data"])
def get_history(
    limit: int | None = Query(default=None, ge=24, le=5000, description="Return only the most recent N hours"),
) -> HistoryResponse:
    """Return historical demand readings and summary statistics."""
    _ensure_ready()
    df = app_state.df
    assert df is not None

    view_df = df.tail(limit) if limit is not None else df
    stats = HistoryStats(
        total_hours=len(df),
        mean_demand_mw=round(float(df["demand_mw"].mean()), 2),
        min_demand_mw=round(float(df["demand_mw"].min()), 2),
        max_demand_mw=round(float(df["demand_mw"].max()), 2),
        start_timestamp=pd.Timestamp(df["timestamp"].iloc[0]).isoformat(),
        end_timestamp=pd.Timestamp(df["timestamp"].iloc[-1]).isoformat(),
    )

    return HistoryResponse(
        data_source=app_state.data_source,  # type: ignore[arg-type]
        is_demo=app_state.data_source == "demo",
        dataset_name=app_state.dataset_name,
        has_temperature=app_state.has_temperature,
        stats=stats,
        records=_format_history_records(view_df),
    )


@app.get("/api/anomalies", response_model=AnomaliesResponse, tags=["Anomaly Detection"])
def get_anomalies() -> AnomaliesResponse:
    """Return flagged unusually high or low demand readings with reasons and expected ranges."""
    _ensure_ready()
    report = app_state.anomaly_report
    assert report is not None

    return AnomaliesResponse(
        data_source=app_state.data_source,  # type: ignore[arg-type]
        is_demo=app_state.data_source == "demo",
        total_hours=report["total_hours"],
        total_anomalies=report["total_anomalies"],
        high_count=report["high_count"],
        low_count=report["low_count"],
        anomaly_rate_pct=report["anomaly_rate_pct"],
        methodology=report["methodology"],
        anomalies=report["anomalies"],
    )


@app.get("/api/metrics", response_model=ModelPerformanceResponse, tags=["Model Performance"])
def get_model_metrics() -> ModelPerformanceResponse:
    """Return chronological split boundaries, MAE/RMSE vs baseline, and held-out test predictions."""
    _ensure_ready()
    pipeline = app_state.pipeline
    assert pipeline is not None

    return ModelPerformanceResponse(
        data_source=app_state.data_source,  # type: ignore[arg-type]
        is_demo=app_state.data_source == "demo",
        dataset_name=app_state.dataset_name,
        has_temperature=pipeline.has_temperature,
        weather_fallback_note=pipeline.weather_fallback_note,
        features_used=pipeline.feature_columns,
        splits=pipeline.splits,
        baseline=pipeline.baseline_metrics,
        xgboost=pipeline.xgboost_metrics,
        best_model=pipeline.best_model,  # type: ignore[arg-type]
        evaluation_note=pipeline.evaluation_note,
        feature_importances=pipeline.feature_importances,
        test_predictions=pipeline.test_predictions,
    )


@app.post("/api/upload", response_model=UploadResponse, tags=["Data Upload"])
async def upload_csv(file: UploadFile = File(...)) -> UploadResponse:
    """Validate an uploaded CSV file, retrain models, and update active forecasts."""
    filename = file.filename or "uploaded.csv"
    if not filename.lower().endswith(".csv"):
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Invalid file type. Please upload a .csv file.",
                "errors": [f"Received '{filename}'. Only .csv files are supported."],
            },
        )

    file_bytes = await file.read()
    try:
        clean_df, has_temperature = validate_and_parse_csv(
            file_bytes=file_bytes,
            min_rows=settings.min_history_hours,
        )
    except CSVValidationError as exc:
        raise HTTPException(
            status_code=400,
            detail={
                "message": "CSV validation failed. Please fix the issues below and re-upload.",
                "errors": exc.errors,
            },
        ) from exc

    app_state.load_dataset(
        df=clean_df,
        has_temperature=has_temperature,
        data_source="uploaded",
        dataset_name=filename,
    )
    assert app_state.pipeline is not None and app_state.anomaly_report is not None

    return UploadResponse(
        message=f"Successfully loaded '{filename}' and retrained forecasting models.",
        dataset_name=filename,
        data_source="uploaded",
        rows_loaded=len(clean_df),
        has_temperature=has_temperature,
        start_timestamp=pd.Timestamp(clean_df["timestamp"].iloc[0]).isoformat(),
        end_timestamp=pd.Timestamp(clean_df["timestamp"].iloc[-1]).isoformat(),
        anomalies_detected=app_state.anomaly_report["total_anomalies"],
        test_mae_xgboost=app_state.pipeline.xgboost_metrics["test_mae"],
        test_mae_baseline=app_state.pipeline.baseline_metrics["test_mae"],
    )


@app.post("/api/demo/reset", response_model=HealthResponse, tags=["Data Upload"])
def reset_to_demo() -> HealthResponse:
    """Restore the built-in synthetic hourly demo dataset and retrain models."""
    app_state.load_demo()
    return health_check()


@app.get("/api/demo/csv", tags=["Data Upload"])
def download_demo_csv() -> Response:
    """Download the active synthetic demo dataset as a sample CSV template."""
    _ensure_ready()
    from app.data.demo_data import generate_demo_dataset

    demo_df = generate_demo_dataset(days=settings.demo_days, seed=42)
    csv_bytes = demo_df.to_csv(index=False).encode("utf-8")
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="gridcast_demo_demand.csv"'},
    )
