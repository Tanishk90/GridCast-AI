"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Percent, ShieldCheck } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchAnomalies } from "@/lib/api";
import type { AnomaliesResponse } from "@/lib/types";
import { formatFullDateTime, formatHourTick } from "@/lib/format";
import { useDatasetContext } from "@/components/AppShell";
import { SummaryCard } from "@/components/SummaryCard";
import { DashboardSkeleton, EmptyState, ErrorBanner } from "@/components/StateViews";

type FilterType = "all" | "high" | "low";

export default function AnomaliesPage() {
  const { datasetVersion } = useDatasetContext();
  const [data, setData] = useState<AnomaliesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [filter, setFilter] = useState<FilterType>("all");

  const loadAnomalies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchAnomalies();
      setData(response);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnomalies();
  }, [loadAnomalies, datasetVersion]);

  const filteredAnomalies = useMemo(() => {
    if (!data) return [];
    if (filter === "all") return data.anomalies;
    return data.anomalies.filter((item) => item.direction === filter);
  }, [data, filter]);

  const chartSeries = useMemo(() => {
    return [...filteredAnomalies]
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
      .map((item) => ({
        timestamp: item.timestamp,
        deviationPct: item.deviation_pct,
        observedMw: item.observed_mw,
        direction: item.direction,
        expectedRange: `${item.expected_min_mw.toFixed(0)}–${item.expected_max_mw.toFixed(0)} MW`,
      }));
  }, [filteredAnomalies]);

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  if (error && !data) {
    return <ErrorBanner error={error} onRetry={loadAnomalies} />;
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Demand Anomaly Detection
            </h1>
            {data.is_demo && (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                Demo Data
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">{data.methodology}</p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-xs">
          {(
            [
              { id: "all", label: `All (${data.total_anomalies})` },
              { id: "high", label: `High Spikes (${data.high_count})` },
              { id: "low", label: `Low Drops (${data.low_count})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                filter === tab.id
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error ? <ErrorBanner error={error} onRetry={loadAnomalies} /> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          title="Flagged Readings"
          value={String(data.total_anomalies)}
          subtitle={`Out of ${data.total_hours.toLocaleString()} total hourly rows`}
          icon={<AlertTriangle className="h-4 w-4" />}
          accent="amber"
        />
        <SummaryCard
          title="High Load Spikes"
          value={String(data.high_count)}
          subtitle="Exceeded upper expected bound"
          icon={<ArrowUpRight className="h-4 w-4" />}
          accent="rose"
        />
        <SummaryCard
          title="Unexpected Drops"
          value={String(data.low_count)}
          subtitle="Fell below lower expected bound"
          icon={<ArrowDownRight className="h-4 w-4" />}
          accent="teal"
        />
        <SummaryCard
          title="Anomaly Rate"
          value={`${data.anomaly_rate_pct.toFixed(2)}%`}
          subtitle="Share of hours outside normal bounds"
          icon={<Percent className="h-4 w-4" />}
          accent="slate"
        />
      </div>

      {filteredAnomalies.length === 0 ? (
        <EmptyState
          title="No Anomalies Match This Filter"
          description="All observed readings in this view remained within their expected hour-of-day and weekday/weekend bands."
          action={
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <ShieldCheck className="h-4 w-4" />
              Grid readings appear normal
            </div>
          }
        />
      ) : (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <h2 className="text-base font-semibold text-slate-900">
              Deviation from Expected Demand (%)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Positive bars indicate unexpected load spikes; negative bars indicate abnormal drops.
            </p>
            <div className="mt-4 h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartSeries} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="timestamp"
                    tickFormatter={formatHourTick}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    unit="%"
                    width={52}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ReferenceLine y={0} stroke="#64748b" />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const row = payload[0].payload as (typeof chartSeries)[number];
                      return (
                        <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg">
                          <p className="font-semibold text-slate-900">
                            {formatFullDateTime(row.timestamp)}
                          </p>
                          <p className="mt-1 text-slate-700 tabular-nums">
                            Observed: <span className="font-semibold">{row.observedMw.toFixed(1)} MW</span>
                          </p>
                          <p className="text-slate-600 tabular-nums">
                            Expected: {row.expectedRange}
                          </p>
                          <p
                            className={`mt-1 font-semibold tabular-nums ${
                              row.direction === "high" ? "text-rose-700" : "text-teal-700"
                            }`}
                          >
                            Deviation: {row.deviationPct >= 0 ? "+" : ""}
                            {row.deviationPct.toFixed(1)}%
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="deviationPct" radius={[4, 4, 0, 0]} maxBarSize={42}>
                    {chartSeries.map((entry) => (
                      <Cell
                        key={entry.timestamp}
                        fill={entry.direction === "high" ? "#e11d48" : "#0d9488"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
              <h2 className="text-base font-semibold text-slate-900">Flagged Events</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 uppercase">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Timestamp</th>
                    <th className="px-5 py-3 font-semibold">Type</th>
                    <th className="px-5 py-3 font-semibold text-right">Observed</th>
                    <th className="px-5 py-3 font-semibold text-right">Expected Range</th>
                    <th className="px-5 py-3 font-semibold">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAnomalies.map((item) => (
                    <tr key={item.timestamp} className="hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-5 py-3 font-medium text-slate-900 tabular-nums">
                        {formatFullDateTime(item.timestamp)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            item.direction === "high"
                              ? "bg-rose-50 text-rose-800 border border-rose-200"
                              : "bg-teal-50 text-teal-800 border border-teal-200"
                          }`}
                        >
                          {item.direction === "high" ? "High Spike" : "Low Drop"} ({item.severity})
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-slate-900 tabular-nums">
                        {item.observed_mw.toFixed(1)} MW
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right text-slate-600 tabular-nums">
                        {item.expected_min_mw.toFixed(1)}–{item.expected_max_mw.toFixed(1)} MW
                      </td>
                      <td className="min-w-[280px] px-5 py-3 text-slate-700">{item.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
