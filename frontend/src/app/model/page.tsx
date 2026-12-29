"use client";

import { useCallback, useEffect, useState } from "react";
import { Award, CheckCircle2, Cpu, GitBranch, Layers } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchModelPerformance } from "@/lib/api";
import type { ModelPerformanceResponse } from "@/lib/types";
import { formatFullDateTime, formatHourTick } from "@/lib/format";
import { useDatasetContext } from "@/components/AppShell";
import { SummaryCard } from "@/components/SummaryCard";
import { DashboardSkeleton, ErrorBanner } from "@/components/StateViews";

export default function ModelPerformancePage() {
  const { datasetVersion } = useDatasetContext();
  const [data, setData] = useState<ModelPerformanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchModelPerformance();
      setData(response);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics, datasetVersion]);

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  if (error && !data) {
    return <ErrorBanner error={error} onRetry={loadMetrics} />;
  }

  if (!data) return null;

  const xgbWon = data.best_model === "xgboost";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Model Performance &amp; Validation
          </h1>
          {data.is_demo && (
            <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
              Demo Data
            </span>
          )}
        </div>
        <p className="text-sm text-slate-600">{data.evaluation_note}</p>
      </div>

      {error ? <ErrorBanner error={error} onRetry={loadMetrics} /> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          title="XGBoost Test MAE"
          value={`${data.xgboost.test_mae.toFixed(2)} MW`}
          subtitle={`Validation MAE: ${data.xgboost.validation_mae.toFixed(2)} MW`}
          icon={<Cpu className="h-4 w-4" />}
          accent="teal"
        />
        <SummaryCard
          title="Baseline Test MAE"
          value={`${data.baseline.test_mae.toFixed(2)} MW`}
          subtitle={`Same-Hour-Yesterday (Val: ${data.baseline.validation_mae.toFixed(2)} MW)`}
          icon={<Layers className="h-4 w-4" />}
          accent="amber"
        />
        <SummaryCard
          title="XGBoost vs Baseline RMSE"
          value={`${data.xgboost.test_rmse.toFixed(2)} vs ${data.baseline.test_rmse.toFixed(2)} MW`}
          subtitle="Held-out 24h recursive test RMSE"
          icon={<GitBranch className="h-4 w-4" />}
          accent="slate"
        />
        <SummaryCard
          title="Held-Out Winner (RMSE)"
          value={xgbWon ? "XGBoost Regressor" : "Baseline (24h Lag)"}
          subtitle={
            xgbWon
              ? `Outperformed baseline by ${(data.baseline.test_rmse - data.xgboost.test_rmse).toFixed(2)} MW RMSE`
              : "Baseline outperformed XGBoost on this dataset (reported transparently)"
          }
          icon={<Award className="h-4 w-4" />}
          accent={xgbWon ? "emerald" : "amber"}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {data.splits.map((split) => (
          <div
            key={split.name}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                {split.name} Split
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800 tabular-nums">
                {split.pct}% ({split.rows} hrs)
              </span>
            </div>
            <div className="mt-3 space-y-1 text-xs text-slate-600 tabular-nums">
              <p>
                Start:{" "}
                <span className="font-medium text-slate-900">
                  {formatFullDateTime(split.start_timestamp)}
                </span>
              </p>
              <p>
                End:{" "}
                <span className="font-medium text-slate-900">
                  {formatFullDateTime(split.end_timestamp)}
                </span>
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-1 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Held-Out Test Set: Actual vs XGBoost vs Baseline
            </h2>
            <p className="text-xs text-slate-500">
              Chronological test predictions generated in leak-free 24-hour recursive blocks.
            </p>
          </div>
        </div>

        <div className="mt-5 h-[340px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data.test_predictions}
              margin={{ top: 12, right: 16, left: 4, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="timestamp"
                tickFormatter={formatHourTick}
                tick={{ fontSize: 11, fill: "#64748b" }}
                minTickGap={30}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748b" }}
                width={62}
                unit=" MW"
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0].payload as ModelPerformanceResponse["test_predictions"][number];
                  return (
                    <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg tabular-nums">
                      <p className="font-semibold text-slate-900">
                        {formatFullDateTime(row.timestamp)}
                      </p>
                      <p className="mt-1 text-slate-900">Actual: {row.actual_mw.toFixed(1)} MW</p>
                      <p className="text-teal-700">XGBoost: {row.xgboost_mw.toFixed(1)} MW</p>
                      <p className="text-amber-700">Baseline: {row.baseline_mw.toFixed(1)} MW</p>
                    </div>
                  );
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Line
                type="monotone"
                dataKey="actual_mw"
                name="Actual Demand (MW)"
                stroke="#0f172a"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="xgboost_mw"
                name="XGBoost Prediction (MW)"
                stroke="#0d9488"
                strokeWidth={2}
                strokeDasharray="5 3"
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="baseline_mw"
                name="Same-Hour-Yesterday Baseline (MW)"
                stroke="#d97706"
                strokeWidth={1.6}
                strokeDasharray="2 3"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h2 className="text-base font-semibold text-slate-900">
            XGBoost Feature Importances
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Relative contribution of causal calendar, lagged demand, and temperature features.
          </p>
          <div className="mt-4 h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.feature_importances}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: "#64748b" }}
                  tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={175}
                  tick={{ fontSize: 11, fill: "#334155" }}
                />
                <Tooltip
                  formatter={(value: number) => [`${(value * 100).toFixed(1)}%`, "Importance"]}
                />
                <Bar dataKey="importance" fill="#0d9488" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Validation vs Test Metrics Summary
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Both models are evaluated identically on the chronological splits.
            </p>

            <div className="mt-4 overflow-hidden rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Model</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Val MAE</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Val RMSE</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Test MAE</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Test RMSE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {[data.xgboost, data.baseline].map((m) => (
                    <tr key={m.model_name}>
                      <td className="px-4 py-3 font-medium text-slate-900">{m.model_name}</td>
                      <td className="px-4 py-3 text-right text-slate-700">
                        {m.validation_mae.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-700">
                        {m.validation_rmse.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {m.test_mae.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900">
                        {m.test_rmse.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-2">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <CheckCircle2 className="h-4 w-4 text-teal-600" />
              Leakage Prevention &amp; Weather Fallback
            </div>
            <p className="leading-relaxed">{data.weather_fallback_note}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
