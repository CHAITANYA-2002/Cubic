import { useMemo, useState } from "react";
import { CANDIDATE_STAGES, OPEN_CANDIDATE_STAGES, type Candidate, type Opening } from "@shared/company";
import { todayIso } from "@shared/os";
import { formatDate, osFetch, useOsMutation } from "@/lib/os-api";
import { useCandidates, useOpenings } from "@/lib/workspace-api";
import { CandidateForm, OpeningForm } from "./company/HiringForms";
import { payRange } from "./company/shared";
import { Badge, Empty, ghostButton, inputClass, Modal, Panel, primaryButton, Stat } from "./ui";

const STAGE_TONE: Record<string, "default" | "good" | "warn" | "bad" | "info"> = {
  Applied: "default",
  Screening: "info",
  Interview: "info",
  Assignment: "warn",
  Offer: "warn",
  Hired: "good",
  Rejected: "bad",
};

function CandidateCard({ candidate, opening, onOpen }: { candidate: Candidate; opening?: Opening; onOpen: () => void }) {
  const move = useOsMutation((stage: string) => osFetch("PATCH", `/api/os/candidates/${candidate.id}`, { stage }));
  const index = CANDIDATE_STAGES.indexOf(candidate.stage);
  const next = CANDIDATE_STAGES[index + 1];
  const overdue = candidate.nextStepDate && candidate.nextStepDate < todayIso();
  return (
    <li className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <button onClick={onOpen} className="w-full text-left">
        <p className="text-sm font-medium t-primary">{candidate.name}</p>
        <p className="truncate text-xs t-muted">{opening?.title ?? "Talent pool"} · {candidate.source}</p>
        {candidate.rating > 0 && <p className="mt-1 text-xs text-amber-300">{"★".repeat(candidate.rating)}</p>}
        {candidate.nextStep && (
          <p className={`mt-1 text-xs ${overdue ? "text-amber-300" : "t-secondary"}`}>
            → {candidate.nextStep}{candidate.nextStepDate && ` · ${formatDate(candidate.nextStepDate)}`}
          </p>
        )}
      </button>
      {next && next !== "Hired" && next !== "Rejected" && (
        <button onClick={() => move.mutate(next)} disabled={move.isPending} className="mt-2 text-[11px] t-muted hover:t-primary">Move to {next} →</button>
      )}
    </li>
  );
}

export default function HiringView() {
  const { data: openings = [] } = useOpenings();
  const { data: candidates = [], isLoading } = useCandidates();
  const [openingFilter, setOpeningFilter] = useState<number | "all">("all");
  const [editingOpening, setEditingOpening] = useState<Opening | null | "new">(null);
  const [editingCandidate, setEditingCandidate] = useState<Candidate | null | "new">(null);

  const byId = useMemo(() => new Map(openings.map((opening) => [opening.id, opening])), [openings]);
  const shown = candidates.filter((candidate) => openingFilter === "all" || candidate.openingId === openingFilter);
  const openRoles = openings.filter((opening) => opening.status === "Open");
  const inPipeline = candidates.filter((candidate) => OPEN_CANDIDATE_STAGES.includes(candidate.stage));
  const month = todayIso().slice(0, 7);
  const hiredThisMonth = candidates.filter((candidate) => candidate.stage === "Hired" && candidate.updatedAt.startsWith(month));
  const dueSoon = inPipeline.filter((candidate) => candidate.nextStepDate && candidate.nextStepDate <= todayIso());

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label mb-2">Company</p>
          <h1 className="text-3xl t-primary">Hiring</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setEditingOpening("new")} className={ghostButton}>Add opening</button>
          <button onClick={() => setEditingCandidate("new")} className={primaryButton}>Add candidate</button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Open roles" value={openRoles.length} hint={`${openRoles.reduce((sum, opening) => sum + opening.headcount, 0)} seats to fill`} />
        <Stat label="In pipeline" value={inPipeline.length} hint={`${candidates.filter((c) => c.stage === "Interview").length} at interview`} />
        <Stat label="Next steps due" value={dueSoon.length} tone={dueSoon.length > 0 ? "warn" : "default"} hint="Today or overdue" />
        <Stat label="Hired this month" value={hiredThisMonth.length} tone="good" />
      </div>

      <Panel title="Openings">
        {openings.length === 0 ? (
          <Empty>No openings yet. Add one to start tracking candidates.</Empty>
        ) : (
          <ul className="divide-y divide-white/5">
            {openings.map((opening) => {
              const count = candidates.filter((candidate) => candidate.openingId === opening.id && OPEN_CANDIDATE_STAGES.includes(candidate.stage)).length;
              return (
                <li key={opening.id}>
                  <button onClick={() => setEditingOpening(opening)} className="flex w-full flex-wrap items-center gap-3 py-3 text-left text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="t-primary">{opening.title}</span>
                      <span className="block text-xs t-muted">{[opening.team, opening.type, opening.mode, opening.location].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="text-xs t-muted">{payRange(opening.salaryMinInr, opening.salaryMaxInr)} / mo</span>
                    <span className="text-xs t-secondary">{count} in pipeline</span>
                    <Badge tone={opening.status === "Open" ? "good" : opening.status === "Closed" ? "bad" : "default"}>{opening.status}</Badge>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg t-primary">Candidates</h2>
        <select aria-label="Filter by opening" value={openingFilter} onChange={(e) => setOpeningFilter(e.target.value === "all" ? "all" : Number(e.target.value))} className={`${inputClass} !w-auto`}>
          <option value="all">All openings</option>
          {openings.map((opening) => <option key={opening.id} value={opening.id}>{opening.title}</option>)}
        </select>
      </div>

      {isLoading ? (
        <p className="t-muted">Loading…</p>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {CANDIDATE_STAGES.map((stage) => {
            const column = shown.filter((candidate) => candidate.stage === stage);
            return (
              <section key={stage} className="w-[230px] shrink-0 rounded-2xl border border-white/10 bg-white/[0.02] p-3">
                <header className="mb-3 flex items-center justify-between">
                  <Badge tone={STAGE_TONE[stage]}>{stage}</Badge>
                  <span className="text-xs t-muted">{column.length}</span>
                </header>
                {column.length === 0 ? (
                  <p className="py-4 text-center text-xs t-muted">—</p>
                ) : (
                  <ul className="space-y-2">
                    {column.map((candidate) => (
                      <CandidateCard key={candidate.id} candidate={candidate} opening={candidate.openingId ? byId.get(candidate.openingId) : undefined} onOpen={() => setEditingCandidate(candidate)} />
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      <Modal open={editingOpening !== null} onClose={() => setEditingOpening(null)} title={editingOpening === "new" ? "Add opening" : "Edit opening"} wide>
        {editingOpening !== null && <OpeningForm opening={editingOpening === "new" ? null : editingOpening} onClose={() => setEditingOpening(null)} />}
      </Modal>
      <Modal open={editingCandidate !== null} onClose={() => setEditingCandidate(null)} title={editingCandidate === "new" ? "Add candidate" : "Candidate"} wide>
        {editingCandidate !== null && (
          <CandidateForm
            candidate={editingCandidate === "new" ? null : editingCandidate}
            defaultOpening={openingFilter === "all" ? null : openingFilter}
            onClose={() => setEditingCandidate(null)}
          />
        )}
      </Modal>
    </div>
  );
}
