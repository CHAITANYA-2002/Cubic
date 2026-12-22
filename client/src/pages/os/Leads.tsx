import { useMemo, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { possibleDuplicates } from "@shared/accounts";
import { LEAD_SOURCES, type LeadSource } from "@shared/crm";
import { LEAD_STATUSES, todayIso, type Deal, type Lead } from "@shared/os";
import { conflictOf, crmFetch } from "@/lib/crm-api";
import { formatDate, osFetch, saveBlob, toCsv, useLeads, useOsMutation } from "@/lib/os-api";
import { recordHref, useCloseRecord, useRecordId } from "@/lib/record-link";
import { isAdminRole, nameOf, useMe, useTeam } from "@/lib/workspace-api";
import { CloseLeadForm, LeadContactForm, MergeBox, ReferForm } from "./accounts/LeadActions";
import { SendMenu } from "./outreach/SendMenu";
import { SequenceButton } from "./outreach/SequenceButton";
import { AssigneeSelect, TimelinePanel } from "./parts";
import { Actions, Badge, Empty, Field, FormError, ghostButton, inputClass, Modal, Panel, primaryButton } from "./ui";

const statusTone = { New: "warn", Contacted: "info", Closed: "default" } as const;
const whatsappLink = (phone: string) => `https://wa.me/${phone.replace(/\D/g, "")}`;
const hasPhone = (phone: string) => phone.replace(/\D/g, "").length >= 7;

function exportCsv(rows: Lead[], team: ReturnType<typeof useTeam>["data"]) {
  const header = ["Name", "Email", "Phone", "Company", "Service", "Budget", "Message", "Status", "Close reason", "Source", "Assigned to", "Page", "Campaign", "First response", "Date"];
  const body = rows.map((lead) => [lead.name, lead.email, lead.phone, lead.company, lead.service, lead.budget, lead.message, lead.status, lead.closeReason, lead.source, nameOf(team, lead.assignedTo), lead.page, lead.utm, lead.firstResponseAt, lead.createdAt]);
  saveBlob(new Blob([toCsv([header, ...body])], { type: "text/csv" }), `cubic-leads-${todayIso()}.csv`);
}

type NewLead = { name: string; email: string; phone: string; company: string; service: string; budget: string; message: string; source: LeadSource; assignedTo: number | null };

/** Adding a lead that matches an open one (email or phone) asks first: open that one, or add anyway. */
function NewLeadForm({ onClose }: { onClose: () => void }) {
  const me = useMe();
  const [, navigate] = useLocation();
  const [draft, setDraft] = useState<NewLead>({ name: "", email: "", phone: "", company: "", service: "", budget: "", message: "", source: "WhatsApp", assignedTo: isAdminRole(me.role) ? null : me.id });
  const set = <K extends keyof NewLead>(key: K, value: NewLead[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation((force: boolean) => crmFetch("POST", "/api/os/leads", { ...draft, force }));
  const duplicate = conflictOf(save.error);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(false, { onSuccess: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name"><input required value={draft.name} onChange={(e) => set("name", e.target.value)} className={inputClass} /></Field>
        <Field label="Company"><input value={draft.company} onChange={(e) => set("company", e.target.value)} className={inputClass} /></Field>
        <Field label="Email"><input type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} className={inputClass} /></Field>
        <Field label="Phone / WhatsApp"><input value={draft.phone} onChange={(e) => set("phone", e.target.value)} className={inputClass} /></Field>
        <Field label="Service wanted"><input value={draft.service} onChange={(e) => set("service", e.target.value)} className={inputClass} placeholder="Website, app, AI agent…" /></Field>
        <Field label="Budget"><input value={draft.budget} onChange={(e) => set("budget", e.target.value)} className={inputClass} /></Field>
        <Field label="Source">
          <select value={draft.source} onChange={(e) => set("source", e.target.value as LeadSource)} className={inputClass}>{LEAD_SOURCES.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <Field label="Assigned to" hint={isAdminRole(me.role) ? "Blank = auto-assign to the least busy person" : undefined}>
          <AssigneeSelect value={draft.assignedTo} onChange={(id) => set("assignedTo", id)} />
        </Field>
      </div>
      <Field label="What they need"><textarea rows={3} value={draft.message} onChange={(e) => set("message", e.target.value)} className={inputClass} /></Field>
      {duplicate?.code === "duplicate" ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm">
          <p className="t-secondary">{duplicate.message}</p>
          <button type="button" onClick={() => { onClose(); navigate(recordHref("leads", duplicate.duplicateOf)); }} className={ghostButton}>Open it</button>
          <button type="button" disabled={save.isPending} onClick={() => save.mutate(true, { onSuccess: onClose })} className={ghostButton}>Add anyway</button>
        </div>
      ) : (
        <FormError error={save.error} />
      )}
      <Actions><button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Add lead"}</button></Actions>
    </form>
  );
}

function FollowUp({ lead }: { lead: Lead }) {
  const [title, setTitle] = useState(`Follow up with ${lead.name}`);
  const [dueDate, setDueDate] = useState(todayIso());
  const add = useOsMutation(() => osFetch("POST", "/api/os/tasks", { title, dueDate, entity: "lead", entityId: lead.id, entityLabel: `${lead.name}${lead.company ? ` · ${lead.company}` : ""}`, assignedTo: lead.assignedTo }));
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field label="Follow-up task"><input value={title} onChange={(e) => setTitle(e.target.value)} className={`${inputClass} min-w-[220px]`} /></Field>
      <Field label="Due"><input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={inputClass} /></Field>
      <button type="button" disabled={add.isPending || add.isSuccess} onClick={() => add.mutate(undefined)} className={ghostButton}>{add.isSuccess ? "Added ✓" : "Add task"}</button>
      <FormError error={add.error} />
    </div>
  );
}

type DetailPanel = "none" | "edit" | "close" | "refer";

function LeadDetail({ lead, twin, onClose }: { lead: Lead; twin: Lead | null; onClose: () => void }) {
  const me = useMe();
  const [, navigate] = useLocation();
  const [panel, setPanel] = useState<DetailPanel>("none");
  const update = useOsMutation((body: Partial<Pick<Lead, "status" | "assignedTo">>) => osFetch("PATCH", `/api/admin/submissions/${lead.id}`, body));
  const remove = useOsMutation(() => osFetch("DELETE", `/api/admin/submissions/${lead.id}`));
  const convert = useOsMutation(() => osFetch<Deal>("POST", `/api/os/leads/${lead.id}/convert`));
  const done = () => setPanel("none");
  const onStatus = (status: Lead["status"]) => (status === "Closed" ? setPanel("close") : update.mutate({ status }));
  return (
    <div className="space-y-6">
      <div className="space-y-1 text-sm">
        <p className="t-secondary">{lead.email}{lead.phone && ` · ${lead.phone}`}{lead.company && ` · ${lead.company}`}</p>
        <p className="text-xs t-muted">
          {lead.source} · {formatDate(lead.createdAt)}{lead.page && ` · from ${lead.page}`}{lead.utm && ` · ${lead.utm}`}
          {lead.firstResponseAt ? ` · first reply ${formatDate(lead.firstResponseAt)}` : " · no reply logged yet"}
        </p>
        {(lead.service || lead.budget) && <p className="text-xs t-muted">{[lead.service, lead.budget].filter(Boolean).join(" · ")}</p>}
        {lead.status === "Closed" && lead.closeReason && <p className="text-xs t-muted">Closed: {lead.closeReason}{lead.closeNote && ` — ${lead.closeNote}`}</p>}
        {lead.clientId && me.areas.includes("clients") && <Link href={recordHref("clients", lead.clientId)} className="text-xs t-secondary underline">Open account</Link>}
        <p className="whitespace-pre-line pt-2 t-secondary">{lead.message}</p>
      </div>
      {twin && lead.status !== "Closed" && <MergeBox lead={lead} other={twin} onMerged={(id) => navigate(recordHref("leads", id))} />}
      <div className="flex flex-wrap items-center gap-2">
        {lead.email && <a href={`mailto:${lead.email}`} className={ghostButton}>Email</a>}
        {hasPhone(lead.phone) && <a href={whatsappLink(lead.phone)} target="_blank" rel="noreferrer" className={ghostButton}>WhatsApp</a>}
        {hasPhone(lead.phone) && <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} className={ghostButton}>Call</a>}
        <SendMenu entity="lead" id={lead.id} to={{ name: lead.name, email: lead.email, phone: lead.phone, company: lead.company }} vars={{ service: lead.service }} />
        <SequenceButton entity="lead" id={lead.id} />
        <select aria-label="Status" value={lead.status} onChange={(e) => onStatus(e.target.value as Lead["status"])} className={`${inputClass} !w-auto`}>
          {LEAD_STATUSES.map((status) => <option key={status}>{status}</option>)}
        </select>
        <AssigneeSelect value={lead.assignedTo} onChange={(assignedTo) => update.mutate({ assignedTo })} />
        <button disabled={convert.isPending} onClick={() => convert.mutate(undefined, { onSuccess: (deal) => navigate(recordHref("pipeline", deal.id)) })} className={primaryButton}>Qualify → deal</button>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <button type="button" onClick={() => setPanel(panel === "edit" ? "none" : "edit")} className={ghostButton}>Edit details</button>
        {lead.status !== "Closed" && <button type="button" onClick={() => setPanel(panel === "refer" ? "none" : "refer")} className={ghostButton}>Decline and refer to partner</button>}
        {isAdminRole(me.role) && (
          <button onClick={() => confirm(`Delete the enquiry from ${lead.name}?`) && remove.mutate(undefined, { onSuccess: onClose })} className="px-2 text-sm text-red-300">Delete</button>
        )}
      </div>
      {panel === "edit" && <LeadContactForm lead={lead} onDone={done} />}
      {panel === "close" && <CloseLeadForm lead={lead} onDone={done} />}
      {panel === "refer" && <ReferForm lead={lead} onDone={done} />}
      <FormError error={update.error || remove.error || convert.error} />
      <FollowUp lead={lead} />
      <div>
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] t-muted">History</p>
        <TimelinePanel entity="lead" id={lead.id} />
      </div>
    </div>
  );
}

