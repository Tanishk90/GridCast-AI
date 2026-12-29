import type {
  AnomaliesResponse,
  ForecastResponse,
  HealthResponse,
  HistoryResponse,
  ModelPerformanceResponse,
  UploadResponse,
} from "./types";

const configuredApiUrl =
  process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "") || "";
const isDevelopment = process.env.NODE_ENV === "development";

export const API_BASE_URL =
  configuredApiUrl || (isDevelopment ? "http://localhost:8000" : "");

export class ApiClientError extends Error {
  public readonly status?: number;
  public readonly details?: string[];
  public readonly isNetworkError: boolean;
  public readonly isConfigError: boolean;

  constructor(
    message: string,
    options?: {
      status?: number;
      details?: string[];
      isNetworkError?: boolean;
      isConfigError?: boolean;
    }
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = options?.status;
    this.details = options?.details;
    this.isNetworkError = options?.isNetworkError ?? false;
    this.isConfigError = options?.isConfigError ?? false;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiClientError(
      "Backend API URL is not configured. Set NEXT_PUBLIC_API_URL in your Vercel environment variables and redeploy the frontend.",
      { isNetworkError: true, isConfigError: true }
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
    });

    if (!response.ok) {
      let message = `Backend returned an error (HTTP ${response.status}).`;
      let details: string[] | undefined;

      try {
        const body = await response.json();
        if (typeof body?.detail === "string") {
          message = body.detail;
        } else if (body?.detail && typeof body.detail === "object") {
          message = body.detail.message || message;
          if (Array.isArray(body.detail.errors)) {
            details = body.detail.errors;
          }
        }
      } catch {
        // Ignore JSON parsing failure for non-JSON error responses
      }

      throw new ApiClientError(message, {
        status: response.status,
        details,
        isNetworkError: false,
      });
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }

    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiClientError(
        `Request to the GridCast AI backend (${API_BASE_URL}) timed out. The server may be starting up or overloaded.`,
        { isNetworkError: true }
      );
    }

    throw new ApiClientError(
      `Unable to connect to the GridCast AI backend at ${API_BASE_URL}. Ensure the FastAPI service is running and CORS allows this frontend origin.`,
      { isNetworkError: true }
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/health");
}

export async function fetchForecast(historyHours = 48): Promise<ForecastResponse> {
  return requestJson<ForecastResponse>(`/api/forecast?history_hours=${historyHours}`);
}

export async function fetchHistory(limit?: number): Promise<HistoryResponse> {
  const query = limit ? `?limit=${limit}` : "";
  return requestJson<HistoryResponse>(`/api/history${query}`);
}

export async function fetchAnomalies(): Promise<AnomaliesResponse> {
  return requestJson<AnomaliesResponse>("/api/anomalies");
}

export async function fetchModelPerformance(): Promise<ModelPerformanceResponse> {
  return requestJson<ModelPerformanceResponse>("/api/metrics");
}

export async function uploadDemandCsv(file: File): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append("file", file);

  return requestJson<UploadResponse>("/api/upload", {
    method: "POST",
    body: formData,
  });
}

export async function resetToDemoData(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/demo/reset", {
    method: "POST",
  });
}

export function getDemoCsvDownloadUrl(): string {
  return API_BASE_URL ? `${API_BASE_URL}/api/demo/csv` : "";
}
