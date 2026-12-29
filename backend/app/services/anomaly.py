"""Contextual anomaly detection for hourly electricity demand.

Flags unusually high or low demand relative to historical patterns for the same
hour of day and day type (Weekday vs Weekend) using robust median/MAD statistics.
"""

import numpy as np
import pandas as pd


def detect_anomalies(df: pd.DataFrame, z_threshold: float = 2.8) -> dict:
    """Identify unusual hourly demand readings and explain why each row was flagged."""
    work = df.sort_values("timestamp").copy()
    ts = pd.to_datetime(work["timestamp"])
    work["hour"] = ts.dt.hour
    work["is_weekend"] = ts.dt.day_of_week >= 5

    # Compute robust expected baseline per (hour, is_weekend) context
    bucket_stats: dict[tuple[int, bool], tuple[float, float]] = {}
    global_median = float(work["demand_mw"].median())
    global_std = max(float(work["demand_mw"].std()), 10.0)

    for (hour, is_weekend), group in work.groupby(["hour", "is_weekend"]):
        values = group["demand_mw"].to_numpy(dtype=float)
        if len(values) < 3:
            bucket_stats[(int(hour), bool(is_weekend))] = (global_median, global_std)
            continue

        median = float(np.median(values))
        mad = float(np.median(np.abs(values - median)))
        robust_std = 1.4826 * mad
        # Fallback to IQR or std if MAD collapses on very uniform synthetic hours
        if robust_std < 1e-3:
            robust_std = float(np.std(values))

        # Apply a sensible 3.5% relative floor so normal minor jitter isn't over-flagged
        spread = max(robust_std, 0.035 * median, 8.0)
        bucket_stats[(int(hour), bool(is_weekend))] = (median, spread)

    anomalies: list[dict] = []
    for _, row in work.iterrows():
        key = (int(row["hour"]), bool(row["is_weekend"]))
        expected_mean, spread = bucket_stats[key]
        observed = float(row["demand_mw"])

        expected_min = max(0.0, expected_mean - z_threshold * spread)
        expected_max = expected_mean + z_threshold * spread
        z_score = (observed - expected_mean) / spread

        if observed > expected_max or observed < expected_min:
            direction = "high" if observed > expected_max else "low"
            severity = "severe" if abs(z_score) >= 3.8 else "moderate"
            deviation_pct = ((observed - expected_mean) / expected_mean) * 100.0 if expected_mean > 0 else 0.0
            day_label = "Weekend" if row["is_weekend"] else "Weekday"
            hour_label = f"{int(row['hour']):02d}:00"

            if direction == "high":
                reason = (
                    f"Demand of {observed:.1f} MW exceeded the expected {day_label} {hour_label} range "
                    f"({expected_min:.1f}–{expected_max:.1f} MW) by +{deviation_pct:.1f}%."
                )
            else:
                reason = (
                    f"Demand of {observed:.1f} MW dropped below the expected {day_label} {hour_label} range "
                    f"({expected_min:.1f}–{expected_max:.1f} MW) by {deviation_pct:.1f}%."
                )

            anomalies.append(
                {
                    "timestamp": pd.Timestamp(row["timestamp"]).isoformat(),
                    "observed_mw": round(observed, 2),
                    "expected_min_mw": round(expected_min, 2),
                    "expected_max_mw": round(expected_max, 2),
                    "expected_mean_mw": round(expected_mean, 2),
                    "z_score": round(float(z_score), 2),
                    "deviation_pct": round(float(deviation_pct), 1),
                    "direction": direction,
                    "severity": severity,
                    "reason": reason,
                }
            )

    # Sort most recent anomalies first for immediate operator visibility
    anomalies.sort(key=lambda item: item["timestamp"], reverse=True)
    high_count = sum(1 for item in anomalies if item["direction"] == "high")
    low_count = sum(1 for item in anomalies if item["direction"] == "low")
    total_hours = len(work)

    return {
        "total_hours": total_hours,
        "total_anomalies": len(anomalies),
        "high_count": high_count,
        "low_count": low_count,
        "anomaly_rate_pct": round((len(anomalies) / total_hours) * 100.0, 2) if total_hours else 0.0,
        "methodology": (
            f"Contextual Median ± {z_threshold}×MAD range grouped by hour of day and Weekday/Weekend pattern."
        ),
        "anomalies": anomalies,
    }
