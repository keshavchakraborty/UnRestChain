import React, { useState } from "react";
import { ArrowRight, Send, Sparkles } from "lucide-react";

const STAGE_STYLES = {
  GRIEVANCE: "bg-sky-500/20 text-sky-300 border-sky-500/40",
  MOBILIZATION: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  ASSEMBLY: "bg-orange-500/20 text-orange-300 border-orange-500/40",
  ESCALATION: "bg-red-500/20 text-red-300 border-red-500/40",
};

const PRESET_POSTS = [
  {
    label: "Mobilization Call",
    text: "Metro Workers Union calls to march tomorrow 8 AM outside Jantar Mantar against the privatization bill! Thousands expected #GeneralStrike",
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
  {
    label: "Peaceful Assembly",
    text: "Student Teachers Association holding a peaceful dharna at Esplanade in Kolkata today against exam delays.",
    region_hint: "Kolkata",
  },
];

export default function AnalyzerPage({ regions, onAnalyzed, onGoToTimeline }) {
  const [postText, setPostText] = useState(PRESET_POSTS[0].text);
  const [regionHint, setRegionHint] = useState(PRESET_POSTS[0].region_hint);
  const [addToStream, setAddToStream] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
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
      setResult(data.extraction);
      if (onAnalyzed) await onAnalyzed(data.extraction?.resolved_region);
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="text-xl font-bold">Live Stage-1 Event Extraction Workbench</h2>
        <p className="text-xs text-slate-400 mt-1">
          Test informal social media posts to extract civil-unrest triggers, lifecycle stages, and structured arguments.
        </p>
      </div>

      {/* Presets */}
      <div className="flex flex-wrap gap-2">
        {PRESET_POSTS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setPostText(p.text);
              setRegionHint(p.region_hint);
            }}
            className="text-xs px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 transition"
          >
            + {p.label}
          </button>
        ))}
      </div>

      {/* Input Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4"
      >
        <textarea
          rows={4}
          value={postText}
          onChange={(e) => setPostText(e.target.value)}
          placeholder="Paste a tweet, Reddit post, or public alert..."
          className="w-full rounded-xl bg-slate-950 border border-slate-800 px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
        />

        <div className="flex flex-wrap items-center gap-4">
          <select
            value={regionHint}
            onChange={(e) => setRegionHint(e.target.value)}
            className="rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-slate-200"
          >
            <option value="">Auto-detect Region</option>
            {regions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={addToStream}
              onChange={(e) => setAddToStream(e.target.checked)}
              className="rounded border-slate-700 bg-slate-950"
            />
            Inject into live stream &amp; update Stage-2 forecast
          </label>

          <button
            type="submit"
            disabled={analyzing || !postText.trim()}
            className="ml-auto inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold transition"
          >
            <Send className="w-3.5 h-3.5" />
            {analyzing ? "Extracting..." : "Run Stage-1 Extractor"}
          </button>
        </div>
      </form>

      {/* Extraction Output */}
      {result && (
        <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              Structured Output — Region:{" "}
              <span className="text-indigo-300">{result.resolved_region}</span>
            </div>
            {result.resolved_region !== "UNKNOWN" && (
              <button
                onClick={onGoToTimeline}
                className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300"
              >
                Inspect {result.resolved_region} Timeline <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300">
            <span className="text-slate-500 mr-2">Normalized Text:</span>
            {result.cleaned_text}
          </div>

          {result.events.length === 0 ? (
            <p className="text-sm text-slate-500">No civil unrest triggers detected in this post.</p>
          ) : (
            <div className="space-y-3">
              {result.events.map((ev, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-md border text-xs font-semibold ${
                          STAGE_STYLES[ev.lifecycle_stage]
                        }`}
                      >
                        {ev.lifecycle_stage}
                      </span>
                      <span className="text-xs text-slate-300">
                        Trigger: <code className="px-1.5 py-0.5 rounded bg-slate-800">{ev.trigger}</code>
                      </span>
                    </div>
                    <span className="text-xs font-mono text-emerald-300">
                      Confidence: {(ev.confidence * 100).toFixed(0)}%
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    {[
                      ["Actor / Organizer", ev.arguments.actor_organizer],
                      ["Location", ev.arguments.location],
                      ["Time", ev.arguments.time],
                      ["Target", ev.arguments.target],
                      ["Scale", ev.arguments.scale],
                      ["Escalation Cue", ev.arguments.escalation_indicator],
                    ].map(([label, val]) => (
                      <div key={label} className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                        <div className="text-[10px] uppercase tracking-wider text-slate-500">{label}</div>
                        <div className="mt-0.5 text-slate-200 font-medium">{val || "—"}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
