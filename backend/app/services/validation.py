"""CSV upload validation for electricity demand datasets.

Checks required columns, timestamp parsing, duplicate rows, missing values,
numeric units/bounds, hourly cadence, and minimum history length.
"""

import io
import pandas as pd


class CSVValidationError(ValueError):
    """Raised when an uploaded CSV fails schema or data quality checks."""

    def __init__(self, errors: list[str]):
        self.errors = errors
        super().__init__("; ".join(errors))


def validate_and_parse_csv(file_bytes: bytes, min_rows: int = 168) -> tuple[pd.DataFrame, bool]:
    """Validate an uploaded CSV file and return (clean_dataframe, has_temperature).

    Raises CSVValidationError with clear, user-friendly error messages on failure.
    """
    if not file_bytes or not file_bytes.strip():
        raise CSVValidationError(["The uploaded CSV file is empty."])

    try:
        text = file_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise CSVValidationError(["Could not decode file as UTF-8 text. Please upload a standard UTF-8 CSV file."])

    try:
        raw_df = pd.read_csv(io.StringIO(text))
    except Exception as exc:
        raise CSVValidationError([f"Could not parse CSV structure: {exc}"])

    if raw_df.empty:
        raise CSVValidationError(["The CSV contains headers but no data rows."])

    # Normalize header whitespace while preserving clear reporting
    raw_df.columns = [str(col).strip() for col in raw_df.columns]
    errors: list[str] = []

    required_cols = {"timestamp", "demand_mw"}
    missing_cols = sorted(required_cols - set(raw_df.columns))
    if missing_cols:
        raise CSVValidationError(
            [
                f"Missing required column(s): {', '.join(missing_cols)}. "
                "Expected 'timestamp', 'demand_mw', and optional 'temperature_c'."
            ]
        )

    has_temperature = "temperature_c" in raw_df.columns

    # 1. Missing values check
    ts_missing = int(raw_df["timestamp"].isna().sum())
    if ts_missing > 0:
        errors.append(f"Found {ts_missing} row(s) with missing 'timestamp' values.")

    demand_missing = int(raw_df["demand_mw"].isna().sum())
    if demand_missing > 0:
        errors.append(f"Found {demand_missing} row(s) with missing 'demand_mw' values.")

    if has_temperature:
        temp_missing = int(raw_df["temperature_c"].isna().sum())
        if temp_missing > 0:
            errors.append(
                f"Column 'temperature_c' was provided but contains {temp_missing} missing value(s). "
                "Fill missing temperatures or omit the 'temperature_c' column."
            )

    # 2. Timestamp parsing check
    parsed_ts = pd.to_datetime(raw_df["timestamp"], errors="coerce")
    bad_ts_mask = raw_df["timestamp"].notna() & parsed_ts.isna()
    if bad_ts_mask.any():
        sample_bad = raw_df.loc[bad_ts_mask, "timestamp"].astype(str).head(3).tolist()
        errors.append(
            f"Found {int(bad_ts_mask.sum())} unparseable timestamp(s) (e.g., {', '.join(sample_bad)}). "
            "Use ISO format like '2026-10-01 14:00:00'."
        )

    # 3. Units & numeric checks for demand_mw
    demand_num = pd.to_numeric(raw_df["demand_mw"], errors="coerce")
    bad_demand_mask = raw_df["demand_mw"].notna() & demand_num.isna()
    if bad_demand_mask.any():
        sample_val = raw_df.loc[bad_demand_mask, "demand_mw"].astype(str).head(3).tolist()
        errors.append(
            f"Found {int(bad_demand_mask.sum())} non-numeric 'demand_mw' value(s) "
            f"(e.g., {', '.join(sample_val)}). Values must be plain numbers in MW without unit text."
        )
    else:
        valid_demand = demand_num.dropna()
        if (valid_demand <= 0).any():
            errors.append("All 'demand_mw' values must be greater than 0 MW (found zero or negative readings).")
        if (valid_demand > 1_000_000).any():
            errors.append(
                "Some 'demand_mw' values exceed 1,000,000 MW. Verify your units are megawatts (MW), not kW or W."
            )

    # 4. Units & numeric checks for optional temperature_c
    if has_temperature:
        temp_num = pd.to_numeric(raw_df["temperature_c"], errors="coerce")
        bad_temp_mask = raw_df["temperature_c"].notna() & temp_num.isna()
        if bad_temp_mask.any():
            sample_val = raw_df.loc[bad_temp_mask, "temperature_c"].astype(str).head(3).tolist()
            errors.append(
                f"Found {int(bad_temp_mask.sum())} non-numeric 'temperature_c' value(s) "
                f"(e.g., {', '.join(sample_val)}). Values must be plain numbers in °C."
            )
        else:
            valid_temp = temp_num.dropna()
            if ((valid_temp < -60) | (valid_temp > 65)).any():
                errors.append(
                    "Some 'temperature_c' values fall outside [-60, 65] °C. "
                    "Verify temperatures are in Celsius (°C), not Fahrenheit or Kelvin."
                )

    if errors:
        raise CSVValidationError(errors)

    # Build clean DataFrame and check duplicates / chronological frequency
    clean_df = pd.DataFrame(
        {
            "timestamp": parsed_ts,
            "demand_mw": demand_num.astype(float),
        }
    )
    if has_temperature:
        clean_df["temperature_c"] = pd.to_numeric(raw_df["temperature_c"]).astype(float)

    # Normalize timezone-aware timestamps to UTC naive for consistent hourly math
    if clean_df["timestamp"].dt.tz is not None:
        clean_df["timestamp"] = clean_df["timestamp"].dt.tz_convert("UTC").dt.tz_localize(None)

    dup_mask = clean_df["timestamp"].duplicated(keep=False)
    if dup_mask.any():
        dup_count = int(clean_df["timestamp"].duplicated().sum())
        sample_dup = clean_df.loc[dup_mask, "timestamp"].dt.strftime("%Y-%m-%d %H:%M:%S").head(3).tolist()
        raise CSVValidationError(
            [
                f"Found {dup_count} duplicate timestamp row(s) (e.g., {', '.join(sample_dup)}). "
                "Each hour must appear at most once."
            ]
        )

    clean_df = clean_df.sort_values("timestamp").reset_index(drop=True)

    # Validate hourly spacing
    diffs = clean_df["timestamp"].diff().dropna()
    non_hourly = diffs[diffs != pd.Timedelta(hours=1)]
    if not non_hourly.empty:
        first_bad_idx = non_hourly.index[0]
        prev_ts = clean_df.loc[first_bad_idx - 1, "timestamp"].strftime("%Y-%m-%d %H:%M:%S")
        curr_ts = clean_df.loc[first_bad_idx, "timestamp"].strftime("%Y-%m-%d %H:%M:%S")
        raise CSVValidationError(
            [
                f"Timestamps must be continuous hourly readings (1-hour intervals). "
                f"Found {len(non_hourly)} interval gap/mismatch, starting between '{prev_ts}' and '{curr_ts}'."
            ]
        )

    if len(clean_df) < min_rows:
        raise CSVValidationError(
            [
                f"Dataset has {len(clean_df)} hourly rows, which is too short for lagged features and "
                f"train/validation/test splitting. Please provide at least {min_rows} hourly rows (7 days)."
            ]
        )

    return clean_df, has_temperature
