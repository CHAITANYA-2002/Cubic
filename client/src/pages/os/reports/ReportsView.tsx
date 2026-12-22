import { useState } from "react";
import { useLocation, useSearch } from "wouter";
import { fyOf, FY_PATTERN } from "@shared/reports";
import { todayIso } from "@shared/os";
import CashForecast from "./CashForecast";
import PnlReport from "./PnlReport";
import Receivables from "./Receivables";
import SalesReport from "./SalesReport";
import Scorecard from "./Scorecard";
import WeeklyReview from "./WeeklyReview";

const VIEWS = [
  { id: "scorecard", label: "Scorecard & goals" },
  { id: "sales", label: "Sales" },
  { id: "pnl", label: "P&L" },
  { id: "receivables", label: "Receivables" },
  { id: "cash", label: "Cash forecast" },
  { id: "weekly", label: "Weekly review" },
] as const;
type ViewId = (typeof VIEWS)[number]["id"];

/** FY picker for the money views: this year and the two before. */
function fyChoices(today = todayIso()) {
  const start = 2000 + Number(fyOf(today).slice(0, 2));
  return [0, 1, 2].map((back) => `${String((start - back) % 100).padStart(2, "0")}-${String((start - back + 1) % 100).padStart(2, "0")}`);
}

/** Reports tab. `?view=` picks the sub-view, so Cubic Desk's Monday nudge can open `?view=weekly`. */
export default function ReportsView() {
  const search = new URLSearchParams(useSearch());
  const [, navigate] = useLocation();
  const requested = search.get("view");
  const view: ViewId = VIEWS.some((v) => v.id === requested) ? (requested as ViewId) : "scorecard";
  const choices = fyChoices();
  const [fy, setFy] = useState(choices[0]);
  const money = view === "pnl" || view === "receivables";
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label mb-2">Today</p>
          <h1 className="text-3xl t-primary">Reports</h1>
        </div>
        {money && (
          <label className="flex items-center gap-2 text-sm t-muted">
            Financial year
            <select value={fy} onChange={(e) => FY_PATTERN.test(e.target.value) && setFy(e.target.value)} className="glow-input !w-32 !py-2 !text-sm">
              {choices.map((choice) => <option key={choice} value={choice}>FY {choice}</option>)}
            </select>
          </label>
        )}
      </header>
      <nav className="flex flex-wrap gap-1" aria-label="Report">
        {VIEWS.map((v) => (
          <button key={v.id} onClick={() => navigate(`/admin/reports?view=${v.id}`)} aria-current={v.id === view ? "page" : undefined} className={`rounded-xl px-3 py-1.5 text-sm ${v.id === view ? "bg-white/10 t-primary" : "t-muted hover:bg-white/5"}`}>
            {v.label}
          </button>
        ))}
      </nav>
      {view === "scorecard" && <Scorecard />}
      {view === "sales" && <SalesReport />}
      {view === "pnl" && <PnlReport fy={fy} />}
      {view === "receivables" && <Receivables fy={fy} />}
      {view === "cash" && <CashForecast />}
      {view === "weekly" && <WeeklyReview />}
    </div>
  );
}
