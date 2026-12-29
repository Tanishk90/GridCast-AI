"use client";

import { useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ForecastPoint, HistoricalPoint } from "@/lib/types";
import { formatHourTick, formatShortDateTime } from "@/lib/format";

type ViewMode = "overlay" | "forecast" | "historical";

interface ForecastChartProps {
  historicalTail: HistoricalPoint[];
  forecast: ForecastPoint[];
  predictedPeakHour: string;
  predictedPeakMw: number;
  latestTimestamp: string;
}

interface ChartDatum {
  timestamp: string;
  label: string;
  actualMw: number | null;
  predictedMw: number | null;
  baselineMw: number | null;
  temperatureC: number | null;
  isWeatherFallback: boolean;
}

export function ForecastChart({
  historicalTail,
  forecast,
  predictedPeakHour,
  predictedPeakMw,
  latestTimestamp,
}: ForecastChartProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("overlay");
  const [showBaseline, setShowBaseline] = useState(true);

  const chartData = useMemo<ChartDatum[]>(() => {
    const historyPoints: ChartDatum[] = historicalTail.map((point, index) => {
      const isLastObserved = index === historicalTail.length - 1;
      return {
        timestamp: point.timestamp,
        label: formatHourTick(point.timestamp),
        actualMw: point.demand_mw,
        // Connect the forecast line smoothly from the last observed point in overlay mode
        predictedMw: viewMode === "overlay" && isLastObserved ? point.demand_mw : null,
        baselineMw: null,
        temperatureC: point.temperature_c,
        isWeatherFallback: false,
      };
    });

    const forecastPoints: ChartDatum[] = forecast.map((point) => ({
      timestamp: point.timestamp,
      label: formatHourTick(point.timestamp),
      actualMw: null,
      predictedMw: point.predicted_mw,
      baselineMw: point.baseline_mw,
      temperatureC: point.temperature_used_c,
      isWeatherFallback: point.is_weather_fallback,
    }));

    if (viewMode === "historical") return historyPoints;
    if (viewMode === "forecast") return forecastPoints;
    return [...historyPoints, ...forecastPoints];
  }, [historicalTail, forecast, viewMode]);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Hourly Electricity Demand (MW)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Solid slate line shows actual observed demand; dashed teal line shows the next 24-hour XGBoost prediction.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
            role="group"
            aria-label="Chart view mode"
          >
            {(
              [
                { id: "overlay", label: "History + Forecast" },
                { id: "forecast", label: "Next 24h Forecast" },
                { id: "historical", label: "Historical Only" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewMode(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  viewMode === tab.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {viewMode !== "historical" && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={showBaseline}
                onChange={(e) => setShowBaseline(e.target.checked)}
                className="h-3.5 w-3.5 accent-amber-600"
              />
              Show Baseline (Same Hour Yesterday)
            </label>
          )}
        </div>
      </div>

      <div className="mt-5 h-[370px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 14, right: 16, left: 4, bottom: 8 }}>
            <defs>
              <linearGradient id="forecastArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#0d9488" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="timestamp"
              tickFormatter={formatHourTick}
              tick={{ fontSize: 11, fill: "#64748b" }}
              minTickGap={28}
              axisLine={{ stroke: "#cbd5e1" }}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: "#64748b" }}
              axisLine={false}
              tickLine={false}
              width={62}
              tickFormatter={(val: number) => `${val}`}
              unit=" MW"
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const row = payload[0].payload as ChartDatum;
                return (
                  <div className="rounded-xl border border-slate-200 bg-white/95 p-3 text-xs shadow-lg backdrop-blur-xs">
                    <p className="font-semibold text-slate-900">
                      {formatShortDateTime(row.timestamp)}
                    </p>
                    <div className="mt-2 space-y-1 tabular-nums">
                      {row.actualMw !== null && (
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-slate-600">Actual Observed:</span>
                          <span className="font-semibold text-slate-900">
                            {row.actualMw.toFixed(1)} MW
                          </span>
                        </div>
                      )}
                      {row.predictedMw !== null && (
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-teal-700">XGBoost Forecast:</span>
                          <span className="font-semibold text-teal-800">
                            {row.predictedMw.toFixed(1)} MW
                          </span>
                        </div>
                      )}
                      {showBaseline && row.baselineMw !== null && (
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-amber-700">Same Hour Yesterday:</span>
                          <span className="font-semibold text-amber-800">
                            {row.baselineMw.toFixed(1)} MW
                          </span>
                        </div>
                      )}
                      {row.temperatureC !== null && (
                        <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-1 text-slate-500">
                          <span>
                            Temperature{row.isWeatherFallback ? " (Fallback)" : ""}:
                          </span>
                          <span className="font-medium text-slate-700">
                            {row.temperatureC.toFixed(1)} °C
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
              iconType="line"
            />

            {viewMode === "overlay" && (
              <ReferenceLine
                x={latestTimestamp}
                stroke="#64748b"
                strokeDasharray="4 4"
                label={{
                  value: "Forecast Origin",
                  position: "top",
                  fill: "#475569",
                  fontSize: 11,
                }}
              />
            )}

            {viewMode !== "forecast" && (
              <Line
                type="monotone"
                dataKey="actualMw"
                name="Actual Observed Demand (MW)"
                stroke="#1e293b"
                strokeWidth={2.2}
                dot={false}
                connectNulls={false}
              />
            )}

            {viewMode !== "historical" && (
              <Area
                type="monotone"
                dataKey="predictedMw"
                name="XGBoost 24h Forecast (MW)"
                stroke="#0d9488"
                strokeWidth={2.5}
                strokeDasharray="6 4"
                fill="url(#forecastArea)"
                dot={{ r: 2.5, fill: "#0d9488", strokeWidth: 0 }}
                activeDot={{ r: 5, fill: "#0f766e" }}
                connectNulls={false}
              />
            )}

            {viewMode !== "historical" && showBaseline && (
              <Line
                type="monotone"
                dataKey="baselineMw"
                name="Baseline: Same Hour Yesterday (MW)"
                stroke="#d97706"
                strokeWidth={1.8}
                strokeDasharray="2 3"
                dot={false}
                connectNulls={false}
              />
            )}

            {viewMode !== "historical" && (
              <ReferenceDot
                x={predictedPeakHour}
                y={predictedPeakMw}
                r={6}
                fill="#0f766e"
                stroke="#ffffff"
                strokeWidth={2}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
