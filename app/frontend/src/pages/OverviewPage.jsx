import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, FileText, MapPin, ShieldCheck, TrendingUp } from "lucide-react";

const RISK_BADGE = {
  CRITICAL: "bg-red-500/20 text-red-300 border-red-500/40",
  HIGH: "bg-orange-500/20 text-orange-300 border-orange-500/40",
  MODERATE: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  LOW: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
};

const RISK_HEX = {
  CRITICAL: "#ef4444",
  HIGH: "#f97316",
  MODERATE: "#f59e0b",
  LOW: "#10b981",
};

const STAGE_HEX = {
  GRIEVANCE: "#38bdf8",
  MOBILIZATION: "#f59e0b",
  ASSEMBLY: "#f97316",
  ESCALATION: "#ef4444",
};

// Project lat/lon onto a clean 400x340 India viewport
function projectCoords(lat, lon) {
  const x = ((lon - 68) / (97 - 68)) * 340 + 30;
  const y = ((35 - lat) / (35 - 8)) * 280 + 30;
  return { x, y };
}

export default function OverviewPage({
  dashboard,
  selectedRegion,
  onSelectRegion,
  onOpenTimeline,
}) {
  const forecasts = dashboard?.regional_forecasts || [];
  const highRiskCount = forecasts.filter(
    (r) => r.risk_level === "HIGH" || r.risk_level === "CRITICAL"
  ).length;
  const stage1F1 = dashboard?.extraction_metrics?.overall?.f1 ?? 0;
  const prAuc24 = dashboard?.prediction_summary?.pr_auc ?? 0;

  const regionChartData = forecasts.map((r) => ({
    region: r.region,
    Emergence: Number((r.emergence_prob * 100).toFixed(1)),
    Escalation: Number((r.escalation_prob * 100).toFixed(1)),
  }));

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400">Monitored Posts</p>
            <p className="text-2xl font-bold mt-1">{dashboard?.extractions?.length ?? 0}</p>
          </div>
          <div className="p-3 rounded-xl bg-indigo-500/15 text-indigo-400">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400">Elevated Risk Regions</p>
            <p className="text-2xl font-bold mt-1 text-rose-300">
              {highRiskCount} / {forecasts.length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-rose-500/15 text-rose-400">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400">Stage-1 Extraction F1</p>
            <p className="text-2xl font-bold mt-1 text-emerald-300">
              {(stage1F1 * 100).toFixed(1)}%
            </p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-500/15 text-emerald-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400">24h Forecast PR-AUC</p>
            <p className="text-2xl font-bold mt-1 text-sky-300">
              {(prAuc24 * 100).toFixed(1)}%
            </p>
          </div>
          <div className="p-3 rounded-xl bg-sky-500/15 text-sky-400">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Interactive Geo-Risk Map + Regional Comparison Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Interactive Geo Map */}
        <div className="lg:col-span-5 bg-slate-900/70 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-slate-200">
              Interactive Regional Risk Map
            </h2>
            <span className="text-[11px] text-slate-400">Click node to inspect</span>
          </div>

          <svg viewBox="0 0 400 340" className="w-full h-72 rounded-xl bg-slate-950 border border-slate-800/80">
            {/* Subtle coordinate grid */}
            {[60, 120, 180, 240, 300].map((y) => (
              <line key={`h-${y}`} x1="0" y1={y} x2="400" y2={y} stroke="#1e293b" strokeDasharray="3 3" />
            ))}
            {[80, 160, 240, 320].map((x) => (
              <line key={`v-${x}`} x1={x} y1="0" x2={x} y2="340" stroke="#1e293b" strokeDasharray="3 3" />
            ))}

            {forecasts.map((r) => {
              if (!r.lat || !r.lon) return null;
              const { x, y } = projectCoords(r.lat, r.lon);
              const color = RISK_HEX[r.risk_level] || RISK_HEX.LOW;
              const isSelected = r.region === selectedRegion;
              const radius = 10 + r.emergence_prob * 16;

              return (
                <g
                  key={r.region}
                  onClick={() => onSelectRegion(r.region)}
                  className="cursor-pointer"
                >
                  <circle cx={x} cy={y} r={radius + 8} fill={color} fillOpacity={0.14} />
                  <circle
                    cx={x}
                    cy={y}
                    r={radius}
                    fill={color}
                    fillOpacity={0.35}
                    stroke={isSelected ? "#ffffff" : color}
                    strokeWidth={isSelected ? 2.5 : 1.5}
                  />
                  <circle cx={x} cy={y} r={4} fill="#ffffff" />
                  <text
                    x={x}
                    y={y - radius - 8}
                    textAnchor="middle"
                    fill="#e2e8f0"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {r.region} ({(r.emergence_prob * 100).toFixed(0)}%)
                  </text>
                </g>
              );
            })}
          </svg>

          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-3">
            {Object.entries(RISK_HEX).map(([lvl, hex]) => (
              <span key={lvl} className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: hex }} />
                {lvl}
              </span>
            ))}
          </div>
        </div>

        {/* Regional Risk Comparison + Lifecycle Distribution */}
        <div className="lg:col-span-7 grid grid-rows-2 gap-6">
          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
            <h2 className="text-sm font-semibold text-slate-200 mb-3">
              Emergence vs. Escalation Probability (%) by Region
            </h2>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regionChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="region" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar dataKey="Emergence" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Escalation" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-5">
            <h2 className="text-sm font-semibold text-slate-200 mb-3">
              Extracted Unrest Lifecycle Distribution (Stage 1)
            </h2>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboard?.lifecycle_distribution || []} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis type="number" stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                  <YAxis type="category" dataKey="stage" stroke="#94a3b8" fontSize={11} width={100} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0f172a",
                      borderColor: "#334155",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                    {(dashboard?.lifecycle_distribution || []).map((entry) => (
                      <Cell key={entry.stage} fill={STAGE_HEX[entry.stage] || "#6366f1"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Regional Forecast Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {forecasts.map((r) => {
          const isSelected = r.region === selectedRegion;
          return (
            <div
              key={r.region}
              onClick={() => onSelectRegion(r.region)}
              className={`cursor-pointer p-4 rounded-2xl border transition ${
                isSelected
                  ? "bg-slate-900 border-indigo-500 ring-1 ring-indigo-500/40"
                  : "bg-slate-900/60 border-slate-800 hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="font-semibold flex items-center gap-1.5 text-sm">
                  <MapPin className="w-4 h-4 text-indigo-400" />
                  {r.region}
                </span>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                    RISK_BADGE[r.risk_level] || RISK_BADGE.LOW
                  }`}
                >
                  {r.risk_level}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 line-clamp-2 mb-3">{r.rationale}</p>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectRegion(r.region);
                  onOpenTimeline();
                }}
                className="text-[11px] font-medium text-indigo-400 hover:text-indigo-300"
              >
                View Event-Chain Timeline →
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
