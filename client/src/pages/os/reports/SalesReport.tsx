import { useState } from "react";
import { Link } from "wouter";
import { addDays, STALE_STAGE_DAYS, type SalesReport as Report } from "@shared/reports";
import { todayIso } from "@shared/os";
import { formatDate } from "@/lib/os-api";
import { useSalesReport } from "@/lib/reports-api";
import { Badge, Empty, Field, inputClass, Panel, Stat } from "../ui";
import { CsvButton, inr0, Table } from "./parts";

function Funnel({ rows }: { rows: Report["funnel"] }) {
  const head = ["Source", "Lead", "Qualified", "Discovery", "Proposal", "Won", "Lead → Won"];
  const rate = (won: number, lead: number) => (lead ? `${Math.round((won / lead) * 100)}%` : "—");
  return (
    <Panel title="Funnel by source" action={<CsvButton filename="cubic-funnel.csv" header={head} rows={rows.map((r) => [r.source, r.lead, r.qualified, r.discovery, r.proposal, r.won, rate(r.won, r.lead)])} />}>
      {rows.length === 0 ? <Empty>No leads or deals in this range.</Empty> : (
        <Table head={head}>
          {rows.map((r) => (
            <tr key={r.source}>
              <td className="py-2.5 t-primary">{r.source}</td>
              {[r.lead, r.qualified, r.discovery, r.proposal, r.won].map((n, i) => <td key={i} className="py-2.5 text-right t-secondary">{n}</td>)}
              <td className="py-2.5 text-right t-primary">{rate(r.won, r.lead)}</td>
            </tr>
          ))}
        </Table>
      )}
    </Panel>
  );
}

function StageAges({ rows }: { rows: Report["daysInStage"] }) {
  const head = ["Deal", "Stage", "Days in stage"];
  return (
    <Panel title="Days in stage (open deals)" action={<CsvButton filename="cubic-days-in-stage.csv" header={head} rows={rows.map((r) => [r.title, r.stage, r.days])} />}>
      {rows.length === 0 ? <Empty>No open deals.</Empty> : (
        <Table head={head}>
          {rows.map((r) => (
            <tr key={r.dealId}>
              <td className="py-2.5"><Link href={`/admin/pipeline/${r.dealId}`} className="t-primary hover:underline">{r.title}</Link></td>
              <td className="py-2.5 text-right t-secondary">{r.stage}</td>
              <td className="py-2.5 text-right">{r.stale ? <Badge tone="warn">{r.days} days</Badge> : <span className="t-secondary">{r.days}</span>}</td>
            </tr>
          ))}
        </Table>
      )}
      <p className="mt-3 text-xs t-muted">Over {STALE_STAGE_DAYS} days is flagged.</p>
    </Panel>
  );
}

function Losses({ rows }: { rows: Report["lossReasons"] }) {
  return (
    <Panel title="Why deals were lost" action={<CsvButton filename="cubic-loss-reasons.csv" header={["Reason", "Deals", "Value (INR)", "In their words"]} rows={rows.map((r) => [r.reason, r.count, r.valueInr, r.notes.join(" | ")])} />}>
      {rows.length === 0 ? <Empty>No lost deals in this range.</Empty> : (
        <ul className="space-y-4">
          {rows.map((r) => (
            <li key={r.reason} className="text-sm">
              <div className="flex justify-between"><span className="t-primary">{r.reason}</span><span className="t-secondary">{r.count} · {inr0(r.valueInr)}</span></div>
              {r.notes.map((note, i) => <p key={i} className="mt-1 border-l border-white/10 pl-3 text-xs t-muted">“{note}”</p>)}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function WonBy({ title, rows, file }: { title: string; rows: Array<{ key: string; count: number; valueInr: number }>; file: string }) {
  const head = [title, "Deals", "Won (INR)"];
  return (
    <Panel title={`Won revenue by ${title.toLowerCase()}`} action={<CsvButton filename={file} header={head} rows={rows.map((r) => [r.key, r.count, r.valueInr])} />}>
      {rows.length === 0 ? <Empty>Nothing won in this range.</Empty> : (
        <Table head={head}>
          {rows.map((r) => <tr key={r.key}><td className="py-2.5 t-primary">{r.key}</td><td className="py-2.5 text-right t-secondary">{r.count}</td><td className="py-2.5 text-right t-primary">{inr0(r.valueInr)}</td></tr>)}
        </Table>
      )}
    </Panel>
  );
}

function Referrals({ data }: { data: Report }) {
  const head = ["Project", "Account", "Delivered"];
  return (
    <Panel title="Referrals" action={<CsvButton filename="cubic-no-referral-ask.csv" header={head} rows={data.noReferralAsk.map((p) => [p.name, p.clientName, p.deliveredAt])} />}>
      <p className="text-sm t-secondary">
        {data.referral.pct === null ? "No wins in this range yet." : `${data.referral.pct}% of wins came by referral or partner (${data.referral.referred} of ${data.referral.won}). Target ${data.referral.targetPct}%.`}
      </p>
      <h3 className="mb-2 mt-5 text-xs uppercase tracking-[0.14em] t-muted">Delivered, no referral ask logged</h3>
      {data.noReferralAsk.length === 0 ? <Empty>Every delivered project has a referral ask on record.</Empty> : (
        <ul className="divide-y divide-white/5 text-sm">
          {data.noReferralAsk.map((p) => (
            <li key={p.projectId} className="flex justify-between py-2">
              <Link href={`/admin/projects/${p.projectId}`} className="t-primary hover:underline">{p.name}</Link>
              <span className="t-muted">{p.clientName} · {formatDate(p.deliveredAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export default function SalesReport() {
  const today = todayIso();
  const [from, setFrom] = useState(addDays(today, -89));
  const [to, setTo] = useState(today);
  const { data, isLoading, error } = useSalesReport(from, to);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <Field label="From"><input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} className={inputClass} /></Field>
        <Field label="To"><input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} className={inputClass} /></Field>
      </div>
      {isLoading ? <p className="t-muted">Loading…</p> : error || !data ? <p className="text-red-400">{error instanceof Error ? error.message : "Could not load the sales report"}</p> : (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Stat label="Close rate" value={data.closeRate === null ? "—" : `${data.closeRate}%`} hint="Won ÷ (won + lost), by close date" />
            <Stat label="Average deal" value={data.avgDeal === null ? "—" : inr0(data.avgDeal)} />
            <Stat label="Cycle time" value={data.cycleTimeDays === null ? "—" : `${data.cycleTimeDays} days`} hint="Created → won" />
            <Stat label="Referral share" value={data.referral.pct === null ? "—" : `${data.referral.pct}%`} hint={`Target ${data.referral.targetPct}%`} tone={data.referral.pct !== null && data.referral.pct >= data.referral.targetPct ? "good" : "default"} />
          </div>
          <Funnel rows={data.funnel} />
          <div className="grid gap-6 xl:grid-cols-2">
            <StageAges rows={data.daysInStage} />
            <Losses rows={data.lossReasons} />
            <WonBy title="Source" rows={data.wonBySource} file="cubic-won-by-source.csv" />
            <WonBy title="Service" rows={data.wonByService} file="cubic-won-by-service.csv" />
            <Referrals data={data} />
          </div>
        </>
      )}
    </div>
  );
}
