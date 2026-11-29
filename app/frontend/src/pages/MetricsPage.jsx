import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Sliders } from "lucide-react";

export default function MetricsPage({ dashboard, threshold, onThresholdChange }) {
  const extOverall = dashboard?.extraction_metrics?.overall || {};
  const extByStage = dashboard?.extraction_metrics?.by_stage || {};
  const extByArg = dashboard?.extraction_metrics?.by_argument || {};
  const predSummary = dashboard?.prediction_summary || {};
  const leadMetrics = dashboard?.lead_time_metrics || [];

  const stageChartData = Object.entries(extByStage).map(([stage, m]) => ({
    name: stage,
    Precision: Number((m.precision * 100).toFixed(1)),
    Recall: Number((m.recall * 100).toFixed(1)),
    F1: Number((m.f1 * 100).toFixed(1)),
  }));

  const argChartData = Object.entries(extByArg).map(([role, m]) => ({
    name: role.replace("_", " "),
    Precision: Number((m.precision * 100).toFixed(1)),
    Recall: Number((m.recall * 100).toFixed(1)),
    F1: Number((m.f1 * 100).toFixed(1)),
  }));

  const leadChartData = [...leadMetrics]
    .sort((a, b) => b.horizon_hours - a.horizon_hours)
    .map((m) => ({
      horizon: `t - ${m.horizon_hours}h`,
      Precision: Number((m.precision * 100).toFixed(1)),
      Recall: Number((m.recall * 100).toFixed(1)),
      F1: Number((m.f1 * 100).toFixed(1)),
      "PR-AUC": Number((m.pr_auc * 100).toFixed(1)),
    }));

  return (
    <div className="space-y-6">
      {/* Header + Interactive Threshold Slider */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">Extraction &amp; Forecasting Evaluation</h2>
          <p className="text-xs text-slate-400 mt-1">
            Stage-1 Precision/Recall/F1 against gold annotations + Stage-2 Unrest Emergence &amp; Lead-Time Analysis.
          </p>
        </div>

        <div className="flex items-center gap-3 bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5">
          <Sliders className="w-4 h-4 text-indigo-400" />
          <div className="text-xs">
            <div className="flex justify-between gap-4 mb-1">
              <span className="text-slate-400">Decision Threshold</span>
              <span className="font-mono font-semibold text-indigo-300">
                {threshold.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min="0.20"
              max="0.85"
              step="0.05"
              value={threshold}
              onChange={(e) => onThresholdChange(parseFloat(e.target.value))}
              className="w-44 accent-indigo-500 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Stage-1 Extraction KPIs */}
      <section className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Stage-1: Event Extraction Metrics (Triggers &amp; Arguments)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            ["Extraction Precision", extOverall.precision, "text-sky-300"],
            ["Extraction Recall", extOverall.recall, "text-amber-300"],
            ["Extraction F1-Score", extOverall.f1, "text-emerald-300"],
          ].map(([label, val, color]) => (
            <div key={label} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
              <div className="text-xs text-slate-400">{label}</div>
              <div className={`text-2xl font-bold mt-1 ${color}`}>
                {((val ?? 0) * 100).toFixed(1)}%
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
            <h4 className="text-sm font-semibold mb-3">Stage-1 Metrics by Lifecycle Stage (%)</h4>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stageChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: "12px" }} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="Precision" fill="#38bdf8" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Recall" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="F1" fill="#10b981" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
            <h4 className="text-sm font-semibold mb-3">Stage-1 Metrics by Argument Role (%)</h4>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={argChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: "12px" }} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar dataKey="Precision" fill="#818cf8" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Recall" fill="#fb7185" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="F1" fill="#34d399" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* Stage-2 Prediction & Lead-Time Analysis */}
      <section className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Stage-2: Unrest-Emergence Prediction (24h Horizon) &amp; Lead-Time Analysis
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          {[
            ["Accuracy", predSummary.accuracy, "text-slate-100"],
            ["Precision", predSummary.precision, "text-sky-300"],
            ["Recall", predSummary.recall, "text-amber-300"],
            ["F1-Score", predSummary.f1, "text-emerald-300"],
            ["PR-AUC", predSummary.pr_auc, "text-indigo-300"],
          ].map(([label, val, color]) => (
            <div key={label} className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800">
              <div className="text-xs text-slate-400">{label}</div>
              <div className={`text-xl font-bold mt-1 ${color}`}>
                {((val ?? 0) * 100).toFixed(1)}%
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
            <h4 className="text-sm font-semibold mb-3">Lead-Time Performance Curve (%)</h4>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={leadChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="horizon" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                  <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#334155", fontSize: "12px" }} />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Line type="monotone" dataKey="Precision" stroke="#38bdf8" strokeWidth={2} />
                  <Line type="monotone" dataKey="Recall" stroke="#f59e0b" strokeWidth={2} />
                  <Line type="monotone" dataKey="F1" stroke="#10b981" strokeWidth={2} />
                  <Line type="monotone" dataKey="PR-AUC" stroke="#818cf8" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 bg-slate-900/70 border border-slate-800 rounded-2xl p-5 overflow-x-auto">
            <h4 className="text-sm font-semibold mb-3">Lead-Time Breakdown Table</h4>
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2">Horizon</th>
                  <th className="py-2">Acc</th>
                  <th className="py-2">Prec</th>
                  <th className="py-2">Rec</th>
                  <th className="py-2">F1</th>
                  <th className="py-2">PR-AUC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {leadMetrics.map((m) => (
                  <tr key={m.horizon_hours}>
                    <td className="py-2.5 font-medium text-indigo-300">t - {m.horizon_hours}h</td>
                    <td className="py-2.5">{(m.accuracy * 100).toFixed(0)}%</td>
                    <td className="py-2.5">{(m.precision * 100).toFixed(0)}%</td>
                    <td className="py-2.5">{(m.recall * 100).toFixed(0)}%</td>
                    <td className="py-2.5">{(m.f1 * 100).toFixed(0)}%</td>
                    <td className="py-2.5 font-semibold text-emerald-300">
                      {(m.pr_auc * 100).toFixed(0)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
