import type { ReactNode } from "react";

interface SummaryCardProps {
  title: string;
  value: string;
  subtitle: string;
  icon: ReactNode;
  accent?: "teal" | "amber" | "slate" | "emerald" | "rose";
}

const ACCENT_CLASSES: Record<NonNullable<SummaryCardProps["accent"]>, string> = {
  teal: "bg-teal-50 text-teal-700 border-teal-100",
  amber: "bg-amber-50 text-amber-700 border-amber-100",
  slate: "bg-slate-100 text-slate-700 border-slate-200",
  emerald: "bg-emerald-50 text-emerald-700 border-emerald-100",
  rose: "bg-rose-50 text-rose-700 border-rose-100",
};

export function SummaryCard({
  title,
  value,
  subtitle,
  icon,
  accent = "slate",
}: SummaryCardProps) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          {title}
        </span>
        <span className={`rounded-lg border p-2 ${ACCENT_CLASSES[accent]}`}>{icon}</span>
      </div>
      <div className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
        {value}
      </div>
      <p className="mt-1.5 text-xs text-slate-600">{subtitle}</p>
    </div>
  );
}
