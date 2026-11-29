import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import Sidebar from "./components/Sidebar.jsx";
import OverviewPage from "./pages/OverviewPage.jsx";
import AnalyzerPage from "./pages/AnalyzerPage.jsx";
import TimelinePage from "./pages/TimelinePage.jsx";
import MetricsPage from "./pages/MetricsPage.jsx";
import DataFeedPage from "./pages/DataFeedPage.jsx";

export default function App() {
  const [activePage, setActivePage] = useState("overview");
  const [dashboard, setDashboard] = useState(null);
  const [selectedRegion, setSelectedRegion] = useState("Central Delhi");
  const [threshold, setThreshold] = useState(0.5);
  const [error, setError] = useState("");

  const fetchDashboard = useCallback(async (th = threshold) => {
    try {
      const res = await fetch(`/api/dashboard?threshold=${th}`);
      if (!res.ok) throw new Error(`API error: ${res.status}`);
      const data = await res.json();
      setDashboard(data);
      setError("");
    } catch {
      setError("Could not reach FastAPI backend on port 8000. Start uvicorn first.");
    }
  }, [threshold]);

  useEffect(() => {
    fetchDashboard(threshold);
  }, [fetchDashboard, threshold]);

  const handleReset = async () => {
    await fetch("/api/reset", { method: "POST" });
    await fetchDashboard(threshold);
  };

  const regions = (dashboard?.regional_forecasts || []).map((r) => r.region);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        postCount={dashboard?.extractions?.length ?? 0}
        onReset={handleReset}
      />

      <main className="flex-1 p-6 lg:p-8 overflow-y-auto space-y-6">
        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {activePage === "overview" && (
          <OverviewPage
            dashboard={dashboard}
            selectedRegion={selectedRegion}
            onSelectRegion={setSelectedRegion}
            onOpenTimeline={() => setActivePage("timeline")}
          />
        )}

        {activePage === "analyzer" && (
          <AnalyzerPage
            regions={regions}
            onAnalyzed={async (resolved) => {
              if (resolved && resolved !== "UNKNOWN") setSelectedRegion(resolved);
              await fetchDashboard(threshold);
            }}
            onGoToTimeline={() => setActivePage("timeline")}
          />
        )}

        {activePage === "timeline" && (
          <TimelinePage
            dashboard={dashboard}
            selectedRegion={selectedRegion}
            onSelectRegion={setSelectedRegion}
          />
        )}

        {activePage === "metrics" && (
          <MetricsPage
            dashboard={dashboard}
            threshold={threshold}
            onThresholdChange={setThreshold}
          />
        )}

        {activePage === "feed" && <DataFeedPage dashboard={dashboard} />}
      </main>
    </div>
  );
}
