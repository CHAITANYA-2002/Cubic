import { useState } from "react";
import { fyOf, PERIOD_PATTERN, quarterOf } from "@shared/reports";
import { todayIso } from "@shared/os";
import { useScorecard } from "@/lib/reports-api";
import { inputClass, Panel } from "../ui";
import { GoalsEditor } from "./GoalsEditor";
import { CsvButton, formatMetric, ScoreTile } from "./parts";

/** Suggested periods: this month, this quarter and this financial year. */
export function periodChoices(today = todayIso()) {
  return [today.slice(0, 7), quarterOf(today), `FY${fyOf(today)}`];
}

export default function Scorecard() {
  const choices = periodChoices();
  const [period, setPeriod] = useState(choices[0]);
  const [typed, setTyped] = useState(choices[0]);
  const { data, isLoading, error } = useScorecard(period);
  const apply = (value: string) => {
    setTyped(value);
    if (PERIOD_PATTERN.test(value)) setPeriod(value);
  };
  const csv = data && <CsvButton filename={`cubic-scorecard-${period}.csv`} header={["Metric", "Actual", "Goal", "Progress %"]} rows={data.rows.map((r) => [r.label, formatMetric(r.unit, r.actual), formatMetric(r.unit, r.target), r.progress === null ? "" : Math.round(r.progress * 100)])} />;
  return (
    <div className="space-y-6">
      <Panel title="Scorecard" action={csv}>
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {choices.map((choice) => (
            <button key={choice} onClick={() => apply(choice)} className={`rounded-xl px-3 py-1.5 text-sm ${period === choice ? "bg-white/10 t-primary" : "t-muted hover:bg-white/5"}`}>{choice}</button>
          ))}
          <input value={typed} onChange={(e) => apply(e.target.value.trim())} className={`${inputClass} !w-40`} aria-label="Period (YYYY-MM, FY26-27 or FY26-27-Q1)" placeholder="FY26-27-Q1" />
        </div>
        {isLoading ? (
          <p className="t-muted">Loading…</p>
        ) : error || !data ? (
          <p className="text-red-400">{error instanceof Error ? error.message : "Could not load the scorecard"}</p>
        ) : (
          <>
            <p className="mb-4 text-xs t-muted">{data.from} to {data.to}</p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">{data.rows.map((row) => <ScoreTile key={row.metric} row={row} />)}</div>
          </>
        )}
      </Panel>
      <GoalsEditor period={period} />
    </div>
  );
}
