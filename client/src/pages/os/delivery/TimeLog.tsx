import { useState, type FormEvent } from "react";
import { todayIso, type Project } from "@shared/os";
import { formatDate, osFetch, useOsMutation } from "@/lib/os-api";
import { useTimeEntries } from "@/lib/delivery-api";
import { isAdminRole, useMe } from "@/lib/workspace-api";
import { Empty, FormError, inputClass, primaryButton, Stat } from "../ui";

type Draft = { date: string; hours: number; minutes: number; note: string };
const blank = (): Draft => ({ date: todayIso(), hours: 1, minutes: 0, note: "" });
const hoursLabel = (minutes: number) => `${Math.round((minutes / 60) * 10) / 10} h`;

/** Quick time entry, for margin only. Pricing stays fixed; time is never billed by the hour. */
export function TimeLog({ project }: { project: Project }) {
  const me = useMe();
  const { data = [], isLoading } = useTimeEntries(project.id);
  const [draft, setDraft] = useState<Draft>(blank);
  const add = useOsMutation((body: { date: string; minutes: number; note: string }) => osFetch("POST", `/api/os/projects/${project.id}/time`, body));
  const remove = useOsMutation((id: number) => osFetch("DELETE", `/api/os/time/${id}`));
  const total = data.reduce((sum, entry) => sum + entry.minutes, 0);
  const minutes = Math.round(draft.hours * 60 + draft.minutes);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate({ date: draft.date, minutes, note: draft.note }, { onSuccess: () => setDraft(blank()) });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Logged" value={hoursLabel(total)} />
        <Stat label="Estimate" value={project.estimatedHours ? `${project.estimatedHours} h` : "Not set"} tone={project.estimatedHours && total / 60 > project.estimatedHours ? "warn" : "default"} hint={project.estimatedHours ? `${Math.round((total / 60 / project.estimatedHours) * 100)}% used` : "Set it on Overview"} />
      </div>
      <form onSubmit={submit} className="grid gap-2 sm:grid-cols-[150px_80px_80px_1fr_auto]">
        <input type="date" required value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className={inputClass} aria-label="Date" />
        <input type="number" min={0} max={24} value={draft.hours} onChange={(e) => setDraft({ ...draft, hours: Number(e.target.value) })} className={inputClass} aria-label="Hours" />
        <input type="number" min={0} max={59} step={5} value={draft.minutes} onChange={(e) => setDraft({ ...draft, minutes: Number(e.target.value) })} className={inputClass} aria-label="Minutes" />
        <input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} className={inputClass} placeholder="What you worked on" aria-label="Note" />
        <button disabled={add.isPending || minutes < 1} className={primaryButton}>Log</button>
      </form>
      <FormError error={add.error || remove.error} />
      {isLoading ? <p className="text-sm t-muted">Loading…</p> : data.length === 0 ? <Empty>No time logged yet.</Empty> : (
        <ul className="divide-y divide-white/5 text-sm">
          {data.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 py-2">
              <span className="w-28 text-xs t-muted">{formatDate(entry.date)}</span>
              <span className="w-16 t-primary">{hoursLabel(entry.minutes)}</span>
              <span className="min-w-0 flex-1 truncate t-secondary">{entry.note}<span className="block text-xs t-muted">{entry.userName}</span></span>
              {(entry.userId === me.id || isAdminRole(me.role)) && (
                <button type="button" onClick={() => confirm("Delete this time entry?") && remove.mutate(entry.id)} className="text-xs text-red-300">Delete</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
