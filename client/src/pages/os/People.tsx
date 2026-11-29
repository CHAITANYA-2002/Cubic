import { useMemo, useState } from "react";
import { isOnPayroll, PERSON_STATUSES, type Person } from "@shared/company";
import { formatDate, formatInr, saveBlob, toCsv } from "@/lib/os-api";
import { usePeople } from "@/lib/workspace-api";
import { PersonForm } from "./company/PersonForm";
import { progress } from "./company/shared";
import { Badge, Empty, ghostButton, inputClass, Modal, Panel, primaryButton, Stat } from "./ui";

const STATUS_TONE: Record<Person["status"], "default" | "good" | "warn" | "bad" | "info"> = {
  Onboarding: "info",
  Active: "good",
  "On notice": "warn",
  Exited: "bad",
};

export default function PeopleView() {
  const { data: people = [], isLoading } = usePeople();
  const [status, setStatus] = useState<Person["status"] | "current">("current");
  const [editing, setEditing] = useState<Person | null | "new">(null);

  const current = people.filter(isOnPayroll);
  const shown = useMemo(() => people.filter((person) => (status === "current" ? isOnPayroll(person) : person.status === status)), [people, status]);
  const payroll = current.reduce((sum, person) => sum + person.monthlyPayInr, 0);
  const onboarding = people.filter((person) => person.status === "Onboarding");
  const onNotice = people.filter((person) => person.status === "On notice");
  const departments = new Set(current.map((person) => person.department).filter(Boolean));

  const exportCsv = () => {
    const rows = people.map((p) => [p.name, p.title, p.department, p.type, p.status, p.email, p.phone, p.startDate, p.endDate, p.monthlyPayInr, p.exitType]);
    saveBlob(new Blob([toCsv([["Name", "Title", "Department", "Type", "Status", "Email", "Phone", "Start", "End", "Monthly pay (INR)", "Exit"], ...rows])], { type: "text/csv" }), "cubic-people.csv");
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label mb-2">Company</p>
          <h1 className="text-3xl t-primary">People</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={`${inputClass} !w-auto`}>
            <option value="current">Current team</option>
            {PERSON_STATUSES.map((value) => <option key={value}>{value}</option>)}
          </select>
          <button onClick={exportCsv} className={ghostButton}>Export CSV</button>
          <button onClick={() => setEditing("new")} className={primaryButton}>Add person</button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Headcount" value={current.length} hint={`${departments.size} departments`} />
        <Stat label="Monthly payroll" value={formatInr(payroll)} hint={`${formatInr(payroll * 12)} a year`} />
        <Stat label="Onboarding" value={onboarding.length} hint="Checklist not finished" tone={onboarding.length > 0 ? "warn" : "default"} />
        <Stat label="On notice" value={onNotice.length} hint="Offboarding in progress" tone={onNotice.length > 0 ? "warn" : "default"} />
      </div>

      <Panel>
        {isLoading ? (
          <p className="t-muted">Loading…</p>
        ) : shown.length === 0 ? (
          <Empty>{people.length === 0 ? "No one here yet. Add yourself and your team, or hire from the Hiring tab." : "No one with this status."}</Empty>
        ) : (
          <ul className="divide-y divide-white/5">
            {shown.map((person) => {
              const checklist = person.status === "On notice" || person.status === "Exited" ? person.offboarding : person.onboarding;
              return (
                <li key={person.id}>
                  <button onClick={() => setEditing(person)} className="flex w-full flex-wrap items-center gap-3 py-3 text-left text-sm">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold t-primary" aria-hidden="true">
                      {person.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="t-primary">{person.name}</span>
                      <span className="block truncate text-xs t-muted">{[person.title, person.department, person.type].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="text-xs t-muted">{person.status === "Exited" || person.status === "On notice" ? `Last day ${formatDate(person.endDate)}` : person.startDate ? `Since ${formatDate(person.startDate)}` : ""}</span>
                    {checklist.length > 0 && person.status !== "Active" && <span className="text-xs t-secondary">✓ {progress(checklist)}</span>}
                    <span className="w-24 text-right text-xs t-secondary">{person.monthlyPayInr ? `${formatInr(person.monthlyPayInr)}/mo` : ""}</span>
                    <Badge tone={STATUS_TONE[person.status]}>{person.status}</Badge>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add person" : editing?.name ?? "Person"} wide>
        {editing !== null && <PersonForm person={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}
