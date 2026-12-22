import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { OUTREACH_STATUSES, todayIso } from "@shared/os";
import type { OutreachCounters, TargetRow } from "@shared/outreach";
import { formatDate, osFetch, saveBlob, toCsv, useOsMutation } from "@/lib/os-api";
import { useTargets } from "@/lib/outreach-api";
import { useCloseRecord, useRecordId } from "@/lib/record-link";
import { nameOf, useMe, useTeam } from "@/lib/workspace-api";
import { Badge, Empty, FormError, ghostButton, inputClass, Modal, Panel, primaryButton, Stat } from "../ui";
import { SendMenu } from "./SendMenu";
import { TargetForm } from "./TargetForm";

const statusTone = { "": "default", Researched: "default", Contacted: "info", Replied: "good", Disqualified: "bad" } as const;

function Counters({ counters }: { counters: OutreachCounters }) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Stat label="Researched this week" value={`${counters.researched} / ${counters.researchGoal}`} hint={`Week of ${formatDate(counters.weekStart)}. The ceiling keeps it personal.`} />
      <Stat label="Contacted this week" value={counters.contacted} hint="Accounts with an email, WhatsApp, call or meeting logged" />
      <Stat
        label="Reply rate"
        value={`${counters.replyRate}%`}
        tone={counters.reached === 0 ? "default" : counters.replyRate >= counters.replyGoal ? "good" : "warn"}
        hint={`Goal ${counters.replyGoal}% · ${counters.replied} of ${counters.reached} reached (all time)`}
      />
    </div>
  );
}

function exportCsv(rows: TargetRow[]) {
  const header = ["company", "website", "industry", "size", "city", "buyer_name", "buyer_role", "linkedin", "email", "observed_trigger", "wedge_service", "warmth", "researched_on", "status", "last_touch"];
  const body = rows.map((t) => [t.company || t.name, t.website, t.industry, t.size, t.address, t.contact?.name, t.contact?.role, t.contact?.linkedin, t.contact?.email, t.observedTrigger, t.wedgeService, t.warmth, t.researchedOn, t.outreachStatus, t.lastTouchAt]);
  saveBlob(new Blob([toCsv([header, ...body])], { type: "text/csv" }), `cubic-targets-${todayIso()}.csv`);
}

function TargetActions({ target, onEdit }: { target: TargetRow; onEdit: () => void }) {
  const [, navigate] = useLocation();
  const patch = useOsMutation((body: Record<string, unknown>) => osFetch("PATCH", `/api/os/targets/${target.id}`, body));
  const start = useOsMutation(() => osFetch("POST", "/api/os/sequences/start", { key: "cold-3-touch", entity: "client", entityId: target.id }));
  const promote = useOsMutation(() => osFetch<{ deal: { id: number } | null }>("POST", `/api/os/targets/${target.id}/promote`));
  const closed = target.outreachStatus === "Replied" || target.outreachStatus === "Disqualified";
  const contact = target.contact;
  const markContacted = () => (target.outreachStatus === "" || target.outreachStatus === "Researched") && patch.mutate({ outreachStatus: "Contacted" });
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <SendMenu
          entity="client"
          id={target.id}
          to={{ name: contact?.name || target.company, email: contact?.email ?? "", phone: contact?.phone ?? "", company: target.company || target.name }}
          vars={{ service: target.wedgeService }}
          onSent={markContacted}
        />
        {!target.run && !closed && <button disabled={start.isPending} onClick={() => start.mutate(undefined)} className={ghostButton}>Start 3-touch</button>}
        {target.outreachStatus !== "Replied" && <button disabled={patch.isPending} onClick={() => patch.mutate({ outreachStatus: "Replied" })} className={ghostButton}>Mark replied</button>}
        {target.outreachStatus !== "Disqualified" && (
          <button disabled={patch.isPending} onClick={() => confirm(`Disqualify ${target.company}? Any running sequence stops.`) && patch.mutate({ outreachStatus: "Disqualified" })} className={ghostButton}>Disqualify</button>
        )}
        <button
          disabled={promote.isPending}
          onClick={() => confirm(`Promote ${target.company} to a prospect and open a Qualified deal?`) && promote.mutate(undefined, { onSuccess: (r) => navigate(r.deal ? `/admin/pipeline/${r.deal.id}` : "/admin/pipeline") })}
          className={primaryButton}
        >
          Promote to deal
        </button>
        <button onClick={onEdit} className="px-2 text-sm t-muted hover:t-primary">Edit</button>
      </div>
      <FormError error={patch.error || start.error || promote.error} />
    </div>
  );
}

