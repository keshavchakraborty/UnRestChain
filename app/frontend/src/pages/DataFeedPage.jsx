import React, { useState } from "react";
import { CheckCircle2, Search } from "lucide-react";

const STAGE_STYLES = {
  GRIEVANCE: "bg-sky-500/20 text-sky-300 border-sky-500/40",
  MOBILIZATION: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  ASSEMBLY: "bg-orange-500/20 text-orange-300 border-orange-500/40",
  ESCALATION: "bg-red-500/20 text-red-300 border-red-500/40",
};

export default function DataFeedPage({ dashboard }) {
  const [query, setQuery] = useState("");
  const [regionFilter, setRegionFilter] = useState("ALL");
  const [stageFilter, setStageFilter] = useState("ALL");

  const extractions = dashboard?.extractions || [];
  const regions = (dashboard?.regional_forecasts || []).map((r) => r.region);

  const filtered = extractions.filter((item) => {
    const matchesQuery =
      !query.trim() || item.cleaned_text.toLowerCase().includes(query.toLowerCase());
    const matchesRegion =
      regionFilter === "ALL" || item.resolved_region === regionFilter;
    const matchesStage =
      stageFilter === "ALL" ||
      item.events.some((ev) => ev.lifecycle_stage === stageFilter);
    return matchesQuery && matchesRegion && matchesStage;
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Social Media Stream &amp; ACLED Ground Truth</h2>
        <p className="text-xs text-slate-400 mt-1">
          Filter extracted posts by region or lifecycle stage and compare against verified ACLED events.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 bg-slate-900/70 border border-slate-800 rounded-2xl p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search normalized post text..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <select
          value={regionFilter}
          onChange={(e) => setRegionFilter(e.target.value)}
          className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
        >
          <option value="ALL">All Regions</option>
          {regions.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <select
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
        >
          <option value="ALL">All Lifecycle Stages</option>
          <option value="GRIEVANCE">GRIEVANCE</option>
          <option value="MOBILIZATION">MOBILIZATION</option>
          <option value="ASSEMBLY">ASSEMBLY</option>
          <option value="ESCALATION">ESCALATION</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Extracted Posts */}
        <div className="lg:col-span-7 bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">
            Extracted Social Media Posts ({filtered.length})
          </h3>
          <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
            {filtered.map((item) => (
              <div
                key={item.post_id}
                className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-2"
              >
                <div className="flex items-center justify-between text-slate-400">
                  <span className="font-mono text-indigo-300">{item.post_id}</span>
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
            ))}
          </div>
        </div>

        {/* ACLED Ground Truth */}
        <div className="lg:col-span-5 bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">
            Verified ACLED Ground-Truth Events ({dashboard?.ground_truth?.length ?? 0})
          </h3>
          <div className="space-y-3">
            {(dashboard?.ground_truth || []).map((gt) => (
              <div
                key={gt.event_id}
                className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs flex items-start gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold text-slate-200">
                    {gt.region} — {gt.event_type} ({gt.sub_event_type})
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {new Date(gt.event_date).toLocaleString()}
                  </div>
                  <p className="text-slate-300">{gt.notes}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
