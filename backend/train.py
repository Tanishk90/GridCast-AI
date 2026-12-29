"""Standalone CLI script to train and evaluate GridCast AI on demo or custom CSV data."""

import argparse
from pathlib import Path
import sys

# Ensure backend/ is importable when executed as `python train.py`
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.data.demo_data import generate_demo_dataset
from app.services.anomaly import detect_anomalies
from app.services.forecasting import forecast_horizon_recursive, train_and_evaluate
from app.services.validation import validate_and_parse_csv


def main() -> None:
    parser = argparse.ArgumentParser(description="Train and evaluate GridCast AI demand forecasting model.")
    parser.add_argument("--csv", type=str, default=None, help="Optional path to an hourly CSV dataset.")
    parser.add_argument("--days", type=int, default=90, help="Number of days for synthetic demo data.")
    args = parser.parse_args()

    if args.csv:
        csv_bytes = Path(args.csv).read_bytes()
        df, has_temp = validate_and_parse_csv(csv_bytes)
        source_label = f"Uploaded CSV ({args.csv})"
    else:
        df = generate_demo_dataset(days=args.days, seed=42)
        has_temp = True
        source_label = f"Synthetic Demo ({args.days} days)"

    pipeline = train_and_evaluate(df, has_temperature=has_temp)
    forecast = forecast_horizon_recursive(pipeline.model, df, horizon_hours=24, has_temperature=has_temp)
    anomalies = detect_anomalies(df)

    print(f"=== GridCast AI Training Report ({source_label}) ===")
    print(f"Rows: {len(df)} | Temperature Included: {has_temp}")
    for split in pipeline.splits:
        print(f"  {split['name']}: {split['rows']} rows ({split['pct']}%) [{split['start_timestamp']} -> {split['end_timestamp']}]")

    print("\nHeld-Out 24h Recursive Evaluation:")
    print(f"  Baseline (Same Hour Yesterday) -> Test MAE: {pipeline.baseline_metrics['test_mae']} MW | Test RMSE: {pipeline.baseline_metrics['test_rmse']} MW")
    print(f"  XGBoost Regressor              -> Test MAE: {pipeline.xgboost_metrics['test_mae']} MW | Test RMSE: {pipeline.xgboost_metrics['test_rmse']} MW")
    print(f"  Best Model on Held-Out Test: {pipeline.best_model.upper()}")

    peak = max(forecast, key=lambda x: x["predicted_mw"])
    print(f"\nNext 24h Predicted Peak: {peak['predicted_mw']} MW at {peak['timestamp']}")
    print(f"Anomalies Flagged: {anomalies['total_anomalies']} ({anomalies['high_count']} high, {anomalies['low_count']} low)")


if __name__ == "__main__":
    main()
