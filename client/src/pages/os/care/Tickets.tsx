import { useMemo, useState, type FormEvent } from "react";
import { useLocation } from "wouter";
import { TICKET_PRIORITIES, TICKET_SOURCES, TICKET_STATUSES, formatMinutes, type TicketInput, type TicketView } from "@shared/care";
import { useCarePlans, useTicket, useTickets } from "@/lib/care-api";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { recordHref } from "@/lib/record-link";
import { istDateTime, nameOf, useMe, useTeam } from "@/lib/workspace-api";
import { Actions, Badge, dangerButton, Empty, Field, FormError, inputClass, Modal, Panel, primaryButton, Stat } from "../ui";
import { AssigneePicker, ClientSelect, ProjectSelect } from "./parts";

type Draft = Pick<TicketInput, "clientId" | "projectId" | "title" | "body" | "priority" | "source" | "requesterName" | "assignedTo">;
type Filter = "open" | "waiting" | "resolved" | "all";

const statusTone = { Open: "info", "Waiting on client": "warn", Resolved: "good" } as const;
const priorityTone = { Urgent: "bad", Normal: "default", Low: "default" } as const;

function slaText(ticket: TicketView): string {
  if (ticket.breached) return "SLA breached";
  if (!ticket.dueBy) return "No SLA";
  if (ticket.firstResponseAt) return "Answered in time";
  return `Reply by ${istDateTime(ticket.dueBy)}`;
}

