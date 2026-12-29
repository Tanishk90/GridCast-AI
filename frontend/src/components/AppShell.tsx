"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { fetchHealth } from "@/lib/api";
import { Navbar } from "./Navbar";
import { CsvUploadModal } from "./CsvUploadModal";

interface DatasetContextValue {
  datasetVersion: number;
  dataSource: "demo" | "uploaded" | null;
  notifyDatasetUpdated: () => void;
  openUploadModal: () => void;
}

const DatasetContext = createContext<DatasetContextValue>({
  datasetVersion: 0,
  dataSource: null,
  notifyDatasetUpdated: () => {},
  openUploadModal: () => {},
});

export function useDatasetContext() {
  return useContext(DatasetContext);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [datasetVersion, setDatasetVersion] = useState(0);
  const [dataSource, setDataSource] = useState<"demo" | "uploaded" | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

  const refreshHealth = useCallback(async () => {
    try {
      const health = await fetchHealth();
      setDataSource(health.data_source);
    } catch {
      // Page-level fetches surface detailed backend downtime errors
    }
  }, []);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth, datasetVersion]);

  const notifyDatasetUpdated = useCallback(() => {
    setDatasetVersion((v) => v + 1);
  }, []);

  const openUploadModal = useCallback(() => {
    setUploadOpen(true);
  }, []);

  return (
    <DatasetContext.Provider
      value={{
        datasetVersion,
        dataSource,
        notifyDatasetUpdated,
        openUploadModal,
      }}
    >
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <Navbar dataSource={dataSource} onOpenUpload={openUploadModal} />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
          {children}
        </main>
        <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
          GridCast AI — Hourly Electricity Demand Forecasting • Next.js, Recharts, FastAPI &amp; XGBoost
        </footer>
      </div>

      <CsvUploadModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onDatasetUpdated={notifyDatasetUpdated}
        isDemoActive={dataSource !== "uploaded"}
      />
    </DatasetContext.Provider>
  );
}
