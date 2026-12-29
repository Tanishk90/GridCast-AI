"""Leak-free electricity demand forecasting pipeline (Baseline + XGBoost).

Key principles:
1. Chronological split: train (70%) -> validation (15%) -> test (15%).
2. Strictly causal features: calendar attributes + past demand lags + optional temperature.
3. No future leakage: 24-hour evaluation and future forecasts both run recursively,
   feeding predicted demand into short lags (lag_1, lag_2, rolling_mean_24) and using
   a clearly labeled historical temperature fallback when future weather is unavailable.
"""

from dataclasses import dataclass
from datetime import timedelta
import numpy as np
import pandas as pd
from sklearn.metrics import mean_absolute_error, root_mean_squared_error
from xgboost import XGBRegressor


FEATURE_LABELS = {
    "hour": "Hour of Day",
    "day_of_week": "Day of Week",
    "is_weekend": "Weekend Indicator",
    "hour_sin": "Hour (Sine Cycle)",
    "hour_cos": "Hour (Cosine Cycle)",
    "lag_1": "Demand 1h Ago",
    "lag_2": "Demand 2h Ago",
    "lag_24": "Same Hour Yesterday (Lag 24h)",
    "lag_48": "Same Hour 2 Days Ago (Lag 48h)",
    "rolling_mean_24": "Past 24h Rolling Mean",
    "temperature_c": "Temperature (°C)",
}


@dataclass
class TrainedForecastPipeline:
    """Artifacts and metrics produced from training on a validated dataset."""

    model: XGBRegressor
    feature_columns: list[str]
    has_temperature: bool
    splits: list[dict]
    baseline_metrics: dict
    xgboost_metrics: dict
    best_model: str
    feature_importances: list[dict]
    test_predictions: list[dict]
    weather_fallback_note: str
    evaluation_note: str


