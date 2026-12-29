"""Reproducible synthetic hourly electricity demand dataset generator.

Creates realistic hourly demand (MW) and temperature (°C) records with:
- Diurnal (morning + evening) load curves
- Weekday vs weekend differences
- Temperature-driven cooling and heating effects
- A few injected high/low anomalies so anomaly detection works out of the box
"""

from datetime import datetime, timedelta
import numpy as np
import pandas as pd


def generate_demo_dataset(days: int = 90, seed: int = 42) -> pd.DataFrame:
    """Generate a reproducible synthetic hourly dataset labeled as demo data."""
    rng = np.random.default_rng(seed)
    total_hours = days * 24

    # Fixed end timestamp keeps demo outputs reproducible across runs and tests.
    end_dt = datetime(2026, 12, 28, 23, 0, 0)
    start_dt = end_dt - timedelta(hours=total_hours - 1)
    timestamps = pd.date_range(start=start_dt, periods=total_hours, freq="h")

    hours = timestamps.hour.to_numpy()
    day_of_week = timestamps.day_of_week.to_numpy()
    is_weekend = (day_of_week >= 5).astype(float)
    day_index = np.arange(total_hours) / 24.0

    # Smooth seasonal temperature trend + daily afternoon peak + small weather noise
    seasonal_temp = 21.0 - 6.0 * np.sin(2 * np.pi * day_index / 90.0)
    diurnal_temp = 4.8 * np.sin(2 * np.pi * (hours - 9) / 24.0)
    temp_noise = rng.normal(0.0, 1.1, size=total_hours)
    temperature_c = np.round(seasonal_temp + diurnal_temp + temp_noise, 2)

    # Base grid load + double-peak daily electricity profile (morning ramp + evening peak)
    base_load = 355.0
    morning_bump = 75.0 * np.exp(-0.5 * ((hours - 10.0) / 2.6) ** 2)
    evening_peak = 135.0 * np.exp(-0.5 * ((hours - 19.0) / 2.8) ** 2)
    night_dip = -45.0 * np.exp(-0.5 * ((hours - 3.5) / 2.2) ** 2)

    # Commercial/industrial weekday activity vs quieter weekends
    weekend_drop = -48.0 * is_weekend * np.exp(-0.5 * ((hours - 13.0) / 4.5) ** 2)

    # U-shaped HVAC response: cooling demand above 22°C, heating demand below 15°C
    cooling_load = 5.2 * np.maximum(0.0, temperature_c - 22.0)
    heating_load = 3.8 * np.maximum(0.0, 15.0 - temperature_c)

    # Gentle weekly autocorrelation + random grid fluctuations
    demand_noise = rng.normal(0.0, 8.5, size=total_hours)
    demand_mw = (
        base_load
        + morning_bump
        + evening_peak
        + night_dip
        + weekend_drop
        + cooling_load
        + heating_load
        + demand_noise
    )

    # Inject a handful of clear, realistic grid anomalies (spikes & sudden drops)
    # Kept strictly in historical middle/recent windows (never the final 24h forecast origin)
    anomaly_events = [
        (int(total_hours * 0.22), +135.0),
        (int(total_hours * 0.38), -125.0),
        (int(total_hours * 0.55), +150.0),
        (int(total_hours * 0.72), -118.0),
        (int(total_hours * 0.88), +142.0),
        (total_hours - 36, +128.0),
    ]
    for idx, delta in anomaly_events:
        if 0 <= idx < total_hours:
            demand_mw[idx] += delta

    demand_mw = np.round(np.maximum(80.0, demand_mw), 2)

    return pd.DataFrame(
        {
            "timestamp": timestamps,
            "demand_mw": demand_mw,
            "temperature_c": temperature_c,
        }
    )