function TargetCard({ target, onEdit }: { target: TargetRow; onEdit: () => void }) {
  const { data: team } = useTeam();
  const run = target.run;
  return (
    <li className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold t-primary">{target.company || target.name}</p>
        <Badge tone={statusTone[target.outreachStatus]}>{target.outreachStatus || "New"}</Badge>
        <Badge tone={target.warmth >= 8 ? "good" : target.warmth >= 5 ? "default" : "warn"}>Warmth {target.warmth}</Badge>
        {target.wedgeService && <Badge>{target.wedgeService}</Badge>}
        {run && <Badge tone="info">{run.name} · {run.doneTasks}/{run.doneTasks + run.openTasks}{run.nextDue ? ` · next ${formatDate(run.nextDue)}` : ""}</Badge>}
        <span className="ml-auto text-xs t-muted">{nameOf(team, target.assignedTo)} · last touch {target.lastTouchAt ? formatDate(target.lastTouchAt) : "never"}</span>
      </div>
      <p className="mt-1 text-sm t-secondary">
        {target.contact ? [target.contact.name, target.contact.role, target.contact.email].filter(Boolean).join(" · ") : "No buyer contact yet"}
        {target.website && <span className="t-muted"> · {target.website}</span>}
      </p>
      {target.observedTrigger && <p className="mt-1 text-sm t-muted">Trigger: {target.observedTrigger}</p>}
      <div className="mt-3"><TargetActions target={target} onEdit={onEdit} /></div>
    </li>
  );
}

/** Outbound targets: accounts at stage Target, the weekly counters and the cold-sequence actions. */
export default function Targets() {
  const me = useMe();
  const { data, isLoading } = useTargets();
  const recordId = useRecordId();
  const closeRecord = useCloseRecord("outreach");
  const [status, setStatus] = useState("Active");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<TargetRow | "new" | null>(null);
  const targets = data?.targets ?? [];
  const visible = useMemo(
    () =>
      targets.filter((t) => {
        const statusOk = status === "All" || (status === "Active" ? t.outreachStatus !== "Disqualified" : t.outreachStatus === status);
        const haystack = `${t.company} ${t.name} ${t.contact?.name ?? ""} ${t.contact?.email ?? ""} ${t.wedgeService} ${t.industry}`.toLowerCase();
        return statusOk && haystack.includes(search.toLowerCase());
      }),
    [targets, status, search],
  );
  const deepLinked = recordId ? targets.find((t) => t.id === recordId) ?? null : null;
  const open = editing === "new" ? null : editing ?? deepLinked;
  const close = () => {
    setEditing(null);
    if (recordId) closeRecord();
  };

  return (
    <div className="space-y-6">
      {data && <Counters counters={data.counters} />}
      <div className="flex flex-wrap items-center gap-2">
        <input value={search} onChange={(e) => setSearch(e.target.value)} className={`${inputClass} max-w-xs`} placeholder="Search company, buyer, service" aria-label="Search targets" />
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputClass} !w-auto`}>
          {["Active", "All", ...OUTREACH_STATUSES.filter(Boolean)].map((value) => <option key={value}>{value}</option>)}
        </select>
        <div className="ml-auto flex gap-2">
          <button onClick={() => exportCsv(visible)} className={ghostButton}>Export CSV</button>
          <button onClick={() => setEditing("new")} className={primaryButton}>Add target</button>
        </div>
      </div>
      {isLoading ? (
        <p className="t-muted">Loading…</p>
      ) : visible.length === 0 ? (
        <Panel><Empty>No targets here yet. Add the accounts you have researched, or import firm/targets.csv from the Import view.</Empty></Panel>
      ) : (
        <ul className="space-y-2">{visible.map((t) => <TargetCard key={t.id} target={t} onEdit={() => setEditing(t)} />)}</ul>
      )}
      <Modal open={editing !== null || deepLinked !== null} onClose={close} title={open ? `Edit ${open.company || open.name}` : "Add a target"} wide>
        {(editing !== null || deepLinked) && <TargetForm key={open?.id ?? "new"} target={open} meId={me.id} onClose={close} />}
      </Modal>
    </div>
  );
}
