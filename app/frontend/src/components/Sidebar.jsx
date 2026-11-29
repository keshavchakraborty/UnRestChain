import React from "react";
import {
  Activity,
  BarChart3,
  Clock,
  Database,
  LayoutDashboard,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";

const NAV_ITEMS = [
  { id: "overview", label: "Overview & Risk Map", icon: LayoutDashboard },
  { id: "analyzer", label: "Live Post Analyzer", icon: Sparkles },
  { id: "timeline", label: "Event-Chain Timeline", icon: Clock },
  { id: "metrics", label: "Metrics & Lead-Time", icon: BarChart3 },
  { id: "feed", label: "Data Feed & ACLED", icon: Database },
];

export default function Sidebar({ activePage, onNavigate, postCount, onReset }) {
  return (
    <aside className="w-64 shrink-0 border-r border-slate-800/80 bg-slate-900/80 backdrop-blur flex flex-col justify-between min-h-screen sticky top-0">
      <div className="p-5 space-y-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-500/30 to-rose-500/20 border border-indigo-500/40 text-indigo-300 shadow-lg shadow-indigo-500/10">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">UnrestChain</h1>
            <p className="text-[11px] text-slate-400">Early Warning NLP</p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition ${
                  active
                    ? "bg-indigo-600/20 text-indigo-200 border border-indigo-500/40 shadow-sm"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent"
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? "text-indigo-400" : "text-slate-500"}`} />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer Status */}
      <div className="p-4 border-t border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between text-xs px-2">
          <span className="flex items-center gap-1.5 text-slate-400">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            Stream Active
          </span>
          <span className="font-mono text-slate-200">{postCount} posts</span>
        </div>
        <button
          onClick={onReset}
          className="w-full inline-flex items-center justify-center gap-2 text-xs font-medium px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Reset Sample Stream
        </button>
      </div>
    </aside>
  );
}
