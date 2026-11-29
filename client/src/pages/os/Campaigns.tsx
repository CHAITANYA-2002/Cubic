import { useMemo, useState } from "react";
import { CAMPAIGN_STATUSES, type CampaignWithResults } from "@shared/company";
import { formatDate, formatInr } from "@/lib/os-api";
import { useCampaigns } from "@/lib/workspace-api";
import { CampaignForm } from "./company/CampaignForm";
import { Badge, Empty, inputClass, Modal, primaryButton, Stat } from "./ui";

const STATUS_TONE: Record<CampaignWithResults["status"], "default" | "good" | "warn" | "bad" | "info"> = {
  Planned: "default",
  Live: "good",
  Paused: "warn",
  Done: "info",
};

const perLead = (spent: number, leads: number) => (leads > 0 ? formatInr(Math.round(spent / leads)) : "—");
const roi = (revenue: number, spent: number) => (spent > 0 ? `${Math.round(((revenue - spent) / spent) * 100)}%` : revenue > 0 ? "∞" : "—");

function CampaignCard({ campaign, onOpen }: { campaign: CampaignWithResults; onOpen: () => void }) {
  const used = campaign.budgetInr > 0 ? Math.min(100, Math.round((campaign.spentInr / campaign.budgetInr) * 100)) : 0;
  const over = campaign.budgetInr > 0 && campaign.spentInr > campaign.budgetInr;
  return (
    <button onClick={onOpen} className="flex flex-col rounded-2xl border border-white/10 bg-white/[0.02] p-5 text-left transition hover:border-white/20">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-semibold t-primary">{campaign.name}</p>
          <p className="text-xs t-muted">{campaign.channel} · {campaign.site}{campaign.startDate && ` · ${formatDate(campaign.startDate)}`}</p>
        </div>
        <Badge tone={STATUS_TONE[campaign.status]}>{campaign.status}</Badge>
      </div>
      {campaign.goal && <p className="mt-3 text-sm t-secondary">{campaign.goal}</p>}
      <div className="mt-4">
        <div className="flex justify-between text-xs t-muted">
          <span>{formatInr(campaign.spentInr)} spent</span>
          <span>{campaign.budgetInr ? `of ${formatInr(campaign.budgetInr)}` : "no budget set"}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <div className={`h-full rounded-full ${over ? "bg-red-400" : "bg-sky-400"}`} style={{ width: `${over ? 100 : used}%` }} />
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
        {[
          ["Leads", String(campaign.leads)],
          ["Won", String(campaign.dealsWon)],
          ["Per lead", perLead(campaign.spentInr, campaign.leads)],
          ["ROI", roi(campaign.revenueInr, campaign.spentInr)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg bg-white/[0.03] px-1 py-2">
            <dt className="text-[10px] uppercase tracking-wide t-muted">{label}</dt>
            <dd className="mt-0.5 text-sm font-semibold t-primary">{value}</dd>
          </div>
        ))}
      </dl>
      {!campaign.utmCampaign && <p className="mt-3 text-[11px] text-amber-300/80">Add a tracking code to count leads from this campaign.</p>}
    </button>
  );
}

export default function CampaignsView() {
  const { data: campaigns = [], isLoading } = useCampaigns();
  const [status, setStatus] = useState<CampaignWithResults["status"] | "all">("all");
  const [editing, setEditing] = useState<CampaignWithResults | null | "new">(null);

  const shown = useMemo(() => campaigns.filter((campaign) => status === "all" || campaign.status === status), [campaigns, status]);
  const live = campaigns.filter((campaign) => campaign.status === "Live");
  const spent = campaigns.reduce((sum, campaign) => sum + campaign.spentInr, 0);
  const leads = campaigns.reduce((sum, campaign) => sum + campaign.leads, 0);
  const revenue = campaigns.reduce((sum, campaign) => sum + campaign.revenueInr, 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label mb-2">Growth · CubicTech + portfolio</p>
          <h1 className="text-3xl t-primary">Campaigns</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={`${inputClass} !w-auto`}>
            <option value="all">All campaigns</option>
            {CAMPAIGN_STATUSES.map((value) => <option key={value}>{value}</option>)}
          </select>
          <button onClick={() => setEditing("new")} className={primaryButton}>New campaign</button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Live now" value={live.length} hint={`${campaigns.length} in total`} />
        <Stat label="Spent" value={formatInr(spent)} hint="Across all campaigns" />
        <Stat label="Leads from campaigns" value={leads} hint={`Cost per lead ${perLead(spent, leads)}`} />
        <Stat label="Won revenue" value={formatInr(revenue)} hint={`ROI ${roi(revenue, spent)}`} tone={revenue > spent ? "good" : "default"} />
      </div>

      {isLoading ? (
        <p className="t-muted">Loading…</p>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
          <Empty>No campaigns yet. Create one, share its tracked link, and every enquiry through it shows up here.</Empty>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((campaign) => <CampaignCard key={campaign.id} campaign={campaign} onOpen={() => setEditing(campaign)} />)}
        </div>
      )}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "New campaign" : "Campaign"} wide>
        {editing !== null && <CampaignForm campaign={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}
