import { useState, type FormEvent } from "react";
import type { Project } from "@shared/os";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { Field, FormError, inputClass, primaryButton } from "../ui";

type Draft = { attendees: string; decisions: string; actions: string; createTasks: boolean };
const blank: Draft = { attendees: "", decisions: "", actions: "", createTasks: true };
const lines = (value: string) => value.split("\n").map((line) => line.trim()).filter(Boolean);

/** The meeting template: attendees, decisions, action items. Logged on the project timeline. */
export function meetingText(draft: Pick<Draft, "attendees" | "decisions" | "actions">): string {
  const section = (title: string, items: string[]) => (items.length ? `${title}:\n${items.map((item) => `- ${item}`).join("\n")}` : "");
  return [draft.attendees.trim() && `Attendees: ${draft.attendees.trim()}`, section("Decisions", lines(draft.decisions)), section("Action items", lines(draft.actions))]
    .filter(Boolean)
    .join("\n\n");
}

export function MeetingNote({ project }: { project: Project }) {
  const [draft, setDraft] = useState<Draft>(blank);
  const save = useOsMutation(async (value: Draft) => {
    await osFetch("POST", `/api/os/timeline/project/${project.id}`, { kind: "meeting", text: meetingText(value) });
    if (!value.createTasks) return;
    for (const title of lines(value.actions)) {
      await osFetch("POST", "/api/os/tasks", { title: title.slice(0, 240), entity: "project", entityId: project.id, entityLabel: project.name });
    }
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(draft, { onSuccess: () => setDraft(blank) });
  };
  const empty = !meetingText(draft);
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-white/10 p-4">
      <p className="text-xs font-semibold uppercase tracking-wider t-muted">Meeting notes</p>
      <Field label="Attendees"><input value={draft.attendees} onChange={(e) => setDraft({ ...draft, attendees: e.target.value })} className={inputClass} placeholder="Names, comma separated" /></Field>
      <Field label="Decisions" hint="One per line"><textarea rows={3} value={draft.decisions} onChange={(e) => setDraft({ ...draft, decisions: e.target.value })} className={inputClass} /></Field>
      <Field label="Action items" hint="One per line"><textarea rows={3} value={draft.actions} onChange={(e) => setDraft({ ...draft, actions: e.target.value })} className={inputClass} /></Field>
      <label className="flex items-center gap-2 text-xs t-muted">
        <input type="checkbox" checked={draft.createTasks} onChange={(e) => setDraft({ ...draft, createTasks: e.target.checked })} /> Create a task for each action item
      </label>
      <FormError error={save.error} />
      <div className="flex justify-end"><button disabled={empty || save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Log meeting"}</button></div>
    </form>
  );
}