function NewTicketForm({ onClose }: { onClose: () => void }) {
  const me = useMe();
  const [draft, setDraft] = useState<Draft>({ clientId: 0, projectId: null, title: "", body: "", priority: "Normal", source: "Email", requesterName: "", assignedTo: me.id });
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation(() => osFetch<TicketView>("POST", "/api/os/tickets", draft));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined, { onSuccess: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Account"><ClientSelect value={draft.clientId || null} onChange={(id) => setDraft((prev) => ({ ...prev, clientId: id ?? 0, projectId: null }))} /></Field>
        <Field label="Project"><ProjectSelect clientId={draft.clientId || null} value={draft.projectId} onChange={(id) => set("projectId", id)} /></Field>
        <Field label="Requested by"><input value={draft.requesterName} onChange={(e) => set("requesterName", e.target.value)} className={inputClass} maxLength={100} /></Field>
        <Field label="Came in by">
          <select value={draft.source} onChange={(e) => set("source", e.target.value as Draft["source"])} className={inputClass}>{TICKET_SOURCES.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <Field label="Priority">
          <select value={draft.priority} onChange={(e) => set("priority", e.target.value as Draft["priority"])} className={inputClass}>{TICKET_PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
        </Field>
        <Field label="Owner"><AssigneePicker value={draft.assignedTo} onChange={(id) => set("assignedTo", id)} /></Field>
      </div>
      <Field label="Title"><input required minLength={2} maxLength={160} value={draft.title} onChange={(e) => set("title", e.target.value)} className={inputClass} /></Field>
      <Field label="Details"><textarea rows={4} maxLength={4000} value={draft.body} onChange={(e) => set("body", e.target.value)} className={inputClass} /></Field>
      <p className="text-xs t-muted">The SLA clock uses the account's active care plan. Without a plan the ticket has no SLA.</p>
      <FormError error={save.error} />
      <Actions><button disabled={save.isPending || !draft.clientId} className={primaryButton}>Open ticket</button></Actions>
    </form>
  );
}

function LogForm({ ticket }: { ticket: TicketView }) {
  const [text, setText] = useState("");
  const [visibleToClient, setVisible] = useState(false);
  const [minutes, setMinutes] = useState(0);
  const add = useOsMutation(() => osFetch("POST", `/api/os/tickets/${ticket.id}/log`, { text, visibleToClient, minutes }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate(undefined, { onSuccess: () => { setText(""); setMinutes(0); setVisible(false); } });
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <textarea rows={3} required maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} className={inputClass} placeholder="What was done or asked" aria-label="Note" />
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2 t-secondary"><input type="checkbox" checked={visibleToClient} onChange={(e) => setVisible(e.target.checked)} /> Visible to the client in the portal</label>
        <label className="flex items-center gap-2 t-secondary">Minutes <input type="number" min={0} max={1440} value={minutes || ""} onChange={(e) => setMinutes(Number(e.target.value))} className={`${inputClass} !w-24`} /></label>
        <button disabled={add.isPending || !text.trim()} className={`${primaryButton} ml-auto`}>Add note</button>
      </div>
      <FormError error={add.error} />
    </form>
  );
}

function TicketDetail({ ticket, onClose }: { ticket: TicketView; onClose: () => void }) {
  const me = useMe();
  const { data: plans } = useCarePlans(ticket.clientId);
  const [status, setStatus] = useState(ticket.status);
  const [priority, setPriority] = useState(ticket.priority);
  const [assignedTo, setAssignedTo] = useState(ticket.assignedTo);
  const [carePlanId, setCarePlanId] = useState(ticket.carePlanId);
  const save = useOsMutation(() => osFetch("PATCH", `/api/os/tickets/${ticket.id}`, { status, priority, assignedTo, carePlanId }));
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/tickets/${ticket.id}`));
  const admin = me.role === "owner" || me.role === "admin";
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge tone={statusTone[ticket.status]}>{ticket.status}</Badge>
        <Badge tone={ticket.breached ? "bad" : "default"}>{slaText(ticket)}</Badge>
        <Badge>{formatMinutes(ticket.minutes)} logged</Badge>
        <span className="t-muted">{ticket.clientName} · {ticket.source}{ticket.requesterName && ` · ${ticket.requesterName}`} · opened {istDateTime(ticket.openedAt)}</span>
      </div>
      {ticket.body && <p className="whitespace-pre-line rounded-xl border border-white/10 p-4 text-sm t-secondary">{ticket.body}</p>}
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Status"><select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={inputClass}>{TICKET_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Priority"><select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} className={inputClass}>{TICKET_PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Owner"><AssigneePicker value={assignedTo} onChange={setAssignedTo} /></Field>
        <Field label="Care plan">
          <select value={carePlanId ?? ""} onChange={(e) => setCarePlanId(e.target.value ? Number(e.target.value) : null)} className={inputClass}>
            <option value="">No plan (no SLA)</option>
            {plans?.plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.tier} · {plan.status}</option>)}
          </select>
        </Field>
      </div>
      <FormError error={save.error || remove.error} />
      <Actions>
        {admin && <button type="button" onClick={() => confirm("Delete this ticket? This cannot be undone.") && remove.mutate(undefined, { onSuccess: onClose })} className={dangerButton}>Delete</button>}
        <button onClick={() => save.mutate(undefined)} disabled={save.isPending} className={primaryButton}>Save changes</button>
      </Actions>
      <section className="space-y-3 border-t border-white/10 pt-4">
        <h3 className="text-xs uppercase tracking-[0.15em] t-muted">Log</h3>
        <LogForm ticket={ticket} />
        {ticket.log.length === 0 ? (
          <Empty>No notes yet. The first note counts as the first response.</Empty>
        ) : (
          <ol className="space-y-3 border-l border-white/10 pl-4">
            {[...ticket.log].reverse().map((entry, index) => (
              <li key={`${entry.at}-${index}`}>
                <p className="text-[11px] t-muted">{entry.by} · {istDateTime(entry.at)}{entry.minutes ? ` · ${formatMinutes(entry.minutes)}` : ""}{entry.visibleToClient ? " · visible to client" : ""}</p>
                <p className="whitespace-pre-line text-sm t-secondary">{entry.text}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

const matches = (ticket: TicketView, filter: Filter) =>
  filter === "all" || (filter === "open" ? ticket.status === "Open" : filter === "waiting" ? ticket.status === "Waiting on client" : ticket.status === "Resolved");

/** The ticket queue. `openId` comes from /admin/care/:id so bell and search links open the ticket. */
export function TicketsSection({ openId, onCloseRecord }: { openId: number | null; onCloseRecord: () => void }) {
  const { data: rows = [], isLoading } = useTickets();
  const { data: team } = useTeam();
  const { data: linked, error: linkError } = useTicket(openId);
  const [, navigate] = useLocation();
  const [filter, setFilter] = useState<Filter>("open");
  const [adding, setAdding] = useState(false);
  const shown = useMemo(() => rows.filter((ticket) => matches(ticket, filter)), [rows, filter]);
  const unresolved = rows.filter((ticket) => ticket.status !== "Resolved");
  const opened = openId === null ? null : (rows.find((ticket) => ticket.id === openId) ?? linked ?? null);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Open" value={rows.filter((t) => t.status === "Open").length} />
        <Stat label="Waiting on client" value={rows.filter((t) => t.status === "Waiting on client").length} />
        <Stat label="SLA breached" value={unresolved.filter((t) => t.breached).length} tone={unresolved.some((t) => t.breached) ? "warn" : "default"} hint="Unresolved tickets" />
        <Stat label="Minutes logged" value={formatMinutes(unresolved.reduce((sum, t) => sum + t.minutes, 0))} hint="On unresolved tickets" />
      </div>
      <Panel
        title="Tickets"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {(["open", "waiting", "resolved", "all"] as const).map((value) => (
              <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)} className="filter-pill capitalize">{value === "waiting" ? "Waiting" : value}</button>
            ))}
            <button onClick={() => setAdding(true)} className={primaryButton}>New ticket</button>
          </div>
        }
      >
        {isLoading ? (
          <p className="t-muted">Loading…</p>
        ) : shown.length === 0 ? (
          <Empty>No tickets here.</Empty>
        ) : (
          <ul className="divide-y divide-white/5">
            {shown.map((ticket) => (
              <li key={ticket.id}>
                <button onClick={() => navigate(recordHref("care", ticket.id))} className="flex w-full flex-wrap items-center gap-3 py-3 text-left text-sm">
                  <span className="min-w-0 flex-1 t-primary">
                    {ticket.title}
                    <span className="block truncate text-xs t-muted">{ticket.clientName} · {nameOf(team, ticket.assignedTo)} · {istDateTime(ticket.openedAt)}</span>
                  </span>
                  {ticket.priority !== "Normal" && <Badge tone={priorityTone[ticket.priority]}>{ticket.priority}</Badge>}
                  {ticket.breached && ticket.status !== "Resolved" && <Badge tone="bad">SLA breached</Badge>}
                  <Badge tone={statusTone[ticket.status]}>{ticket.status}</Badge>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Modal open={adding} onClose={() => setAdding(false)} title="New ticket" wide>
        {adding && <NewTicketForm onClose={() => setAdding(false)} />}
      </Modal>
      <Modal open={openId !== null} onClose={onCloseRecord} title={opened?.title ?? "Ticket"} wide>
        {opened ? <TicketDetail key={`${opened.id}-${opened.updatedAt}`} ticket={opened} onClose={onCloseRecord} /> : linkError ? <FormError error={linkError} /> : <p className="t-muted">Loading…</p>}
      </Modal>
    </div>
  );
}
