import { useEffect, useState, type FormEvent } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { todayIso } from "@shared/os";
import { formatDate, useOsMutation } from "@/lib/os-api";
import { saveCashBalance, useCashBalance, useCashflow } from "@/lib/reports-api";
import { Actions, Field, FormError, inputClass, Panel, primaryButton, Stat } from "../ui";
import { CsvButton, inr0, Table } from "./parts";

function BalanceForm() {
  const { data } = useCashBalance();
  const [balance, setBalance] = useState("");
  const [asOf, setAsOf] = useState(todayIso());
  useEffect(() => {
    if (data) {
      setBalance(String(data.balance));
      setAsOf(data.asOf || todayIso());
    }
  }, [data]);
  const save = useOsMutation(() => saveCashBalance(Number(balance), asOf));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined);
  };
  return (
    <Panel title="Bank balance today">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-4">
        <Field label="Balance across business accounts (₹)"><input type="number" step="any" required value={balance} onChange={(e) => setBalance(e.target.value)} className={inputClass} /></Field>
        <Field label="As of"><input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} className={inputClass} /></Field>
        <Actions><button disabled={save.isPending} className={primaryButton}>{save.isSuccess ? "Saved ✓" : "Save"}</button></Actions>
      </form>
      <FormError error={save.error} />
    </Panel>
  );
}

export default function CashForecast() {
  const [pipeline, setPipeline] = useState(false);
  const { data, isLoading, error } = useCashflow(pipeline);
  const stale = data?.asOf ? Math.floor((Date.now() - Date.parse(`${data.asOf}T00:00:00`)) / 86_400_000) : null;
  return (
    <div className="space-y-6">
      <BalanceForm />
      {isLoading ? <p className="t-muted">Loading…</p> : error || !data ? <p className="text-red-400">{error instanceof Error ? error.message : "Could not load the forecast"}</p> : (
        <>
          {data.missingFx.length > 0 && (
            <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm text-amber-200">No exchange rate set for {data.missingFx.join(", ")}. Those amounts count as zero until a rate is set in Settings.</p>
          )}
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Stat label="Starting balance" value={inr0(data.balance)} hint={data.asOf ? `As of ${formatDate(data.asOf)}${stale !== null && stale > 7 ? ` · ${stale} days old` : ""}` : "Not set yet"} tone={!data.asOf || (stale ?? 0) > 7 ? "warn" : "default"} />
            <Stat label="Lowest week" value={data.lowest ? inr0(data.lowest.closing) : "—"} hint={data.lowest ? `Week of ${formatDate(data.lowest.weekStart)}` : undefined} tone={data.lowest && data.lowest.closing < 0 ? "warn" : "default"} />
            <Stat label="Monthly burn" value={inr0(data.monthlyBurn)} hint="Payroll, subscriptions, other costs" />
            <Stat label="Runway" value={data.runwayMonths === null ? "—" : `${data.runwayMonths} months`} hint="Balance ÷ monthly burn" tone={data.runwayMonths !== null && data.runwayMonths < 3 ? "warn" : "good"} />
          </div>
          <Panel
            title="13-week cash forecast"
            action={
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 text-xs t-muted"><input type="checkbox" checked={pipeline} onChange={(e) => setPipeline(e.target.checked)} /> Include weighted pipeline</label>
                <CsvButton filename={`cubic-cash-forecast-${todayIso()}.csv`} header={["Week of", "In", "Out", "Net", "Closing"]} rows={data.weeks.map((w) => [w.weekStart, w.inflow, w.outflow, w.net, w.closing])} />
              </div>
            }
          >
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.weeks.map((w) => ({ week: formatDate(w.weekStart).replace(/ \d{4}$/, ""), Closing: Math.round(w.closing) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="week" tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }} />
                  <YAxis tick={{ fill: "rgba(255,255,255,0.5)", fontSize: 11 }} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} width={48} />
                  <Tooltip formatter={(v: number) => inr0(v)} contentStyle={{ background: "#111113", border: "1px solid rgba(255,255,255,0.1)" }} />
                  <ReferenceLine y={0} stroke="#f87171" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="Closing" stroke="#60a5fa" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-3 text-xs t-muted">
              In: open invoices at their due date shifted by each client's average days late, milestones not yet invoiced (due date + payment terms), active care plans and recurring invoices
              {data.pipelineIncluded ? ", and open deals weighted by probability at their next-action date" : ""}. Out: payroll at month end, renewals CubicTech pays, the 3-month average of other expenses
              {data.gstRegistered ? ", and GST on receipts on the 20th of the next month" : ""}.
            </p>
          </Panel>
          <Panel>
            <Table head={["Week of", "In", "Out", "Closing", "What moves"]}>
              {data.weeks.map((w) => (
                <tr key={w.weekStart} className="align-top">
                  <td className="py-2.5 t-primary">{formatDate(w.weekStart)}</td>
                  <td className="py-2.5 text-right text-emerald-300">{w.inflow ? inr0(w.inflow) : "—"}</td>
                  <td className="py-2.5 text-right text-amber-300">{w.outflow ? inr0(w.outflow) : "—"}</td>
                  <td className={`py-2.5 text-right ${w.closing < 0 ? "text-red-400" : "t-primary"}`}>{inr0(w.closing)}</td>
                  <td className="py-2.5 text-right text-xs t-muted">{w.lines.filter((l) => !l.label.startsWith("Other expenses")).map((l) => `${l.label} ${inr0(l.amount)}`).join(" · ")}</td>
                </tr>
              ))}
            </Table>
          </Panel>
        </>
      )}
    </div>
  );
}
