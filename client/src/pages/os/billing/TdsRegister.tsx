import { useState } from "react";
import { Link } from "wouter";
import { todayIso } from "@shared/os";
import { usePaymentRegister, type PaymentRow } from "@/lib/billing-api";
import { formatDate, osFetch, saveBlob, toCsv, useOsMutation } from "@/lib/os-api";
import { Empty, FormError, ghostButton, inputClass, Panel, Stat } from "../ui";
import { money, recentFys } from "./labels";

/** The Payments & TDS tab: collections for a financial year and the TDS register by quarter and client. */
export function TdsRegister() {
  const fys = recentFys(todayIso());
  const [fy, setFy] = useState(fys[0]);
  const { data, isLoading, error } = usePaymentRegister(fy);
  const patch = useOsMutation(({ id, tdsCertificate }: { id: number; tdsCertificate: boolean }) => osFetch("PATCH", `/api/os/payments/${id}`, { tdsCertificate }));
  const rows = data?.payments ?? [];
  const inrIn = rows.reduce((sum, r) => sum + (r.inrReceived || (r.currency === "INR" ? r.amount : 0)), 0);
  const tdsInr = (data?.tds ?? []).reduce((sum, g) => sum + g.tdsInr, 0);
  const pending = (data?.tds ?? []).reduce((sum, g) => sum + g.certificatesPending, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select aria-label="Financial year" value={fy} onChange={(e) => setFy(e.target.value)} className={`${inputClass} !w-auto`}>{fys.map((f) => <option key={f} value={f}>FY {f}</option>)}</select>
        <button type="button" onClick={() => exportPayments(rows, fy)} disabled={rows.length === 0} className={ghostButton}>Export payments CSV</button>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Stat label="Received (INR)" value={money(inrIn)} hint={`${rows.length} payments`} />
        <Stat label="TDS withheld" value={money(tdsInr)} hint="Claim it against your income tax" />
        <Stat label="Form 16A pending" value={pending} tone={pending > 0 ? "warn" : "default"} />
      </div>
      <FormError error={error || patch.error} />
      <Panel title="TDS register">
        {(data?.tds ?? []).length === 0 ? <Empty>No TDS recorded in FY {fy}.</Empty> : (
          <table className="w-full text-left text-sm">
            <thead className="t-muted"><tr>{["Quarter", "Client", "TDS (₹)", "Payments", "Certificates pending"].map((h) => <th key={h} className="pb-2 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-white/5">
              {data!.tds.map((g) => (
                <tr key={`${g.fy}-${g.quarter}-${g.clientId}`}>
                  <td className="py-2 t-muted">FY {g.fy} Q{g.quarter}</td>
                  <td className="py-2 t-primary">{g.clientName}</td>
                  <td className="py-2 t-primary">{money(g.tdsInr)}</td>
                  <td className="py-2 t-muted">{g.payments}</td>
                  <td className={`py-2 ${g.certificatesPending ? "text-amber-300" : "t-muted"}`}>{g.certificatesPending}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
      <Panel title="Payments received">
        {isLoading ? <p className="t-muted">Loading…</p> : rows.length === 0 ? <Empty>No payments in FY {fy}.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="t-muted"><tr>{["Date", "Invoice", "Client", "Amount", "TDS", "Method", "₹ credited", "Form 16A"].map((h) => <th key={h} className="pb-2 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-white/5">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 t-muted">{formatDate(r.date)}</td>
                    <td className="py-2"><Link href={`/admin/invoices/${r.invoiceId}`} className="t-secondary hover:underline">{r.invoiceNumber}</Link></td>
                    <td className="py-2 t-secondary">{r.clientName}</td>
                    <td className="py-2 t-primary">{money(r.amount, r.currency)}</td>
                    <td className="py-2 t-muted">{r.tds ? money(r.tds, r.currency) : "—"}</td>
                    <td className="py-2 t-muted">{[r.method, r.reference].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="py-2 t-muted">{r.inrReceived ? money(r.inrReceived) : "—"}</td>
                    <td className="py-2">{r.tds > 0 ? <input type="checkbox" aria-label="Form 16A received" checked={r.tdsCertificate} onChange={(e) => patch.mutate({ id: r.id, tdsCertificate: e.target.checked })} /> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function exportPayments(rows: PaymentRow[], fy: string) {
  const header = ["Date", "Invoice", "Client", "Currency", "Amount", "TDS", "Method", "Reference", "INR received", "Bank charges (INR)", "FIRA", "Form 16A"];
  const body = rows.map((r) => [r.date, r.invoiceNumber, r.clientName, r.currency, r.amount, r.tds, r.method, r.reference, r.inrReceived, r.bankChargesInr, r.firaRef, r.tdsCertificate ? "Yes" : "No"]);
  saveBlob(new Blob([toCsv([header, ...body])], { type: "text/csv" }), `cubic-payments-${fy}.csv`);
}
