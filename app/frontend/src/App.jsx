import React, { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

const RISK_STYLES = {
  CRITICAL: "bg-red-500/20 text-red-300 border-red-500/40",
  HIGH: "bg-orange-500/20 text-orange-300 border-orange-500/40",
  MODERATE: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  LOW: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
};

const STAGE_STYLES = {
  GRIEVANCE: "bg-sky-500/20 text-sky-300 border-sky-500/40",
  MOBILIZATION: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  ASSEMBLY: "bg-orange-500/20 text-orange-300 border-orange-500/40",
  ESCALATION: "bg-red-500/20 text-red-300 border-red-500/40",
};

const PRESET_POSTS = [
  {
    label: "Mobilization Call",
    text: "Metro Workers Union calls to march tomorrow 8 AM outside Jantar Mantar against the fare hike! Thousands expected #GeneralStrike",
    region_hint: "Central Delhi",
  },
  {
    label: "Escalation Report",
    text: "Clashes reported near Dadar as police fired tear gas on demonstrators blocking the highway. Urgent!",
    region_hint: "Mumbai",
  },
  {
    label: "Grievance Signal",
    text: "The sudden water tariff hike is completely unfair and unacceptable. Residents in Bengaluru are fed up.",
    region_hint: "Bengaluru",
  },
];

export default function App() {
  const [dashboard, setDashboard] = useState(null);
  const [selectedRegion, setSelectedRegion] = useState("Central Delhi");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Live Analyzer state
  const [postText, setPostText] = useState("");
  const [regionHint, setRegionHint] = useState("");
  const [addToStream, setAddToStream] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [latestExtraction, setLatestExtraction] = useState(null);

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/dashboard");
      if (!res.ok) throw new Error(`API error: ${res.status}`);
      const data = await res.json();
      setDashboard(data);
      setError("");
    } catch (err) {
      setError("Could not reach FastAPI backend on port 8000. Start uvicorn first.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!postText.trim()) return;
    setAnalyzing(true);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: postText,
          region_hint: regionHint || null,
          add_to_stream: addToStream,
        }),
      });
      const data = await res.json();
      setLatestExtraction(data.extraction);
      if (data.extraction?.resolved_region && data.extraction.resolved_region !== "UNKNOWN") {
        setSelectedRegion(data.extraction.resolved_region);
      }
      await fetchDashboard();
    } finally {
      setAnalyzing(false);
    }
  };

  const handleReset = async () => {
    await fetch("/api/reset", { method: "POST" });
    setLatestExtraction(null);
    await fetchDashboard();
  };

  const activeRegionData =
    dashboard?.regional_forecasts?.find((r) => r.region === selectedRegion) ||
    dashboard?.regional_forecasts?.[0];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-500/20 border border-indigo-500/30 text-indigo-300">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">UnrestChain</h1>
              <p className="text-xs text-slate-400">
                Lifecycle-Aware Civil Unrest Extraction &amp; Early Warning System
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-slate-800 border border-slate-700 text-slate-300">
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              {dashboard ? `${dashboard.extractions.length} Posts Monitored` : "Connecting..."}
            </span>
            <button
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reset Stream
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6 space-y-6">
        {error && (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {/* Regional Risk Overview */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Regional Risk Forecast (Stage 2)
            </h2>
            <span className="text-xs text-slate-500">Click a region to inspect its event chain</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {dashboard?.regional_forecasts?.map((r) => {
              const isSelected = r.region === selectedRegion;
              return (
                <button
                  key={r.region}
                  onClick={() => setSelectedRegion(r.region)}
                  className={`text-left p-4 rounded-xl border transition ${
                    isSelected
                      ? "bg-slate-900 border-indigo-500 ring-1 ring-indigo-500/40"
                      : "bg-slate-900/60 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-semibold flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-indigo-400" />
                      {r.region}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                        RISK_STYLES[r.risk_level] || RISK_STYLES.LOW
                      }`}
                    >
                      {r.risk_level}
                    </span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div>
                      <div className="flex justify-between text-slate-400 mb-1">
                        <span>Emergence</span>
                        <span className="text-slate-200 font-medium">
                          {(r.emergence_prob * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-indigo-500 rounded-full"
                          style={{ width: `${Math.min(100, r.emergence_prob * 100)}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-400 mb-1">
                        <span>Escalation</span>
                        <span className="text-slate-200 font-medium">
                          {(r.escalation_prob * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-rose-500 rounded-full"
                          style={{ width: `${Math.min(100, r.escalation_prob * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Live Post Analyzer + Selected Region Event Chain */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Live Stage-1 Analyzer */}
          <div className="lg:col-span-5 bg-slate-900/70 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                Live Post Analyzer (Stage 1)
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {PRESET_POSTS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setPostText(p.text);
                    setRegionHint(p.region_hint);
                  }}
                  className="text-xs px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 transition"
                >
                  + {p.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleAnalyze} className="space-y-3">
              <textarea
                rows={3}
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                placeholder="Paste a social media post (e.g., protest call, grievance, clash report)..."
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
              />
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={regionHint}
                  onChange={(e) => setRegionHint(e.target.value)}
                  className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
                >
                  <option value="">Auto-detect Region</option>
                  {dashboard?.regional_forecasts?.map((r) => (
                    <option key={r.region} value={r.region}>
                      {r.region}
                    </option>
                  ))}
                </select>

                <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addToStream}
                    onChange={(e) => setAddToStream(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950"
                  />
                  Update Regional Forecast
                </label>

                <button
                  type="submit"
                  disabled={analyzing || !postText.trim()}
                  className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  {analyzing ? "Extracting..." : "Extract & Forecast"}
                </button>
              </div>
            </form>

            {latestExtraction && (
              <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">
                    Resolved Region:{" "}
                    <strong className="text-indigo-300">{latestExtraction.resolved_region}</strong>
                  </span>
                  <span className="text-slate-500">{latestExtraction.events.length} event(s)</span>
                </div>
                {latestExtraction.events.length === 0 ? (
                  <p className="text-xs text-slate-500">No civil unrest triggers detected.</p>
                ) : (
                  latestExtraction.events.map((ev, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-md bg-slate-900 border border-slate-800 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${
                            STAGE_STYLES[ev.lifecycle_stage]
                          }`}
                        >
                          {ev.lifecycle_stage}
                        </span>
                        <span className="text-slate-400">
                          Trigger: <code className="text-slate-200">{ev.trigger}</code> (
                          {(ev.confidence * 100).toFixed(0)}%)
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-400 pt-1">
                        <span>Actor: {ev.arguments.actor_organizer || "—"}</span>
                        <span>Location: {ev.arguments.location || "—"}</span>
                        <span>Time: {ev.arguments.time || "—"}</span>
                        <span>Scale: {ev.arguments.scale || "—"}</span>
                        <span className="col-span-2">Target: {ev.arguments.target || "—"}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Selected Region Event-Chain Timeline */}
          <div className="lg:col-span-7 bg-slate-900/70 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-400" />
                Event-Chain Timeline — {activeRegionData?.region || selectedRegion}
              </h2>
              {activeRegionData && (
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                    RISK_STYLES[activeRegionData.risk_level]
                  }`}
                >
                  {activeRegionData.risk_level}
                </span>
              )}
            </div>

            {activeRegionData && (
              <p className="text-xs text-slate-300 bg-slate-950 border border-slate-800 rounded-lg p-3">
                {activeRegionData.rationale}
              </p>
            )}

            {!activeRegionData || activeRegionData.timeline.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No unrest event windows recorded for {selectedRegion} yet.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {activeRegionData.timeline.map((win) => (
                  <div
                    key={win.window_start}
                    className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="text-slate-400 font-mono">
                      {new Date(win.window_start).toLocaleString()}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300">
                        Griev: {win.grievance}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300">
                        Mob: {win.mobilization}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-orange-500/15 text-orange-300">
                        Assem: {win.assembly}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-red-500/15 text-red-300">
                        Esc: {win.escalation}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Lead-Time Metrics + Extracted Feed */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-slate-900/70 border border-slate-800 rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-wider text-slate-400">
              Lead-Time Evaluation (ACLED Ground Truth)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2">Horizon</th>
                    <th className="py-2">Precision</th>
                    <th className="py-2">Recall</th>
                    <th className="py-2">F1</th>
                    <th className="py-2">PR-AUC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {dashboard?.lead_time_metrics?.map((m) => (
                    <tr key={m.horizon_hours}>
                      <td className="py-2 font-medium text-indigo-300">t - {m.horizon_hours}h</td>
                      <td className="py-2">{m.precision.toFixed(2)}</td>
                      <td className="py-2">{m.recall.toFixed(2)}</td>
                      <td className="py-2">{m.f1.toFixed(2)}</td>
                      <td className="py-2 font-semibold text-emerald-300">{m.pr_auc.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="font-semibold text-xs uppercase tracking-wider text-slate-400 pt-2">
              Ground-Truth ACLED Events
            </h3>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {dashboard?.ground_truth?.map((gt) => (
                <div
                  key={gt.event_id}
                  className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-medium text-slate-200">
                      {gt.region} — {gt.event_type} ({gt.sub_event_type})
                    </div>
                    <div className="text-slate-400">{gt.notes}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 bg-slate-900/70 border border-slate-800 rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-wider text-slate-400">
              Recent Stage-1 Extracted Posts
            </h2>
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {loading && !dashboard ? (
                <p className="text-sm text-slate-500">Loading pipeline data...</p>
              ) : (
                dashboard?.extractions?.map((item) => (
                  <div
                    key={item.post_id}
                    className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs space-y-2"
                  >
                    <div className="flex items-center justify-between text-slate-400">
                      <span className="font-mono">{item.post_id}</span>
                      <span>
                        {item.resolved_region} • {new Date(item.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-slate-200">{item.cleaned_text}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {item.events.length === 0 ? (
                        <span className="text-[11px] text-slate-500">No unrest triggers</span>
                      ) : (
                        item.events.map((ev, i) => (
                          <span
                            key={i}
                            className={`px-2 py-0.5 rounded border text-[11px] ${
                              STAGE_STYLES[ev.lifecycle_stage]
                            }`}
                          >
                            {ev.lifecycle_stage}: {ev.trigger}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
