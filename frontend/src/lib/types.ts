export interface HealthResponse {
  status: "ok";
  app_name: string;
  version: string;
  model_ready: boolean;
  data_source: "demo" | "uploaded";
  row_count: number;
  last_updated: string;
}

export interface HistoricalPoint {
  timestamp: string;
  demand_mw: number;
  temperature_c: number | null;
}

export interface ForecastPoint {
  timestamp: string;
  predicted_mw: number;
  baseline_mw: number;
  temperature_used_c: number | null;
  is_weather_fallback: boolean;
}

export interface ForecastResponse {
  latest_observed_mw: number;
  latest_timestamp: string;
  predicted_peak_mw: number;
  predicted_peak_hour: string;
  last_data_update: string;
  data_source: "demo" | "uploaded";
  is_demo: boolean;
  dataset_name: string;
  has_temperature: boolean;
  weather_fallback_active: boolean;
  weather_fallback_note: string;
  historical_tail: HistoricalPoint[];
  forecast: ForecastPoint[];
}

export interface HistoryStats {
  total_hours: number;
  mean_demand_mw: number;
  min_demand_mw: number;
  max_demand_mw: number;
  start_timestamp: string;
  end_timestamp: string;
}

export interface HistoryResponse {
  data_source: "demo" | "uploaded";
  is_demo: boolean;
  dataset_name: string;
  has_temperature: boolean;
  stats: HistoryStats;
  records: HistoricalPoint[];
}

export interface AnomalyRecord {
  timestamp: string;
  observed_mw: number;
  expected_min_mw: number;
  expected_max_mw: number;
  expected_mean_mw: number;
  z_score: number;
  deviation_pct: number;
  direction: "high" | "low";
  severity: "moderate" | "severe";
  reason: string;
}

export interface AnomaliesResponse {
  data_source: "demo" | "uploaded";
  is_demo: boolean;
  total_hours: number;
  total_anomalies: number;
  high_count: intOrNumber;
  low_count: intOrNumber;
  anomaly_rate_pct: number;
  methodology: string;
  anomalies: AnomalyRecord[];
}

type intOrNumber = number;

export interface SplitRange {
  name: string;
  rows: number;
  pct: number;
  start_timestamp: string;
  end_timestamp: string;
}

export interface ModelErrorMetrics {
  model_name: string;
  validation_mae: number;
  validation_rmse: number;
  test_mae: number;
  test_rmse: number;
}

export interface FeatureImportanceItem {
  feature: string;
  label: string;
  importance: number;
}

export interface TestPredictionPoint {
  timestamp: string;
  actual_mw: number;
  xgboost_mw: number;
  baseline_mw: number;
}

export interface ModelPerformanceResponse {
  data_source: "demo" | "uploaded";
  is_demo: boolean;
  dataset_name: string;
  has_temperature: boolean;
  weather_fallback_note: string;
  features_used: string[];
  splits: SplitRange[];
  baseline: ModelErrorMetrics;
  xgboost: ModelErrorMetrics;
  best_model: "xgboost" | "baseline";
  evaluation_note: string;
  feature_importances: FeatureImportanceItem[];
  test_predictions: TestPredictionPoint[];
}

export interface UploadResponse {
  message: string;
  dataset_name: string;
  data_source: "demo" | "uploaded";
  rows_loaded: number;
  has_temperature: boolean;
  start_timestamp: string;
  end_timestamp: string;
  anomalies_detected: number;
  test_mae_xgboost: number;
  test_mae_baseline: number;
}
