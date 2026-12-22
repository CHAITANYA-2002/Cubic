import { useState } from "react";
import type { SequenceEntity, SequenceRunView } from "@shared/outreach";
import { formatDate, osFetch, useOsMutation } from "@/lib/os-api";
import { useSequenceRuns, useSequences } from "@/lib/outreach-api";
import { Badge, FormError, ghostButton, inputClass } from "../ui";

type Props = { entity: SequenceEntity; id: number; suggest?: string };

function LiveRun({ run }: { run: SequenceRunView }) {
  const stop = useOsMutation(() => osFetch("POST", `/api/os/sequences/runs/${run.id}/stop`, { reason: "Stopped by hand" }));
  const total = run.openTasks + run.doneTasks;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <Badge tone="info">{run.name} · {run.doneTasks}/{total} done</Badge>
      {run.nextDue && <span className="t-muted">Next: {run.nextTitle} ({formatDate(run.nextDue)})</span>}
      <button type="button" disabled={stop.isPending} onClick={() => confirm(`Stop ${run.name}? Its unfinished tasks are removed.`) && stop.mutate(undefined)} className="text-red-300/80 hover:text-red-300">
        Stop
      </button>
      <FormError error={stop.error} />
    </div>
  );
}

/**
 * Shows the sequences running on a record and starts one (dated tasks for the record's owner).
 * `suggest` preselects a sequence key.
 */
export function SequenceButton({ entity, id, suggest }: Props): JSX.Element | null {
  const { data: defs = [] } = useSequences();
  const { data: runs = [] } = useSequenceRuns({ entity, entityId: id, live: true });
  const usable = defs.filter((def) => def.entities.includes(entity) && !runs.some((run) => run.sequenceKey === def.key));
  const [key, setKey] = useState(suggest ?? "");
  const chosen = usable.find((def) => def.key === key)?.key ?? usable[0]?.key ?? "";
  const start = useOsMutation(() => osFetch("POST", "/api/os/sequences/start", { key: chosen, entity, entityId: id }));

  return (
    <div className="space-y-2">
      {runs.map((run) => <LiveRun key={run.id} run={run} />)}
      {usable.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Sequence" value={chosen} onChange={(e) => setKey(e.target.value)} className={`${inputClass} !w-auto`}>
            {usable.map((def) => <option key={def.key} value={def.key}>{def.name}</option>)}
          </select>
          <button type="button" disabled={start.isPending || !chosen} onClick={() => start.mutate(undefined)} className={ghostButton}>
            {start.isPending ? "Starting…" : "Start sequence"}
          </button>
        </div>
      )}
      <FormError error={start.error} />
    </div>
  );
}
