"use client";

import { AlertTriangle, RefreshCw, ServerOff, Inbox } from "lucide-react";
import { API_BASE_URL, ApiClientError } from "@/lib/api";

export function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading dashboard data">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="h-3.5 w-28 rounded bg-slate-200" />
            <div className="mt-4 h-7 w-36 rounded bg-slate-200" />
            <div className="mt-3 h-3 w-24 rounded bg-slate-100" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="h-5 w-52 rounded bg-slate-200" />
        <div className="mt-2 h-3.5 w-80 rounded bg-slate-100" />
        <div className="mt-6 h-80 w-full rounded-lg bg-slate-100" />
      </div>
    </div>
  );
}

interface ErrorBannerProps {
  error: unknown;
  onRetry?: () => void;
}

export function ErrorBanner({ error, onRetry }: ErrorBannerProps) {
  const isApiError = error instanceof ApiClientError;
  const isNetwork = isApiError ? error.isNetworkError : false;
  const isConfig = isApiError ? error.isConfigError : false;
  const isLocalBackend =
    API_BASE_URL.includes("localhost") || API_BASE_URL.includes("127.0.0.1");
  const message =
    error instanceof Error
      ? error.message
      : "An unexpected error occurred while loading grid data.";
  const details = isApiError ? error.details : undefined;

  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-200 bg-rose-50/80 p-6 text-rose-950 shadow-xs"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-3">
          <div className="mt-0.5 rounded-lg bg-rose-100 p-2 text-rose-700">
            {isNetwork ? <ServerOff className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
          </div>
          <div>
            <h2 className="text-base font-semibold">
              {isConfig
                ? "Backend URL Not Configured"
                : isNetwork
                  ? "Backend Service Unavailable"
                  : "Unable to Load Data"}
            </h2>
            <p className="mt-1 text-sm text-rose-800">{message}</p>

            {details && details.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-rose-800">
                {details.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            )}

            {isNetwork && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-white/80 p-3 text-xs text-slate-700">
                <p className="font-medium text-slate-900">Quick troubleshooting:</p>
                {isConfig ? (
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    <li>
                      Set{" "}
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                        NEXT_PUBLIC_API_URL
                      </code>{" "}
                      in Vercel Project Settings to your public Render backend URL.
                    </li>
                    <li>Redeploy the Vercel frontend after saving the environment variable.</li>
                  </ul>
                ) : isLocalBackend ? (
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    <li>
                      Start the FastAPI backend locally:{" "}
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                        uvicorn app.main:app --reload --port 8000
                      </code>
                    </li>
                    <li>
                      Confirm{" "}
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                        NEXT_PUBLIC_API_URL
                      </code>{" "}
                      points to{" "}
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                        {API_BASE_URL}
                      </code>
                    </li>
                  </ul>
                ) : (
                  <ul className="mt-1 list-disc space-y-1 pl-4">
                    <li>
                      Verify the FastAPI service at{" "}
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                        {API_BASE_URL}/health
                      </code>{" "}
                      is live (Render free instances may take up to 30–50s on cold start).
                    </li>
                    <li>
                      Confirm{" "}
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                        ALLOWED_ORIGINS
                      </code>{" "}
                      on Render includes this frontend origin.
                    </li>
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>

        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-800 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            Retry
          </button>
        )}
      </div>
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
      <div className="rounded-full bg-slate-100 p-3 text-slate-500">
        <Inbox className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-600">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
