"""Tests for CSV validation (timestamps, units, missing values, duplicates, length)."""

import io
import pandas as pd
import pytest

from app.data.demo_data import generate_demo_dataset
from app.services.validation import CSVValidationError, validate_and_parse_csv


def _df_to_csv_bytes(df: pd.DataFrame) -> bytes:
    buf = io.StringIO()
    df.to_csv(buf, index=False)
    return buf.getvalue().encode("utf-8")


def test_valid_csv_with_temperature_passes():
    df = generate_demo_dataset(days=10, seed=7)
    parsed, has_temp = validate_and_parse_csv(_df_to_csv_bytes(df), min_rows=168)
    assert has_temp is True
    assert len(parsed) == 240
    assert list(parsed.columns) == ["timestamp", "demand_mw", "temperature_c"]


def test_valid_csv_without_temperature_passes():
    df = generate_demo_dataset(days=10, seed=7).drop(columns=["temperature_c"])
    parsed, has_temp = validate_and_parse_csv(_df_to_csv_bytes(df), min_rows=168)
    assert has_temp is False
    assert len(parsed) == 240
    assert list(parsed.columns) == ["timestamp", "demand_mw"]


def test_missing_required_columns_rejected():
    bad_csv = b"date,load\n2026-10-01 00:00:00,400\n"
    with pytest.raises(CSVValidationError) as exc_info:
        validate_and_parse_csv(bad_csv)
    assert "Missing required column(s)" in exc_info.value.errors[0]


def test_duplicate_timestamps_rejected():
    df = generate_demo_dataset(days=8, seed=1)
    dup_df = pd.concat([df, df.iloc[[10]]], ignore_index=True)
    with pytest.raises(CSVValidationError) as exc_info:
        validate_and_parse_csv(_df_to_csv_bytes(dup_df))
    assert any("duplicate timestamp" in err.lower() for err in exc_info.value.errors)


def test_missing_values_rejected():
    df = generate_demo_dataset(days=8, seed=2)
    df.loc[5, "demand_mw"] = None
    with pytest.raises(CSVValidationError) as exc_info:
        validate_and_parse_csv(_df_to_csv_bytes(df))
    assert any("missing 'demand_mw'" in err.lower() for err in exc_info.value.errors)


def test_unit_text_or_negative_demand_rejected():
    df = generate_demo_dataset(days=8, seed=3).astype({"demand_mw": object})
    df.loc[2, "demand_mw"] = "420 MW"
    with pytest.raises(CSVValidationError) as exc_info:
        validate_and_parse_csv(_df_to_csv_bytes(df))
    assert any("non-numeric 'demand_mw'" in err.lower() for err in exc_info.value.errors)

    df_neg = generate_demo_dataset(days=8, seed=3)
    df_neg.loc[4, "demand_mw"] = -15.0
    with pytest.raises(CSVValidationError) as exc_info_neg:
        validate_and_parse_csv(_df_to_csv_bytes(df_neg))
    assert any("greater than 0 mw" in err.lower() for err in exc_info_neg.value.errors)


def test_invalid_temperature_units_rejected():
    df = generate_demo_dataset(days=8, seed=4)
    df.loc[0, "temperature_c"] = 298.15  # Kelvin instead of Celsius
    with pytest.raises(CSVValidationError) as exc_info:
        validate_and_parse_csv(_df_to_csv_bytes(df))
    assert any("celsius" in err.lower() for err in exc_info.value.errors)


def test_unparseable_timestamp_and_non_hourly_gap_rejected():
    df = generate_demo_dataset(days=8, seed=5)
    df_bad_ts = df.copy()
    df_bad_ts["timestamp"] = df_bad_ts["timestamp"].astype(str)
    df_bad_ts.loc[3, "timestamp"] = "not-a-timestamp"
    with pytest.raises(CSVValidationError) as exc_info:
        validate_and_parse_csv(_df_to_csv_bytes(df_bad_ts))
    assert any("unparseable timestamp" in err.lower() for err in exc_info.value.errors)

    # Drop one middle row to create a 2-hour gap
    df_gap = df.drop(index=50).reset_index(drop=True)
    with pytest.raises(CSVValidationError) as exc_info_gap:
        validate_and_parse_csv(_df_to_csv_bytes(df_gap))
    assert any("1-hour intervals" in err.lower() for err in exc_info_gap.value.errors)


def test_insufficient_history_rejected():
    df = generate_demo_dataset(days=3, seed=6)
    with pytest.raises(CSVValidationError) as exc_info:
        validate_and_parse_csv(_df_to_csv_bytes(df), min_rows=168)
    assert any("at least 168 hourly rows" in err.lower() for err in exc_info.value.errors)
