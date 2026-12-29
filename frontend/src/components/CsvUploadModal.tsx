"use client";

import { useState, useRef } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Upload,
  X,
  AlertCircle,
} from "lucide-react";
import {
  ApiClientError,
  getDemoCsvDownloadUrl,
  resetToDemoData,
  uploadDemandCsv,
} from "@/lib/api";
import type { UploadResponse } from "@/lib/types";

interface CsvUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDatasetUpdated: () => void;
  isDemoActive: boolean;
}

export function CsvUploadModal({
  isOpen,
  onClose,
  onDatasetUpdated,
  isDemoActive,
}: CsvUploadModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);
  const [successInfo, setSuccessInfo] = useState<UploadResponse | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg("Please select a CSV file before uploading.");
      setErrorDetails([]);
      return;
    }

    setIsUploading(true);
    setErrorMsg(null);
    setErrorDetails([]);
    setSuccessInfo(null);

    try {
      const result = await uploadDemandCsv(selectedFile);
      setSuccessInfo(result);
      onDatasetUpdated();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
        setErrorDetails(err.details ?? []);
      } else {
        setErrorMsg("Failed to upload CSV. Please check the file and backend connection.");
      }
    } finally {
      setIsUploading(false);
    }
  }

  async function handleResetDemo() {
    setIsResetting(true);
    setErrorMsg(null);
    setErrorDetails([]);
    setSuccessInfo(null);

    try {
      await resetToDemoData();
      setSelectedFile(null);
      onDatasetUpdated();
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Could not reset to demo dataset.");
      }
    } finally {
      setIsResetting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="upload-modal-title" className="text-lg font-semibold text-slate-900">
              Upload Electricity Demand CSV
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Retrain XGBoost, evaluate against the Same-Hour-Yesterday baseline, and refresh anomaly detection.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Close upload dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-900">Required CSV Format</span>
            {getDemoCsvDownloadUrl() ? (
              <a
                href={getDemoCsvDownloadUrl()}
                download="gridcast_demo_demand.csv"
                className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-800 hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                Download Sample CSV
              </a>
            ) : (
              <span className="text-slate-400">Sample CSV unavailable (backend URL not set)</span>
            )}
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>
              Columns: <code className="font-mono text-slate-900">timestamp</code>,{" "}
              <code className="font-mono text-slate-900">demand_mw</code>, and optional{" "}
              <code className="font-mono text-slate-900">temperature_c</code>
            </li>
            <li>Continuous 1-hour intervals, no duplicate timestamps, at least 168 rows (7 days)</li>
            <li>Plain numeric units in MW and °C (no text suffixes like &quot;450 MW&quot;)</li>
          </ul>
        </div>

        <form onSubmit={handleUpload} className="mt-4 space-y-4">
          <div
            onClick={() => fileInputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 px-4 py-6 text-center transition hover:border-teal-500 hover:bg-teal-50/30"
          >
            <FileSpreadsheet className="h-8 w-8 text-teal-600" />
            <p className="mt-2 text-sm font-medium text-slate-800">
              {selectedFile ? selectedFile.name : "Click to select a .csv file"}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {selectedFile
                ? `${(selectedFile.size / 1024).toFixed(1)} KB ready to validate`
                : "Hourly demand CSV up to several MB"}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setSelectedFile(file);
                setErrorMsg(null);
                setErrorDetails([]);
                setSuccessInfo(null);
              }}
            />
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <div>
                  <p className="font-semibold">{errorMsg}</p>
                  {errorDetails.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-1 pl-4">
                      {errorDetails.map((detail, idx) => (
                        <li key={idx}>{detail}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {successInfo && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold">{successInfo.message}</p>
                  <p className="mt-1 text-emerald-800">
                    Loaded {successInfo.rows_loaded.toLocaleString()} hours • Temperature:{" "}
                    {successInfo.has_temperature ? "Included" : "Not provided"} • Anomalies:{" "}
                    {successInfo.anomalies_detected} • Test MAE (XGBoost vs Baseline):{" "}
                    {successInfo.test_mae_xgboost} vs {successInfo.test_mae_baseline} MW
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {!isDemoActive ? (
              <button
                type="button"
                onClick={handleResetDemo}
                disabled={isResetting || isUploading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {isResetting ? "Resetting..." : "Reset to Demo Data"}
              </button>
            ) : (
              <span className="text-xs text-slate-500">Currently using built-in Demo Data</span>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={isUploading || !selectedFile}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                {isUploading ? "Validating & Training..." : "Upload & Forecast"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
