import { useState, type FormEvent } from "react";
import { CAMPAIGN_CHANNELS, CAMPAIGN_SITES, CAMPAIGN_STATUSES, campaignLink, type Campaign } from "@shared/company";
import { todayIso } from "@shared/os";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { AssigneeSelect } from "../parts";
import { Actions, dangerButton, Field, FormError, inputClass, primaryButton } from "../ui";

type Draft = Omit<Campaign, "id" | "createdAt" | "updatedAt">;
const blank = (): Draft => ({
  name: "",
  channel: "LinkedIn",
  site: "CubicTech",
  status: "Planned",
  goal: "",
  audience: "",
  utmCampaign: "",
  startDate: todayIso(),
  endDate: "",
  budgetInr: 0,
  spentInr: 0,
  reach: 0,
  clicks: 0,
  ownerId: null,
  notes: "",
});

const SITE_URLS: Record<string, string[]> = {
  CubicTech: ["https://cubictech.chaitanyakhurana.com/"],
  Portfolio: ["https://chaitanyakhurana.com/"],
  Both: ["https://cubictech.chaitanyakhurana.com/", "https://chaitanyakhurana.com/"],
  Offline: [],
};

const slugify = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

/** The utm-tagged links to share, so enquiries are traced back to this campaign. */
function TrackedLinks({ draft }: { draft: Draft }) {
  const [copied, setCopied] = useState("");
  const urls = SITE_URLS[draft.site] ?? [];
  if (!draft.utmCampaign || urls.length === 0) return null;
  const copy = async (link: string) => {
    await navigator.clipboard.writeText(link).catch(() => undefined);
    setCopied(link);
    window.setTimeout(() => setCopied(""), 1500);
  };
  return (
    <div className="space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <p className="text-xs font-medium t-secondary">Share these links — enquiries through them count for this campaign</p>
      {urls.map((url) => {
        const link = campaignLink(url, draft);
        return (
          <div key={url} className="flex items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-lg bg-black/40 px-2 py-1.5 text-[11px] t-muted">{link}</code>
            <button type="button" onClick={() => copy(link)} className="shrink-0 rounded-lg border border-white/10 px-2.5 py-1 text-xs t-secondary hover:t-primary">
              {copied === link ? "Copied ✓" : "Copy"}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function CampaignForm({ campaign, onClose }: { campaign: Campaign | null; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(campaign ?? blank());
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation(() => (campaign ? osFetch("PATCH", `/api/os/campaigns/${campaign.id}`, draft) : osFetch("POST", "/api/os/campaigns", draft)));
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/campaigns/${campaign?.id}`));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined, { onSuccess: onClose });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Campaign name">
          <input
            required
            value={draft.name}
            onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value, utmCampaign: !campaign && (!prev.utmCampaign || prev.utmCampaign === slugify(prev.name)) ? slugify(e.target.value) : prev.utmCampaign }))}
            className={inputClass}
            placeholder="Clinic owners — LinkedIn Dec"
          />
        </Field>
        <Field label="Tracking code (utm_campaign)" hint="Lowercase, numbers, - and _">
          <input value={draft.utmCampaign} onChange={(e) => set("utmCampaign", slugify(e.target.value))} className={inputClass} />
        </Field>
        <Field label="Channel">
          <select value={draft.channel} onChange={(e) => set("channel", e.target.value as Draft["channel"])} className={inputClass}>{CAMPAIGN_CHANNELS.map((v) => <option key={v}>{v}</option>)}</select>
        </Field>
        <Field label="For which site">
          <select value={draft.site} onChange={(e) => set("site", e.target.value as Draft["site"])} className={inputClass}>{CAMPAIGN_SITES.map((v) => <option key={v}>{v}</option>)}</select>
        </Field>
        <Field label="Status">
          <select value={draft.status} onChange={(e) => set("status", e.target.value as Draft["status"])} className={inputClass}>{CAMPAIGN_STATUSES.map((v) => <option key={v}>{v}</option>)}</select>
        </Field>
        <Field label="Owner"><AssigneeSelect value={draft.ownerId} onChange={(id) => set("ownerId", id)} label="Owner" /></Field>
        <Field label="Start"><input type="date" value={draft.startDate} onChange={(e) => set("startDate", e.target.value)} className={inputClass} /></Field>
        <Field label="End"><input type="date" value={draft.endDate} onChange={(e) => set("endDate", e.target.value)} className={inputClass} /></Field>
        <Field label="Budget (₹)"><input type="number" min={0} value={draft.budgetInr || ""} onChange={(e) => set("budgetInr", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Spent so far (₹)"><input type="number" min={0} value={draft.spentInr || ""} onChange={(e) => set("spentInr", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Reach / impressions"><input type="number" min={0} value={draft.reach || ""} onChange={(e) => set("reach", Number(e.target.value))} className={inputClass} /></Field>
        <Field label="Clicks"><input type="number" min={0} value={draft.clicks || ""} onChange={(e) => set("clicks", Number(e.target.value))} className={inputClass} /></Field>
      </div>
      <Field label="Goal"><input value={draft.goal} onChange={(e) => set("goal", e.target.value)} className={inputClass} placeholder="10 qualified clinic leads" /></Field>
      <Field label="Audience"><input value={draft.audience} onChange={(e) => set("audience", e.target.value)} className={inputClass} placeholder="Dental and skin clinic owners in Jaipur" /></Field>
      <TrackedLinks draft={draft} />
      <Field label="Notes"><textarea rows={3} value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} placeholder="Creatives, copy, what worked" /></Field>
      <FormError error={save.error || remove.error} />
      <Actions>
        {campaign && <button type="button" onClick={() => confirm("Delete this campaign?") && remove.mutate(undefined, { onSuccess: onClose })} className={dangerButton}>Delete</button>}
        <button disabled={save.isPending} className={primaryButton}>Save</button>
      </Actions>
    </form>
  );
}
