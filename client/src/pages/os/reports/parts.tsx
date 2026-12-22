import type { ReactNode } from "react";
import { Download } from "lucide-react";
import type { MetricUnit, ScoreRow } from "@shared/reports";
import { formatInr, saveBlob, toCsv } from "@/lib/os-api";

// Small pieces shared by the report views: CSV export, metric formatting and progress bars.

export function CsvButton({ filename, header, rows }: { filename: string; header: string[]; rows: ReadonlyArray<ReadonlyArray<unknown>> }) {
  const download = () => saveBlob(new Blob([toCsv([header, ...rows])], { type: "text/csv" }), filename);
  return (
    <button type="button" onClick={download} className="flex items-center gap-1.5 text-xs t-muted hover:t-primary" aria-label={`Download ${filename}`}>
      <Download className="h-3.5 w-3.5" /> CSV
    </button>
  );
}

export function formatMetric(unit: MetricUnit, value: number | null): string {
  if (value === null) return "—";
  if (unit === "inr") return formatInr(Math.round(value));
  if (unit === "pct") return `${value}%`;
  if (unit === "hours") return `${value} h`;
  return String(value);
}

export function ProgressBar({ progress }: { progress: number | null }) {
  if (progress === null) return <div className="mt-2 h-1.5 rounded-full bg-white/5" />;
  const width = Math.min(100, Math.max(0, Math.round(progress * 100)));
  const tone = progress >= 1 ? "bg-emerald-400" : progress >= 0.6 ? "bg-[var(--accent-primary)]" : "bg-amber-400";
  return (
    <div className="mt-2 h-1.5 rounded-full bg-white/5" role="progressbar" aria-valuenow={width} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${width}%` }} />
    </div>
  );
}

/** One scorecard tile: label, actual, target and a progress bar. */
export function ScoreTile({ row }: { row: ScoreRow }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
      <p className="text-[11px] uppercase tracking-[0.14em] t-muted">{row.label}</p>
      <p className="mt-2 text-xl font-semibold t-primary">{formatMetric(row.unit, row.actual)}</p>
      <p className="text-xs t-muted">{row.target === null ? "No goal set" : `Goal ${formatMetric(row.unit, row.target)}`}</p>
      <ProgressBar progress={row.progress} />
    </div>
  );
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead className="text-left text-xs t-muted">
          <tr>{head.map((h, i) => <th key={h} className={`pb-3 font-medium ${i > 0 ? "text-right" : ""}`}>{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-white/5">{children}</tbody>
      </table>
    </div>
  );
}

export const inr0 = (value: number) => formatInr(Math.round(value));
