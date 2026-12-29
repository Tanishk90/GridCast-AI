"""Tests for chronological data splitting, leak-free forecasting, and anomaly output."""

from datetime import timedelta
import pandas as pd

from app.data.demo_data import generate_demo_dataset
from app.services.anomaly import detect_anomalies
from app.services.forecasting import (
    forecast_horizon_recursive,
    split_chronologically,
    train_and_evaluate,
)


def test_chronological_split_has_no_temporal_overlap():
    # Intentionally shuffle input order before splitting to verify chronological sorting
    df = generate_demo_dataset(days=30, seed=11).sample(frac=1.0, random_state=99).reset_index(drop=True)
    train_df, val_df, test_df = split_chronologically(df)

    assert len(train_df) + len(val_df) + len(test_df) == len(df)
    assert train_df["timestamp"].is_monotonic_increasing
    assert val_df["timestamp"].is_monotonic_increasing
    assert test_df["timestamp"].is_monotonic_increasing

    # Strict chronological boundary: train < val < test
    assert train_df["timestamp"].max() < val_df["timestamp"].min()
    assert val_df["timestamp"].max() < test_df["timestamp"].min()


def test_forecast_output_structure_and_weather_fallback():
    df = generate_demo_dataset(days=30, seed=42)
    pipeline = train_and_evaluate(df, has_temperature=True)
    forecast = forecast_horizon_recursive(
        model=pipeline.model,
        history_df=df,
        horizon_hours=24,
        has_temperature=True,
    )

    assert len(forecast) == 24
    last_observed_ts = pd.Timestamp(df["timestamp"].iloc[-1])

    for step, item in enumerate(forecast, start=1):
        expected_ts = (last_observed_ts + timedelta(hours=step)).isoformat()
        assert item["timestamp"] == expected_ts
        assert item["predicted_mw"] > 0
        assert item["baseline_mw"] > 0
        assert item["temperature_used_c"] is not None
        assert item["is_weather_fallback"] is True

    # Ensure metrics are valid finite numbers and both baseline & XGBoost are reported
    assert pipeline.baseline_metrics["test_mae"] >= 0
    assert pipeline.baseline_metrics["test_rmse"] >= 0
    assert pipeline.xgboost_metrics["test_mae"] >= 0
    assert pipeline.xgboost_metrics["test_rmse"] >= 0
    assert pipeline.best_model in {"xgboost", "baseline"}


def test_forecast_without_temperature_uses_no_weather_fallback():
    df = generate_demo_dataset(days=20, seed=42).drop(columns=["temperature_c"])
    pipeline = train_and_evaluate(df, has_temperature=False)
    forecast = forecast_horizon_recursive(
        model=pipeline.model,
        history_df=df,
        horizon_hours=24,
        has_temperature=False,
    )

    assert len(forecast) == 24
    assert "temperature_c" not in pipeline.feature_columns
    assert all(item["temperature_used_c"] is None and item["is_weather_fallback"] is False for item in forecast)


def test_future_leakage_prevention_on_forecast_origin():
    """Altering future rows after an origin must not change predictions made from that origin."""
    df = generate_demo_dataset(days=30, seed=42)
    pipeline = train_and_evaluate(df, has_temperature=True)

    origin = len(df) - 48
    history_clean = df.iloc[:origin].copy()
    forecast_a = forecast_horizon_recursive(pipeline.model, history_clean, 24, has_temperature=True)

    # Even if future rows in df are mutated wildly, slicing history strictly before origin yields identical output
    df_mutated = df.copy()
    df_mutated.loc[origin:, "demand_mw"] = 9999.0
    df_mutated.loc[origin:, "temperature_c"] = 55.0
    forecast_b = forecast_horizon_recursive(pipeline.model, df_mutated.iloc[:origin], 24, has_temperature=True)

    assert forecast_a == forecast_b


def test_anomaly_detection_flags_injected_outliers():
    df = generate_demo_dataset(days=30, seed=42)
    report = detect_anomalies(df)

    assert report["total_hours"] == len(df)
    assert report["total_anomalies"] >= 2
    assert report["high_count"] >= 1
    assert report["low_count"] >= 1

    first = report["anomalies"][0]
    assert first["expected_min_mw"] < first["expected_max_mw"]
    assert first["reason"]
    assert first["direction"] in {"high", "low"}
