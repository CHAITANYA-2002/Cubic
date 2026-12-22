import { AGE_BUCKETS, AGE_LABELS } from "@shared/reports";
import { useReceivables } from "@/lib/reports-api";
import { Empty, Panel, Stat } from "../ui";
import { CsvButton, inr0, Table } from "./parts";

export default function Receivables({ fy }: { fy: string }) {
  const { data, isLoading, error } = useReceivables(fy);
  if (isLoading) return <p className="t-muted">Loading…</p>;
  if (error || !data) return <p className="text-red-400">{error instanceof Error ? error.message : "Could not load receivables"}</p>;
  const head = ["Account", ...AGE_BUCKETS.map((b) => AGE_LABELS[b]), "Total"];
  const { ageing } = data;
  const overdue = ageing.totals.total - ageing.totals.notDue;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Owed to us" value={inr0(ageing.totals.total)} hint="Net of payments, TDS and credit notes" />
        <Stat label="Overdue" value={inr0(overdue)} tone={overdue > 0 ? "warn" : "default"} />
        <Stat label="Over 60 days" value={inr0(ageing.totals.d60p)} tone={ageing.totals.d60p > 0 ? "warn" : "default"} />
        <Stat label="Accounts owing" value={ageing.rows.length} />
      </div>
      <Panel title={`Ageing (days past due, as of ${data.today})`} action={<CsvButton filename={`cubic-ageing-${data.today}.csv`} header={head} rows={ageing.rows.map((r) => [r.clientName, ...AGE_BUCKETS.map((b) => r[b]), r.total])} />}>
        {ageing.rows.length === 0 ? <Empty>Nothing owed. Every issued invoice is settled.</Empty> : (
          <Table head={head}>
            {ageing.rows.map((r) => (
              <tr key={r.clientId}>
                <td className="py-2.5 t-primary">{r.clientName} <span className="text-xs t-muted">({r.invoices})</span></td>
                {AGE_BUCKETS.map((b) => <td key={b} className={`py-2.5 text-right ${r[b] > 0 && b !== "notDue" && b !== "d0_15" ? "text-amber-300" : "t-secondary"}`}>{r[b] ? inr0(r[b]) : "—"}</td>)}
                <td className="py-2.5 text-right t-primary">{inr0(r.total)}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="py-2.5 t-primary">Total</td>
              {AGE_BUCKETS.map((b) => <td key={b} className="py-2.5 text-right t-primary">{inr0(ageing.totals[b])}</td>)}
              <td className="py-2.5 text-right t-primary">{inr0(ageing.totals.total)}</td>
            </tr>
          </Table>
        )}
      </Panel>
      <Panel title={`Revenue by account, FY ${data.fy} (billed, ex-GST)`} action={<CsvButton filename={`cubic-revenue-by-client-FY${data.fy}.csv`} header={["Account", "Billed (INR)"]} rows={data.revenueByClient.map((r) => [r.clientName, r.valueInr])} />}>
        {data.revenueByClient.length === 0 ? <Empty>Nothing billed this financial year yet.</Empty> : (
          <Table head={["Account", "Billed"]}>
            {data.revenueByClient.map((r) => <tr key={r.clientId}><td className="py-2.5 t-primary">{r.clientName}</td><td className="py-2.5 text-right t-primary">{inr0(r.valueInr)}</td></tr>)}
          </Table>
        )}
      </Panel>
    </div>
  );
}
