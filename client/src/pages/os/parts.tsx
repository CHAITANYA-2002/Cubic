import { useState, type FormEvent } from "react";
import { Handshake, Mail, MessageCircle, NotebookPen, Phone, Share2, Users, Zap } from "lucide-react";
import { TIMELINE_KINDS, type TimelineEntity } from "@shared/crm";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { isAdminRole, istDateTime, nameOf, useMe, useTeam, useTimeline } from "@/lib/workspace-api";
import { Empty, FormError, inputClass, primaryButton } from "./ui";

const KIND_ICON = { note: NotebookPen, call: Phone, email: Mail, whatsapp: MessageCircle, meeting: Users, referral_ask: Handshake, referral_out: Share2, system: Zap } as const;
export const KIND_LABEL: Record<string, string> = {
  note: "Note",
  call: "Call",
  email: "Email",
  whatsapp: "WhatsApp",
  meeting: "Meeting",
  referral_ask: "Referral ask",
  referral_out: "Referred out",
  system: "Update",
};

/** The "log what just happened" box for one lead, deal, account or project. */
export function TimelineForm({ entity, id }: { entity: TimelineEntity; id: number }) {
  const [kind, setKind] = useState<(typeof TIMELINE_KINDS)[number]>("note");
  const [text, setText] = useState("");
  const add = useOsMutation((body: { kind: string; text: string }) => osFetch("POST", `/api/os/timeline/${entity}/${id}`, body));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    add.mutate({ kind, text }, { onSuccess: () => setText("") });
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Entry type">
        {TIMELINE_KINDS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
            className={`rounded-full border px-3 py-1 text-xs ${kind === value ? "border-white/40 bg-white/10 t-primary" : "border-white/10 t-muted"}`}
          >
            {KIND_LABEL[value]}
          </button>
        ))}
      </div>
      <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} className={inputClass} placeholder="What happened? e.g. Called — wants a quote by Friday" aria-label="Timeline entry" />
      <div className="flex justify-end">
        <button disabled={add.isPending || !text.trim()} className={primaryButton}>{add.isPending ? "Saving…" : "Log it"}</button>
      </div>
      <FormError error={add.error} />
    </form>
  );
}

type Entry = { id: number; kind: string; userName: string; at: string; text: string; label?: string };

/** A vertical history list. `label` (merged account timelines) names the record each line came from. */
export function TimelineEntries({ entries, loading }: { entries: Entry[]; loading?: boolean }) {
  if (loading) return <p className="text-sm t-muted">Loading…</p>;
  if (entries.length === 0) return <Empty>No history yet.</Empty>;
  return (
    <ol className="space-y-3 border-l border-white/10 pl-4">
      {entries.map((entry) => {
        const Icon = KIND_ICON[entry.kind as keyof typeof KIND_ICON] ?? Zap;
        return (
          <li key={entry.id} className="relative">
            <span className="absolute -left-[25px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#111113]"><Icon className="h-3 w-3 t-muted" /></span>
            <p className="text-[11px] t-muted">
              {KIND_LABEL[entry.kind] ?? entry.kind} · {entry.userName} · {istDateTime(entry.at)}
              {entry.label ? ` · ${entry.label}` : ""}
            </p>
            <p className="mt-0.5 whitespace-pre-line text-sm t-secondary">{entry.text}</p>
          </li>
        );
      })}
    </ol>
  );
}

/** Running history of a lead, deal, client or project, with a box to log what just happened. */
export function TimelinePanel({ entity, id }: { entity: TimelineEntity; id: number }) {
  const { data = [], isLoading } = useTimeline(entity, id);
  return (
    <div className="space-y-4">
      <TimelineForm entity={entity} id={id} />
      <TimelineEntries entries={data} loading={isLoading} />
    </div>
  );
}

/** Owners and admins pick anyone; others can take a record or release it. */
export function AssigneeSelect({ value, onChange, label = "Assigned to" }: { value: number | null; onChange: (id: number | null) => void; label?: string }) {
  const me = useMe();
  const { data: team = [] } = useTeam();
  const options = isAdminRole(me.role) ? team : team.filter((member) => member.id === me.id || member.id === value);
  return (
    <select aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={`${inputClass} !w-auto`}>
      <option value="">Unassigned</option>
      {options.map((member) => (
        <option key={member.id} value={member.id}>{member.id === me.id ? `${member.name} (me)` : member.name}</option>
      ))}
    </select>
  );
}

export function AssigneeName({ id }: { id: number | null }) {
  const { data: team } = useTeam();
  return <>{nameOf(team, id)}</>;
}
