import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Clock, MapPin } from "lucide-react";

export default function TimelinePage({ dashboard, selectedRegion, onSelectRegion }) {
  const forecasts = dashboard?.regional_forecasts || [];
  const activeRegion =
    forecasts.find((r) => r.region === selectedRegion) || forecasts[0];

  const timelineData = (activeRegion?.timeline || []).map((w) => ({
    time: new Date(w.window_start).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    Grievance: w.grievance,
    Mobilization: w.mobilization,
    Assembly: w.assembly,
    Escalation: w.escalation,
    top_triggers: w.top_triggers,
  }));

  const attentionData = (activeRegion?.window_attention || []).map((weight, idx) => ({
    window: `Window t-${(activeRegion.window_attention.length - 1 - idx) * 6}h`,
    Attention: Number((weight * 100).toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Clock className="w-5 h-5 text-indigo-400" />
            Event-Chain Progression &amp; Temporal Attention
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            6-hour sliding windows aggregating extracted unrest lifecycle signals per region.
          </p>
        </div>

        {/* Region Selector Pills */}
        <div className="flex flex-wrap gap-2">
          {forecasts.map((r) => (
            <button
              key={r.region}
              onClick={() => onSelectRegion(r.region)}
              className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-xl border transition ${
                r.region === activeRegion?.region
                  ? "bg-indigo-600 text-white border-indigo-500"
                  : "bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700"
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              {r.region}
            </button>
          ))}
        </div>
      </div>

      {activeRegion && (
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 text-xs text-slate-300">
          <strong className="text-indigo-300 mr-2">Stage-2 Forecast Rationale:</strong>
          {activeRegion.rationale}
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
          <h3 className="text-sm font-semibold mb-4">
            Lifecycle Event Chain Over Time ({activeRegion?.region})
          </h3>
          {timelineData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500">
              No event windows recorded for {activeRegion?.region} yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timelineData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Area type="monotone" dataKey="Grievance" stackId="1" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.35} />
                  <Area type="monotone" dataKey="Mobilization" stackId="1" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.45} />
                  <Area type="monotone" dataKey="Assembly" stackId="1" stroke="#f97316" fill="#f97316" fillOpacity={0.5} />
                  <Area type="monotone" dataKey="Escalation" stackId="1" stroke="#ef4444" fill="#ef4444" fillOpacity={0.6} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
          <h3 className="text-sm font-semibold mb-4">Temporal Attention Weights (%)</h3>
          {attentionData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500">
              No attention weights available.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={attentionData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="window" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="Attention" fill="#818cf8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Window Trigger Log */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-semibold">Window-by-Window Extracted Triggers</h3>
        <div className="space-y-2 max-h-72 overflow-y-auto">
          {timelineData.map((w, i) => (
            <div
              key={i}
              className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span className="font-mono text-slate-400">{w.time}</span>
              <div className="flex flex-wrap gap-1.5">
                {w.top_triggers.length === 0 ? (
                  <span className="text-slate-600">Quiet window</span>
                ) : (
                  w.top_triggers.map((t, j) => (
                    <span
                      key={j}
                      className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200"
                    >
                      {t}
                    </span>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
