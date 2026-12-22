import { useState } from "react";
import { fyQuarter } from "@shared/billing";
import { GSTR1_HEADERS, gstCsv, type Gstr1Section } from "@shared/billing-gst";
import { todayIso } from "@shared/os";
import { useGstReturn, type GstReturn as GstReturnData } from "@/lib/billing-api";
import { saveBlob } from "@/lib/os-api";
import { Empty, FormError, ghostButton, inputClass, Panel, Stat } from "../ui";
import { money } from "./labels";

const SECTIONS: Array<{ key: Gstr1Section; label: string }> = [
  { key: "b2b", label: "B2B (registered clients)" },
  { key: "b2cl", label: "B2C large (inter-state)" },
  { key: "b2cs", label: "B2C small (by state and rate)" },
  { key: "exp", label: "Exports" },
  { key: "cdnr", label: "Credit notes, registered" },
  { key: "cdnur", label: "Credit notes, unregistered / export" },
  { key: "hsn", label: "SAC summary" },
];

/** Last month (monthly filers) or the current FY quarter (QRMP) as the default period. */
function defaultPeriod(today: string): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
}

function quarterOptions(today: string): string[] {
  const { fy, quarter } = fyQuarter(today);
  const [start] = fy.split("-").map(Number);
  const prevFy = `${String((start + 99) % 100).padStart(2, "0")}-${String(start).padStart(2, "0")}`;
  const current = Array.from({ length: quarter }, (_, i) => `FY${fy}-Q${quarter - i}`);
  return [...current, ...[4, 3, 2, 1].map((q) => `FY${prevFy}-Q${q}`)];
}

/** The GST return tab: GSTR-1 sections as offline-utility CSVs and a 3B summary. Shown only with a GSTIN. */
export function GstReturn() {
  const today = todayIso();
  const [period, setPeriod] = useState(defaultPeriod(today));
  const { data, isLoading, error } = useGstReturn(period, true);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input type="month" aria-label="Month" value={/^\d{4}-\d{2}$/.test(period) ? period : ""} onChange={(e) => e.target.value && setPeriod(e.target.value)} className={`${inputClass} !w-auto`} />
        <select aria-label="Quarter" value={period.startsWith("FY") ? period : ""} onChange={(e) => e.target.value && setPeriod(e.target.value)} className={`${inputClass} !w-auto`}>
          <option value="">or a quarter…</option>
          {quarterOptions(today).map((q) => <option key={q} value={q}>{q}</option>)}
        </select>
        <span className="text-xs t-muted">Check column headers against the current offline-utility template before filing.</span>
      </div>
      <FormError error={error} />
      {isLoading || !data ? <p className="t-muted">Loading…</p> : <ReturnBody data={data} />}
    </div>
  );
}

function ReturnBody({ data }: { data: GstReturnData }) {
  const s = data.summary3b;
  const download = (key: Gstr1Section) => saveBlob(new Blob([gstCsv(GSTR1_HEADERS[key], data[key])], { type: "text/csv" }), `gstr1-${key}-${data.period}.csv`);
  return (
    <>
      {data.warnings.length > 0 && (
        <ul className="space-y-1 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200">{data.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
      )}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Taxable (domestic)" value={money(s.outward.taxable)} hint={`IGST ${money(s.outward.igst)} · CGST ${money(s.outward.cgst)} · SGST ${money(s.outward.sgst)}`} />
        <Stat label="Zero-rated (exports)" value={money(s.zeroRated.taxable)} />
        <Stat label="Eligible ITC" value={money(s.itc.eligible)} hint={`Ineligible ${money(s.itc.ineligible)}`} />
        <Stat label="Net GST payable" value={money(s.netPayable)} tone={s.netPayable > 0 ? "warn" : "good"} hint={s.itcCarryForward ? `ITC carried forward ${money(s.itcCarryForward)}` : `Output tax ${money(s.outputTax)}`} />
      </div>
      <Panel title={`GSTR-1 · ${data.from} to ${data.to}`}>
        <ul className="divide-y divide-white/5 text-sm">
          {SECTIONS.map(({ key, label }) => (
            <li key={key} className="flex items-center justify-between gap-3 py-2">
              <span className="t-primary">{label} <span className="t-muted">({data[key].length} rows)</span></span>
              <button type="button" disabled={data[key].length === 0} onClick={() => download(key)} className={`${ghostButton} disabled:opacity-40`}>{key}.csv</button>
            </li>
          ))}
        </ul>
        {SECTIONS.every(({ key }) => data[key].length === 0) && <Empty>No issued invoices or credit notes in this period.</Empty>}
      </Panel>
    </>
  );
}
