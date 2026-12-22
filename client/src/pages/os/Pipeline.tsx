import { useState } from "react";
import { useLocation } from "wouter";
import { daysInStage, dealCsvRows, isStaleInStage } from "@shared/accounts";
import { formatMoney } from "@shared/money";
import { DEAL_STAGES, todayIso, type Deal } from "@shared/os";
import { crmFetch, useDealStats, winDeal } from "@/lib/crm-api";
import { formatDate, formatInr, saveBlob, toCsv, useOsMutation, useOsState, type OsState } from "@/lib/os-api";
import { recordHref, useCloseRecord, useRecordId } from "@/lib/record-link";
import { isAdminRole, nameOf, useMe, useTeam, type TeamMember } from "@/lib/workspace-api";
import { DealForm } from "./accounts/DealForm";
import { LostDialog } from "./accounts/DealStageControls";
import { Badge, FormError, ghostButton, inputClass, Modal, primaryButton, Stat } from "./ui";

const dealValue = (deal: Deal) => (deal.currency === "INR" ? formatInr(deal.valueInr) : `${formatMoney(deal.valueForeign, deal.currency)} ≈ ${formatInr(deal.valueInr)}`);

/** Won deals are closed once a project exists; roles that cannot see projects treat every won deal as closed. */
function projectCheck(state: OsState, canSeeProjects: boolean) {
  return (deal: Deal) => deal.stage === "Won" && (!canSeeProjects || state.projects.some((project) => project.dealId === deal.id));
}

type CardProps = { deal: Deal; team: TeamMember[] | undefined; now: Date; onOpen: () => void; onStage: (stage: Deal["stage"]) => void };

function DealCard({ deal, team, now, onOpen, onStage }: CardProps) {
  const today = todayIso(now);
  const open = deal.stage !== "Won" && deal.stage !== "Lost";
  const due = open && (!deal.nextActionDate || deal.nextActionDate <= today);
  const days = daysInStage(deal, now);
  return (
    <div className="rounded-xl border border-white/10 bg-black/30 p-3">
      <button onClick={onOpen} className="block w-full text-left">
        <p className="text-sm t-primary">{deal.title}</p>
        <p className="mt-1 text-xs t-muted">{dealValue(deal)} · {deal.probability}% · {nameOf(team, deal.assignedTo)}</p>
        {deal.nextAction && <p className="mt-2 text-xs t-secondary">→ {deal.nextAction}</p>}
      </button>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap gap-1">
          {due ? <Badge tone="warn">Due {deal.nextActionDate ? formatDate(deal.nextActionDate) : "—"}</Badge> : <span className="text-[11px] t-muted">{formatDate(deal.nextActionDate)}</span>}
          {open && <Badge tone={isStaleInStage(deal, now) ? "bad" : "default"}>{days}d in stage</Badge>}
        </span>
        <select aria-label="Move stage" value={deal.stage} onChange={(e) => onStage(e.target.value as Deal["stage"])} className="rounded-lg border border-white/10 bg-transparent px-1.5 py-1 text-[11px] t-muted">
          {DEAL_STAGES.map((s) => <option key={s} className="bg-black">{s}</option>)}
        </select>
      </div>
    </div>
  );
}