def split_chronologically(
    df: pd.DataFrame,
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Split a time-sorted DataFrame chronologically into train, validation, and test sets."""
    ordered = df.sort_values("timestamp").reset_index(drop=True)
    n = len(ordered)
    if n < 72:
        raise ValueError("Need at least 72 hourly rows to split chronologically.")

    train_end = int(n * train_ratio)
    val_end = int(n * (train_ratio + val_ratio))

    # Ensure validation and test each retain at least 24 hours on shorter datasets
    min_eval = 24
    if n - val_end < min_eval:
        val_end = n - min_eval
    if val_end - train_end < min_eval:
        train_end = val_end - min_eval

    train_df = ordered.iloc[:train_end].copy().reset_index(drop=True)
    val_df = ordered.iloc[train_end:val_end].copy().reset_index(drop=True)
    test_df = ordered.iloc[val_end:].copy().reset_index(drop=True)
    return train_df, val_df, test_df


def build_causal_feature_frame(df: pd.DataFrame, include_temperature: bool) -> tuple[pd.DataFrame, list[str]]:
    """Create strictly causal features for historical rows without future leakage."""
    feat = pd.DataFrame(index=df.index)
    ts = pd.to_datetime(df["timestamp"])

    hour = ts.dt.hour.astype(float)
    dow = ts.dt.day_of_week.astype(float)

    feat["hour"] = hour
    feat["day_of_week"] = dow
    feat["is_weekend"] = (dow >= 5).astype(float)
    feat["hour_sin"] = np.sin(2.0 * np.pi * hour / 24.0)
    feat["hour_cos"] = np.cos(2.0 * np.pi * hour / 24.0)

    demand = df["demand_mw"].astype(float)
    feat["lag_1"] = demand.shift(1)
    feat["lag_2"] = demand.shift(2)
    feat["lag_24"] = demand.shift(24)
    feat["lag_48"] = demand.shift(48)
    # Shift by 1 before rolling so the current hour's demand is never included
    feat["rolling_mean_24"] = demand.shift(1).rolling(window=24).mean()

    if include_temperature and "temperature_c" in df.columns:
        feat["temperature_c"] = df["temperature_c"].astype(float)

    feature_cols = list(feat.columns)
    return feat, feature_cols


def compute_hourly_temperature_fallback(history_df: pd.DataFrame) -> dict[int, float]:
    """Estimate future hourly temperatures from recent historical same-hour averages.

    Uses the most recent 7 days (168 hours) when available, falling back to all
    available history for any missing hour bucket.
    """
    recent = history_df.tail(168)
    recent_means = recent.groupby(recent["timestamp"].dt.hour)["temperature_c"].mean().to_dict()
    overall_means = history_df.groupby(history_df["timestamp"].dt.hour)["temperature_c"].mean().to_dict()
    global_mean = float(history_df["temperature_c"].mean())

    return {
        hour: float(recent_means.get(hour, overall_means.get(hour, global_mean)))
        for hour in range(24)
    }


def forecast_horizon_recursive(
    model: XGBRegressor,
    history_df: pd.DataFrame,
    horizon_hours: int,
    has_temperature: bool,
) -> list[dict]:
    """Predict `horizon_hours` ahead recursively using only data in `history_df`."""
    if len(history_df) < 48:
        raise ValueError("Need at least 48 hours of history prior to forecast origin.")

    demand_buffer = history_df["demand_mw"].tail(48).astype(float).tolist()
    last_ts = pd.Timestamp(history_df["timestamp"].iloc[-1])

    temp_fallback: dict[int, float] | None = None
    if has_temperature and "temperature_c" in history_df.columns:
        temp_fallback = compute_hourly_temperature_fallback(history_df)

    predictions: list[dict] = []
    for step in range(1, horizon_hours + 1):
        target_ts = last_ts + timedelta(hours=step)
        hour = float(target_ts.hour)
        dow = float(target_ts.day_of_week)
        is_weekend = 1.0 if dow >= 5 else 0.0
        hour_sin = float(np.sin(2.0 * np.pi * hour / 24.0))
        hour_cos = float(np.cos(2.0 * np.pi * hour / 24.0))

        lag_1 = demand_buffer[-1]
        lag_2 = demand_buffer[-2]
        lag_24 = demand_buffer[-24]
        lag_48 = demand_buffer[-48]
        rolling_mean_24 = float(np.mean(demand_buffer[-24:]))

        row = [
            hour,
            dow,
            is_weekend,
            hour_sin,
            hour_cos,
            lag_1,
            lag_2,
            lag_24,
            lag_48,
            rolling_mean_24,
        ]
        temp_used: float | None = None
        if temp_fallback is not None:
            temp_used = round(temp_fallback[int(hour)], 2)
            row.append(temp_used)

        xgb_pred = float(model.predict(np.array([row], dtype=float))[0])
        xgb_pred = round(max(0.0, xgb_pred), 2)
        baseline_pred = round(float(lag_24), 2)

        demand_buffer.append(xgb_pred)
        predictions.append(
            {
                "timestamp": target_ts.isoformat(),
                "predicted_mw": xgb_pred,
                "baseline_mw": baseline_pred,
                "temperature_used_c": temp_used,
                "is_weather_fallback": temp_used is not None,
            }
        )

    return predictions


def _evaluate_24h_blocks(
    model: XGBRegressor,
    full_df: pd.DataFrame,
    start_idx: int,
    end_idx: int,
    has_temperature: bool,
) -> tuple[float, float, list[dict]]:
    """Evaluate 24-hour recursive forecasts across a held-out chronological slice."""
    actuals: list[float] = []
    xgb_preds: list[float] = []
    base_preds: list[float] = []
    series: list[dict] = []

    cursor = start_idx
    while cursor < end_idx:
        block_len = min(24, end_idx - cursor)
        history_slice = full_df.iloc[:cursor]
        block_forecast = forecast_horizon_recursive(
            model=model,
            history_df=history_slice,
            horizon_hours=block_len,
            has_temperature=has_temperature,
        )
        for offset, pred_item in enumerate(block_forecast):
            row = full_df.iloc[cursor + offset]
            actual_val = round(float(row["demand_mw"]), 2)
            actuals.append(actual_val)
            xgb_preds.append(pred_item["predicted_mw"])
            base_preds.append(pred_item["baseline_mw"])
            series.append(
                {
                    "timestamp": pd.Timestamp(row["timestamp"]).isoformat(),
                    "actual_mw": actual_val,
                    "xgboost_mw": pred_item["predicted_mw"],
                    "baseline_mw": pred_item["baseline_mw"],
                }
            )
        cursor += block_len

    xgb_mae = round(float(mean_absolute_error(actuals, xgb_preds)), 2)
    xgb_rmse = round(float(root_mean_squared_error(actuals, xgb_preds)), 2)
    base_mae = round(float(mean_absolute_error(actuals, base_preds)), 2)
    base_rmse = round(float(root_mean_squared_error(actuals, base_preds)), 2)

    return (xgb_mae, xgb_rmse, base_mae, base_rmse), series


def train_and_evaluate(df: pd.DataFrame, has_temperature: bool) -> TrainedForecastPipeline:
    """Train XGBoost on chronological train split, evaluate on validation and test splits."""
    ordered = df.sort_values("timestamp").reset_index(drop=True)
    train_df, val_df, test_df = split_chronologically(ordered)

    train_end_idx = len(train_df)
    val_end_idx = train_end_idx + len(val_df)
    total_len = len(ordered)

    features_all, feature_cols = build_causal_feature_frame(ordered, include_temperature=has_temperature)

    # Slice causal features into train/val; drop the initial 48-hour lag warm-up rows in train
    train_mask = features_all.iloc[:train_end_idx].notna().all(axis=1)
    X_train = features_all.iloc[:train_end_idx].loc[train_mask].to_numpy(dtype=float)
    y_train = ordered.iloc[:train_end_idx].loc[train_mask, "demand_mw"].to_numpy(dtype=float)

    X_val_step = features_all.iloc[train_end_idx:val_end_idx].to_numpy(dtype=float)
    y_val_step = ordered.iloc[train_end_idx:val_end_idx]["demand_mw"].to_numpy(dtype=float)

    model = XGBRegressor(
        n_estimators=300,
        max_depth=5,
        learning_rate=0.05,
        subsample=0.85,
        colsample_bytree=0.85,
        min_child_weight=3,
        random_state=42,
        n_jobs=2,
        early_stopping_rounds=25,
        eval_metric="rmse",
    )
    model.fit(
        X_train,
        y_train,
        eval_set=[(X_val_step, y_val_step)],
        verbose=False,
    )

    # Honest 24-hour recursive backtest on validation and held-out test sets
    (val_xgb_mae, val_xgb_rmse, val_base_mae, val_base_rmse), _ = _evaluate_24h_blocks(
        model=model,
        full_df=ordered,
        start_idx=train_end_idx,
        end_idx=val_end_idx,
        has_temperature=has_temperature,
    )
    (test_xgb_mae, test_xgb_rmse, test_base_mae, test_base_rmse), test_series = _evaluate_24h_blocks(
        model=model,
        full_df=ordered,
        start_idx=val_end_idx,
        end_idx=total_len,
        has_temperature=has_temperature,
    )

    best_model = "xgboost" if test_xgb_rmse <= test_base_rmse else "baseline"

    raw_importances = model.feature_importances_
    importances = sorted(
        [
            {
                "feature": col,
                "label": FEATURE_LABELS.get(col, col),
                "importance": round(float(imp), 4),
            }
            for col, imp in zip(feature_cols, raw_importances)
        ],
        key=lambda item: item["importance"],
        reverse=True,
    )

    splits = [
        {
            "name": "Train",
            "rows": len(train_df),
            "pct": round(len(train_df) / total_len * 100.0, 1),
            "start_timestamp": pd.Timestamp(train_df["timestamp"].iloc[0]).isoformat(),
            "end_timestamp": pd.Timestamp(train_df["timestamp"].iloc[-1]).isoformat(),
        },
        {
            "name": "Validation",
            "rows": len(val_df),
            "pct": round(len(val_df) / total_len * 100.0, 1),
            "start_timestamp": pd.Timestamp(val_df["timestamp"].iloc[0]).isoformat(),
            "end_timestamp": pd.Timestamp(val_df["timestamp"].iloc[-1]).isoformat(),
        },
        {
            "name": "Test (Held-Out)",
            "rows": len(test_df),
            "pct": round(len(test_df) / total_len * 100.0, 1),
            "start_timestamp": pd.Timestamp(test_df["timestamp"].iloc[0]).isoformat(),
            "end_timestamp": pd.Timestamp(test_df["timestamp"].iloc[-1]).isoformat(),
        },
    ]

    if has_temperature:
        weather_note = (
            "Fallback active: future weather forecasts are unavailable, so the 24-hour forecast and "
            "held-out 24h backtests estimate temperature from the trailing 7-day same-hour historical average."
        )
    else:
        weather_note = (
            "Temperature column not provided in dataset. Model trained and forecasted using "
            "calendar features and lagged demand only."
        )

    evaluation_note = (
        "Evaluated in leak-free 24-hour recursive blocks: at each forecast origin, both the Same-Hour-Yesterday "
        "baseline and XGBoost use only past demand and past weather strictly before the 24-hour window."
    )

    return TrainedForecastPipeline(
        model=model,
        feature_columns=feature_cols,
        has_temperature=has_temperature,
        splits=splits,
        baseline_metrics={
            "model_name": "Baseline (Same Hour Yesterday)",
            "validation_mae": val_base_mae,
            "validation_rmse": val_base_rmse,
            "test_mae": test_base_mae,
            "test_rmse": test_base_rmse,
        },
        xgboost_metrics={
            "model_name": "XGBoost Regressor",
            "validation_mae": val_xgb_mae,
            "validation_rmse": val_xgb_rmse,
            "test_mae": test_xgb_mae,
            "test_rmse": test_xgb_rmse,
        },
        best_model=best_model,
        feature_importances=importances,
        test_predictions=test_series,
        weather_fallback_note=weather_note,
        evaluation_note=evaluation_note,
    )
