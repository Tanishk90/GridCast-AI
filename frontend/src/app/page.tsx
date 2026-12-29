"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Clock,
  CloudSun,
  Flame,
  Info,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { fetchForecast } from "@/lib/api";
import type { ForecastResponse } from "@/lib/types";
import { formatFullDateTime, formatMw, formatShortDateTime } from "@/lib/format";
import { useDatasetContext } from "@/components/AppShell";
import { SummaryCard } from "@/components/SummaryCard";
import { ForecastChart } from "@/components/ForecastChart";
import { DashboardSkeleton, ErrorBanner } from "@/components/StateViews";

export default function ForecastPage() {
  const { datasetVersion, openUploadModal } = useDatasetContext();
  const [data, setData] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [historyHours, setHistoryHours] = useState<number>(48);

  const loadForecast = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchForecast(historyHours);
      setData(response);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [historyHours]);

  useEffect(() => {
    loadForecast();
  }, [loadForecast, datasetVersion]);

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  if (error && !data) {
    return <ErrorBanner error={error} onRetry={loadForecast} />;
  }

  if (!data) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              24-Hour Demand Forecast
            </h1>
            {data.is_demo && (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                Demo Data Active
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Active dataset: <span className="font-medium text-slate-800">{data.dataset_name}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700">
            <span>Context window:</span>
            <select
              value={historyHours}
              onChange={(e) => setHistoryHours(Number(e.target.value))}
              className="bg-transparent font-semibold text-slate-900 focus:outline-none cursor-pointer"
            >
              <option value={24}>Last 24h</option>
              <option value={48}>Last 48h</option>
              <option value={72}>Last 72h</option>
              <option value={168}>Last 7 days</option>
            </select>
          </label>

          <button
            type="button"
            onClick={loadForecast}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {error ? <ErrorBanner error={error} onRetry={loadForecast} /> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          title="Latest Observed Demand"
          value={formatMw(data.latest_observed_mw)}
          subtitle={`Recorded at ${formatShortDateTime(data.latest_timestamp)}`}
          icon={<Activity className="h-4 w-4" />}
          accent="slate"
        />
        <SummaryCard
          title="Predicted Peak Demand"
          value={formatMw(data.predicted_peak_mw)}
          subtitle="Highest forecasted hourly load (next 24h)"
          icon={<Flame className="h-4 w-4" />}
          accent="teal"
        />
        <SummaryCard
          title="Expected Peak Hour"
          value={formatShortDateTime(data.predicted_peak_hour)}
          subtitle="Peak load window in the next 24 hours"
          icon={<TrendingUp className="h-4 w-4" />}
          accent="amber"
        />
        <SummaryCard
          title="Last Data Update"
          value={formatShortDateTime(data.last_data_update)}
          subtitle={
            data.is_demo
              ? "Synthetic hourly demo dataset loaded"
              : "Trained on uploaded CSV dataset"
          }
          icon={<Clock className="h-4 w-4" />}
          accent="emerald"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700 shadow-xs">
          <CloudSun className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
          <div>
            <p className="font-semibold text-slate-900">
              Weather Handling:{" "}
              {data.weather_fallback_active
                ? "Historical Same-Hour Temperature Fallback"
                : "No Temperature Column in Dataset"}
            </p>
            <p className="mt-0.5 leading-relaxed text-slate-600">{data.weather_fallback_note}</p>
          </div>
        </div>

        <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700 shadow-xs">
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold text-slate-900">
                {data.is_demo ? "Working with Synthetic Demo Data" : "Custom Dataset Active"}
              </p>
              <p className="mt-0.5 leading-relaxed text-slate-600">
                {data.is_demo
                  ? "This dashboard ships with a reproducible 90-day hourly dataset so you can explore forecasts without API keys."
                  : "Predictions are generated directly from your uploaded CSV history."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openUploadModal}
            className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-teal-700 transition hover:bg-teal-50 cursor-pointer"
          >
            {data.is_demo ? "Upload CSV" : "Replace CSV"}
          </button>
        </div>
      </div>

      <ForecastChart
        historicalTail={data.historical_tail}
        forecast={data.forecast}
        predictedPeakHour={data.predicted_peak_hour}
        predictedPeakMw={data.predicted_peak_mw}
        latestTimestamp={data.latest_timestamp}
      />

      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
          <h2 className="text-base font-semibold text-slate-900">
            Next 24 Hours Forecast Breakdown
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Hourly comparison between the XGBoost forecast and the Same-Hour-Yesterday baseline.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-5 py-3 font-semibold">Target Hour</th>
                <th className="px-5 py-3 font-semibold text-right">XGBoost Forecast</th>
                <th className="px-5 py-3 font-semibold text-right">Same-Hour Baseline</th>
                <th className="px-5 py-3 font-semibold text-right">Difference</th>
                <th className="px-5 py-3 font-semibold text-right">Temperature Input</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {data.forecast.map((row) => {
                const isPeak = row.timestamp === data.predicted_peak_hour;
                const diff = row.predicted_mw - row.baseline_mw;
                return (
                  <tr
                    key={row.timestamp}
                    className={isPeak ? "bg-teal-50/60" : "hover:bg-slate-50/80"}
                  >
                    <td className="px-5 py-3 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>{formatFullDateTime(row.timestamp)}</span>
                        {isPeak && (
                          <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                            Peak Hour
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right font-semibold text-teal-800">
                      {row.predicted_mw.toFixed(1)} MW
                    </td>
                    <td className="px-5 py-3 text-right text-slate-600">
                      {row.baseline_mw.toFixed(1)} MW
                    </td>
                    <td
                      className={`px-5 py-3 text-right font-medium ${
                        diff >= 0 ? "text-emerald-700" : "text-amber-700"
                      }`}
                    >
                      {diff >= 0 ? "+" : ""}
                      {diff.toFixed(1)} MW
                    </td>
                    <td className="px-5 py-3 text-right text-slate-600">
                      {row.temperature_used_c !== null ? (
                        <span>
                          {row.temperature_used_c.toFixed(1)} °C{" "}
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                            Fallback
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400">N/A</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