export default function PipelineView() {
  const me = useMe();
  const { data: stateData, isLoading } = useOsState();
  const { data: team } = useTeam();
  const { data: stats } = useDealStats();
  const [, navigate] = useLocation();
  const openId = useRecordId();
  const closeRecord = useCloseRecord("pipeline");
  const [creating, setCreating] = useState(false);
  const [losing, setLosing] = useState<Deal | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [owner, setOwner] = useState("all");
  const move = useOsMutation(({ id, stage }: { id: number; stage: Deal["stage"] }) => crmFetch("PATCH", `/api/os/deals/${id}`, { stage }));
  const win = useOsMutation((id: number) => winDeal(id));

  if (isLoading || !stateData) return <p className="t-muted">Loading…</p>;
  const deals = stateData.deals.filter((deal) => owner === "all" || (owner === "mine" ? deal.assignedTo === me.id : String(deal.assignedTo) === owner));
  const hasProject = projectCheck(stateData, me.areas.includes("projects") || me.areas.includes("invoices"));
  const now = new Date();
  const stages = DEAL_STAGES.filter((stage) => showClosed || (stage !== "Won" && stage !== "Lost"));
  const open = deals.filter((deal) => deal.stage !== "Won" && deal.stage !== "Lost");
  const total = open.reduce((sum, deal) => sum + deal.valueInr, 0);
  const weighted = open.reduce((sum, deal) => sum + (deal.valueInr * deal.probability) / 100, 0);
  const editing = openId === null ? null : stateData.deals.find((deal) => deal.id === openId) ?? null;
  const accountNames = new Map(stateData.clients.map((client) => [client.id, client.company || client.name]));

  // Won goes through the win flow and Lost asks for a reason; everything else is a plain move.
  const changeStage = (deal: Deal, stage: Deal["stage"]) => {
    if (stage === deal.stage) return;
    if (stage === "Won") return win.mutate(deal.id);
    if (stage === "Lost") return setLosing(deal);
    move.mutate({ id: deal.id, stage });
  };
  const closeForm = () => (creating ? setCreating(false) : closeRecord());

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label mb-2">Revenue</p>
          <h1 className="text-3xl t-primary">Pipeline</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Owner" value={owner} onChange={(e) => setOwner(e.target.value)} className={`${inputClass} !w-auto`}>
            <option value="all">Everyone</option>
            <option value="mine">Mine</option>
            {isAdminRole(me.role) && team?.filter((member) => member.id !== me.id).map((member) => <option key={member.id} value={String(member.id)}>{member.name}</option>)}
          </select>
          <button onClick={() => setShowClosed(!showClosed)} className={ghostButton}>{showClosed ? "Hide closed" : "Show won / lost"}</button>
          <button onClick={() => saveBlob(new Blob([toCsv(dealCsvRows(deals, accountNames))], { type: "text/csv" }), `cubic-deals-${todayIso()}.csv`)} className={ghostButton}>Export CSV</button>
          <button onClick={() => setCreating(true)} className={primaryButton}>New deal</button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat label="Open deals" value={open.length} />
        <Stat label="Pipeline" value={formatInr(total)} hint="INR equivalent" />
        <Stat label="Weighted" value={formatInr(Math.round(weighted))} hint="Value × probability" />
        <Stat label="Win rate (90 days)" value={stats ? `${stats.winRate90}%` : "—"} hint={stats ? `${stats.won90} won · ${stats.lost90} lost` : undefined} />
      </div>

      <FormError error={move.error || win.error} />

      <div className="flex gap-4 overflow-x-auto pb-4">
        {stages.map((stage) => {
          const column = deals.filter((deal) => deal.stage === stage);
          return (
            <div key={stage} className="w-72 shrink-0 rounded-2xl border border-white/10 bg-white/[0.02]">
              <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
                <p className="text-sm font-semibold t-primary">{stage}</p>
                <span className="text-xs t-muted">{column.length} · {formatInr(column.reduce((s, d) => s + d.valueInr, 0))}</span>
              </div>
              <div className="space-y-2 p-3">
                {column.map((deal) => (
                  <DealCard key={deal.id} deal={deal} team={team} now={now} onOpen={() => navigate(recordHref("pipeline", deal.id))} onStage={(next) => changeStage(deal, next)} />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={creating || openId !== null} onClose={closeForm} title={creating ? "New deal" : editing ? "Edit deal" : "Deal"} wide>
        {creating && <DealForm deal={null} hasProject={false} onClose={closeForm} />}
        {!creating && editing && <DealForm key={editing.id} deal={editing} hasProject={hasProject(editing)} onClose={closeForm} />}
        {!creating && openId !== null && !editing && <p className="text-sm t-muted">This deal is not in your pipeline view.</p>}
      </Modal>
      <LostDialog deal={losing} onClose={() => setLosing(null)} />
    </div>
  );
}
