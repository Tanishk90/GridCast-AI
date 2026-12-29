"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, AlertTriangle, BarChart3, Database, Upload, Zap } from "lucide-react";

interface NavbarProps {
  dataSource: "demo" | "uploaded" | null;
  onOpenUpload: () => void;
}

const NAV_ITEMS = [
  { href: "/", label: "Forecast", icon: Activity },
  { href: "/history", label: "Historical Data", icon: Database },
  { href: "/anomalies", label: "Anomalies", icon: AlertTriangle },
  { href: "/model", label: "Model Performance", icon: BarChart3 },
];

export function Navbar({ dataSource, onOpenUpload }: NavbarProps) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-teal-400 shadow-xs">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900">
                  GridCast AI
                </span>
                {dataSource === "demo" && (
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    Demo Data
                  </span>
                )}
                {dataSource === "uploaded" && (
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Uploaded CSV
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">Electricity Demand Forecasting</p>
            </div>
          </Link>

          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-700 lg:hidden cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload CSV
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <nav className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0" aria-label="Primary">
            {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition ${
                    active
                      ? "bg-slate-900 text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </Link>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onOpenUpload}
            className="hidden items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-teal-700 lg:inline-flex cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload CSV
          </button>
        </div>
      </div>
    </header>
  );
}
