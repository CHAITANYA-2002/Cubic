import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PnlMonth, PnlReport as Report } from "@shared/reports";
import { usePnl } from "@/lib/reports-api";
import { Panel } from "../ui";
import { CsvButton, inr0 } from "./parts";

const monthLabel = (month: string) => (month === "total" ? "FY total" : new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "2-digit" }));

type Line = { label: string; value: (m: PnlMonth) => number | null; strong?: boolean; muted?: boolean; pct?: boolean };

function linesFor(report: Report): Line[] {
  return [
    { label: "Billed (taxable, accrual)", value: (m) => m.billedTaxable },
    { label: "Collected ex-GST (cash)", value: (m) => m.collectedExGst, strong: true },
    { label: "Direct costs", value: (m) => -m.directCosts },
    ...report.categories.map((category) => ({ label: `Overheads: ${category}`, value: (m: PnlMonth) => -(m.overheads[category] ?? 0) })),
    { label: "Payroll", value: (m) => -m.payroll },
    { label: "Net (cash)", value: (m) => m.net, strong: true },
    { label: "Margin %", value: (m) => m.marginPct, pct: true },
    { label: "GST billed (not income)", value: (m) => m.billedGst, muted: true },
    { label: "GST collected (not income)", value: (m) => m.gstCollected, muted: true },
    { label: "TDS withheld by clients", value: (m) => m.tdsWithheld, muted: true },
  ];
}

const cell = (line: Line, m: PnlMonth) => {
  const value = line.value(m);
  if (value === null) return "—";
  return line.pct ? `${value}%` : inr0(value);
};

export default function PnlReport({ fy }: { fy: string }) {
  const { data, isLoading, error } = usePnl(fy);
  if (isLoading) return <p className="t-muted">Loading…</p>;
  if (error || !data) return <p className="text-red-400">{error instanceof Error ? error.message : "Could not load the P&L"}</p>;
  const lines = linesFor(data);
  const columns = [...data.months, data.total];
  const header = ["Line", ...columns.map((m) => monthLabel(m.month))];
  const csvRows = lines.map((line) => [line.label, ...columns.map((m) => line.value(m) ?? "")]);
  const chart = data.months.map((m) => ({ month: monthLabel(m.month), Collected: Math.round(m.collectedExGst), Costs: Math.round(m.directCosts + m.overheadsTotal + m.payroll), Net: Math.round(m.net) }));
  return (
    <div className="space-y-6">
      <Panel title={`Profit and loss, FY ${data.fy}`} action={<CsvButton filename={`cubic-pnl-FY${data.fy}.csv`} header={header} rows={csvRows} />}>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="month" tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }} />
              <YAxis tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} width={48} />
              <Tooltip formatter={(v: number) => inr0(v)} contentStyle={{ background: "#111113", border: "1px solid rgba(255,255,255,0.1)" }} />
              <Legend />
              <Bar dataKey="Collected" fill="#34d399" />
              <Bar dataKey="Costs" fill="#f59e0b" />
              <Bar dataKey="Net" fill="#60a5fa" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-3 text-xs t-muted">
          Net = collected ex-GST − direct costs − overheads − payroll. Expenses count their GST as a cost unless {data.registered ? "the bill is ITC-eligible" : "you are GST-registered and the bill is ITC-eligible"}. Foreign
          invoices use the rate snapshot at issue for billing and the INR actually received for collections.
        </p>
      </Panel>
      <Panel>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-xs">
            <thead className="text-left t-muted">
              <tr>{header.map((h, i) => <th key={h} className={`pb-3 font-medium ${i > 0 ? "text-right" : ""}`}>{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {lines.map((line) => (
                <tr key={line.label} className={line.muted ? "t-muted" : line.strong ? "t-primary font-semibold" : "t-secondary"}>
                  <td className="whitespace-nowrap py-2 pr-4">{line.label}</td>
                  {columns.map((m) => <td key={m.month} className="whitespace-nowrap py-2 text-right">{cell(line, m)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
