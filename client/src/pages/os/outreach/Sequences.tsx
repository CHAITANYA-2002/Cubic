import { useState } from "react";
import { Link } from "wouter";
import type { SequenceRunView } from "@shared/outreach";
import { formatDate, osFetch, useOsMutation } from "@/lib/os-api";
import { useSequenceRuns, useSequences } from "@/lib/outreach-api";
import { recordHref } from "@/lib/record-link";
import { Badge, Empty, FormError, inputClass, Panel } from "../ui";

const ENTITY_TAB = { lead: "leads", deal: "pipeline", client: "clients", project: "projects" } as const;

function RunRow({ run }: { run: SequenceRunView }) {
  const stop = useOsMutation(() => osFetch("POST", `/api/os/sequences/runs/${run.id}/stop`, { reason: "Stopped by hand" }));
  const live = run.stoppedAt === "";
  return (
    <li className="flex flex-wrap items-center gap-2 py-3 text-sm">
      <Link href={recordHref(ENTITY_TAB[run.entity], run.entityId)} className="font-medium t-primary hover:underline">{run.label}</Link>
      <Badge tone={live ? "info" : "default"}>{run.name}</Badge>
      <span className="text-xs t-muted">
        {run.doneTasks}/{run.doneTasks + run.openTasks} done · started {formatDate(run.startedAt)}
        {live ? (run.nextDue ? ` · next: ${run.nextTitle} (${formatDate(run.nextDue)})` : "") : ` · stopped ${formatDate(run.stoppedAt)}: ${run.stopReason}`}
      </span>
      {live && (
        <button disabled={stop.isPending} onClick={() => confirm(`Stop ${run.name} for ${run.label}? Its unfinished tasks are removed.`) && stop.mutate(undefined)} className="ml-auto text-xs text-red-300/80 hover:text-red-300">
          Stop
        </button>
      )}
      <FormError error={stop.error} />
    </li>
  );
}

/** Read-only sequence definitions plus every run, live first. */
export default function Sequences() {
  const { data: defs = [] } = useSequences();
  const [show, setShow] = useState("live");
  const { data: runs = [], isLoading } = useSequenceRuns({ live: show === "live" });
  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-3">
        {defs.map((def) => (
          <Panel key={def.key} title={def.name}>
            <p className="mb-3 text-xs t-muted">{def.description} Runs on: {def.entities.join(", ")}.</p>
            <ol className="space-y-1.5 text-sm">
              {def.steps.map((step) => (
                <li key={step.title} className="flex gap-2">
                  <span className="w-12 shrink-0 text-xs t-muted">{step.offsetDays === 0 ? "Day 0" : `+${step.offsetDays}d`}</span>
                  <span className="t-secondary">{step.title}</span>
                </li>
              ))}
            </ol>
          </Panel>
        ))}
      </div>
      <Panel
        title="Runs"
        action={
          <select aria-label="Which runs" value={show} onChange={(e) => setShow(e.target.value)} className={`${inputClass} !w-auto`}>
            <option value="live">Running</option>
            <option value="all">All (latest 200)</option>
          </select>
        }
      >
        <p className="mb-2 text-xs t-muted">After-delivery and 90-day reactivation runs start by themselves once a day; cold runs stop when the target replies or a deal moves past Lead.</p>
        {isLoading ? <p className="text-sm t-muted">Loading…</p> : runs.length === 0 ? <Empty>No runs.</Empty> : <ul className="divide-y divide-white/5">{runs.map((run) => <RunRow key={run.id} run={run} />)}</ul>}
      </Panel>
    </div>
  );
}
