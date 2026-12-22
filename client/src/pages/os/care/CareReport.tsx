import { useState } from "react";
import { formatMinutes } from "@shared/care";
import { useCarePlans, useCareReport } from "@/lib/care-api";
import { Empty, Field, FormError, inputClass, Panel, Stat } from "../ui";
import { todayIst } from "./parts";

function ReportFor({ planId, month }: { planId: number; month: string }) {
  const { data, isLoading, error } = useCareReport(planId, month);
  if (isLoading) return <p className="t-muted">Loading…</p>;
  if (error || !data) return <FormError error={error} />;
  const over = data.minutesIncluded > 0 && data.minutesUsed > data.minutesIncluded;
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
      <Stat label="Tickets" value={data.ticketCount} hint={`${data.resolved} resolved`} />
      <Stat label="Median first response" value={formatMinutes(data.medianFirstResponseMinutes)} />
      <Stat label="SLA breaches" value={data.breaches} tone={data.breaches ? "warn" : "good"} />
      <Stat
        label="Minutes used"
        value={`${formatMinutes(data.minutesUsed)}`}
        hint={data.minutesIncluded ? `of ${formatMinutes(data.minutesIncluded)} included` : "No minutes included"}
        tone={over ? "warn" : "default"}
      />
    </div>
  );
}

/** Monthly care report per client plan: what the owner reviews before the care invoice goes out. */
export function CareReportSection() {
  const { data } = useCarePlans();
  const plans = data?.plans ?? [];
  const [planId, setPlanId] = useState<number | null>(null);
  const [month, setMonth] = useState(todayIst().slice(0, 7));
  const selected = planId ?? plans[0]?.id ?? null;
  return (
    <Panel title="Monthly care report">
      {plans.length === 0 ? (
        <Empty>Add a care plan to see its monthly report.</Empty>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-3">
            <Field label="Plan">
              <select value={selected ?? ""} onChange={(e) => setPlanId(Number(e.target.value))} className={inputClass}>
                {plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.clientName} · {plan.tier}</option>)}
              </select>
            </Field>
            <Field label="Month"><input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className={inputClass} /></Field>
          </div>
          {selected !== null && <ReportFor planId={selected} month={month} />}
          <p className="text-xs t-muted">Counts tickets opened in the month (India time) on this plan, plus the account's tickets with no plan. Minutes are each ticket's total.</p>
        </div>
      )}
    </Panel>
  );
}