export default function LeadsView() {
  const me = useMe();
  const { data: leads = [], isLoading } = useLeads();
  const { data: team } = useTeam();
  const [, navigate] = useLocation();
  const openId = useRecordId();
  const closeRecord = useCloseRecord("leads");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("Open");
  const [source, setSource] = useState("All");
  const [owner, setOwner] = useState(isAdminRole(me.role) ? "all" : "mine");
  const [adding, setAdding] = useState(false);

  const duplicates = useMemo(() => possibleDuplicates(leads), [leads]);
  const visible = useMemo(
    () =>
      leads.filter((lead) => {
        const statusOk = status === "All" || (status === "Open" ? lead.status !== "Closed" : lead.status === status);
        const ownerOk = owner === "all" || (owner === "mine" ? lead.assignedTo === me.id : owner === "none" ? lead.assignedTo === null : String(lead.assignedTo) === owner);
        const text = `${lead.name} ${lead.email} ${lead.company} ${lead.service} ${lead.phone}`.toLowerCase();
        return statusOk && ownerOk && (source === "All" || lead.source === source) && text.includes(search.toLowerCase());
      }),
    [leads, search, status, source, owner, me.id],
  );
  const open = leads.find((lead) => lead.id === openId) ?? null;
  const twinOf = (lead: Lead) => leads.find((other) => other.id === duplicates.get(lead.id)) ?? null;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label mb-2">Website, chatbot, calls and manual leads</p>
          <h1 className="text-3xl t-primary">Inbox</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={() => exportCsv(visible, team)} className={ghostButton}>Export CSV</button>
          <button onClick={() => setAdding(true)} className={primaryButton}>Add lead</button>
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        <input value={search} onChange={(e) => setSearch(e.target.value)} className={`${inputClass} max-w-xs`} placeholder="Search name, email, company" aria-label="Search leads" />
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputClass} !w-auto`}>
          {["Open", "All", ...LEAD_STATUSES].map((value) => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Source" value={source} onChange={(e) => setSource(e.target.value)} className={`${inputClass} !w-auto`}>
          {["All", ...LEAD_SOURCES].map((value) => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Owner" value={owner} onChange={(e) => setOwner(e.target.value)} className={`${inputClass} !w-auto`}>
          <option value="all">Everyone</option>
          <option value="mine">Mine</option>
          <option value="none">Unassigned</option>
          {isAdminRole(me.role) && team?.filter((member) => member.id !== me.id).map((member) => <option key={member.id} value={String(member.id)}>{member.name}</option>)}
        </select>
      </div>

      {isLoading ? (
        <p className="t-muted">Loading…</p>
      ) : visible.length === 0 ? (
        <Panel><Empty>No leads match. New enquiries from the website, chatbot and call booking land here.</Empty></Panel>
      ) : (
        <div className="space-y-2">
          {visible.map((lead) => (
            <button key={lead.id} onClick={() => navigate(recordHref("leads", lead.id))} className="block w-full rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-left transition-colors hover:bg-white/[0.04]">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold t-primary">{lead.name}</p>
                <Badge tone={statusTone[lead.status]}>{lead.status === "Closed" && lead.closeReason ? `Closed · ${lead.closeReason}` : lead.status}</Badge>
                <Badge tone={lead.source === "Chatbot" ? "info" : lead.source === "Call booking" ? "good" : "default"}>{lead.source}</Badge>
                {lead.service && <Badge>{lead.service}</Badge>}
                {duplicates.has(lead.id) && <Badge tone="warn">Possible duplicate</Badge>}
                <span className="ml-auto text-xs t-muted">{nameOf(team, lead.assignedTo)} · {formatDate(lead.createdAt)}</span>
              </div>
              <p className="mt-1 truncate text-sm t-muted">{lead.company && `${lead.company} · `}{lead.message}</p>
            </button>
          ))}
        </div>
      )}

      <Modal open={openId !== null} onClose={closeRecord} title={open ? `${open.name}${open.company ? ` — ${open.company}` : ""}` : "Lead"} wide>
        {open ? <LeadDetail key={open.id} lead={open} twin={twinOf(open)} onClose={closeRecord} /> : openId !== null && !isLoading && <p className="text-sm t-muted">This lead is not in your inbox.</p>}
      </Modal>
      <Modal open={adding} onClose={() => setAdding(false)} title="Add a lead" wide>
        {adding && <NewLeadForm onClose={() => setAdding(false)} />}
      </Modal>
    </div>
  );
}
