"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowDown, ArrowUp, CalendarRange } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchHistory } from "@/lib/api";
import type { HistoryResponse } from "@/lib/types";
import { formatFullDateTime, formatHourTick, formatMw } from "@/lib/format";
import { useDatasetContext } from "@/components/AppShell";
import { SummaryCard } from "@/components/SummaryCard";
import { DashboardSkeleton, EmptyState, ErrorBanner } from "@/components/StateViews";

export default function HistoryPage() {
  const { datasetVersion } = useDatasetContext();
  const [data, setData] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [limit, setLimit] = useState<number>(168);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchHistory(limit === 0 ? undefined : limit);
      setData(response);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory, datasetVersion]);

  const recentRows = useMemo(() => {
    if (!data) return [];
    return [...data.records].reverse().slice(0, 72);
  }, [data]);

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  if (error && !data) {
    return <ErrorBanner error={error} onRetry={loadHistory} />;
  }

  if (!data) return null;

  if (data.records.length === 0) {
    return (
      <EmptyState
        title="No Historical Records Found"
        description="Upload a valid hourly CSV dataset or reset to the built-in synthetic demo dataset."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Historical Demand
            </h1>
            {data.is_demo && (
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                Demo Data
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Inspect hourly consumption trends and temperature measurements across{" "}
            <span className="font-medium text-slate-800">{data.dataset_name}</span>.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-xs">
          {[
            { value: 48, label: "48 Hours" },
            { value: 168, label: "7 Days" },
            { value: 720, label: "30 Days" },
            { value: 0, label: "All Data" },
          ].map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setLimit(option.value)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                limit === option.value
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error ? <ErrorBanner error={error} onRetry={loadHistory} /> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          title="Average Demand"
          value={formatMw(data.stats.mean_demand_mw)}
          subtitle="Mean load across full dataset"
          icon={<Activity className="h-4 w-4" />}
          accent="slate"
        />
        <SummaryCard
          title="Historical Peak"
          value={formatMw(data.stats.max_demand_mw)}
          subtitle="Maximum observed hourly load"
          icon={<ArrowUp className="h-4 w-4" />}
          accent="rose"
        />
        <SummaryCard
          title="Historical Minimum"
          value={formatMw(data.stats.min_demand_mw)}
          subtitle="Lowest observed hourly load"
          icon={<ArrowDown className="h-4 w-4" />}
          accent="teal"
        />
        <SummaryCard
          title="History Span"
          value={`${data.stats.total_hours.toLocaleString()} hrs`}
          subtitle={`${formatHourTick(data.stats.start_timestamp)} → ${formatHourTick(
            data.stats.end_timestamp
          )}`}
          icon={<CalendarRange className="h-4 w-4" />}
          accent="emerald"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-1 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Observed Load Profile (MW)
            </h2>
            <p className="text-xs text-slate-500">
              Showing {data.records.length.toLocaleString()} hourly observations
              {data.has_temperature ? " with ambient temperature (°C)" : ""}.
            </p>
          </div>
        </div>

        <div className="mt-5 h-[360px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.records} margin={{ top: 12, right: 16, left: 4, bottom: 8 }}>
              <defs>
                <linearGradient id="historyFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#1e293b" stopOpacity={0.18} />
                  <stop offset="95%" stopColor="#1e293b" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="timestamp"
                tickFormatter={formatHourTick}
                tick={{ fontSize: 11, fill: "#64748b" }}
                minTickGap={36}
                axisLine={{ stroke: "#cbd5e1" }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
                width={62}
                unit=" MW"
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const item = payload[0].payload as HistoryResponse["records"][number];
                  return (
                    <div className="rounded-xl border border-slate-200 bg-white/95 p-3 text-xs shadow-lg">
                      <p className="font-semibold text-slate-900">
                        {formatFullDateTime(item.timestamp)}
                      </p>
                      <p className="mt-1 font-semibold text-slate-800 tabular-nums">
                        Demand: {item.demand_mw.toFixed(1)} MW
                      </p>
                      {item.temperature_c !== null && (
                        <p className="mt-0.5 text-slate-600 tabular-nums">
                          Temperature: {item.temperature_c.toFixed(1)} °C
                        </p>
                      )}
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="demand_mw"
                name="Observed Demand (MW)"
                stroke="#1e293b"
                strokeWidth={2}
                fill="url(#historyFill)"
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
          <h2 className="text-base font-semibold text-slate-900">
            Recent Hourly Observations (Latest 72 Hours)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-5 py-3 font-semibold">Timestamp</th>
                <th className="px-5 py-3 font-semibold text-right">Observed Demand</th>
                <th className="px-5 py-3 font-semibold text-right">Temperature</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {recentRows.map((row) => (
                <tr key={row.timestamp} className="hover:bg-slate-50/80">
                  <td className="px-5 py-2.5 font-medium text-slate-900">
                    {formatFullDateTime(row.timestamp)}
                  </td>
                  <td className="px-5 py-2.5 text-right font-semibold text-slate-800">
                    {row.demand_mw.toFixed(2)} MW
                  </td>
                  <td className="px-5 py-2.5 text-right text-slate-600">
                    {row.temperature_c !== null ? `${row.temperature_c.toFixed(1)} °C` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
