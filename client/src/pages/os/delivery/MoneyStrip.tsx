import { useState } from "react";
import type { Project } from "@shared/os";
import { formatInr, osFetch, useOsMutation } from "@/lib/os-api";
import { useDeliverySettings, useProjectMoney } from "@/lib/delivery-api";
import { isAdminRole, useMe } from "@/lib/workspace-api";
import { FormError, ghostButton, inputClass, Stat } from "../ui";
import { money } from "./common";

function HourlyCost() {
  const me = useMe();
  const { data } = useDeliverySettings(true);
  const [value, setValue] = useState<number | null>(null);
  const save = useOsMutation((ownerHourlyCostInr: number) => osFetch("PUT", "/api/os/projects/settings", { ownerHourlyCostInr }));
  if (!data || !isAdminRole(me.role)) return null;
  const current = value ?? data.ownerHourlyCostInr;
  return (
    <div className="flex flex-wrap items-end gap-2 text-xs t-muted">
      <label className="block">
        <span className="mb-1 block">Internal cost per hour (₹), for margin only</span>
        <input type="number" min={0} value={current} onChange={(e) => setValue(Number(e.target.value))} className={`${inputClass} !w-40`} />
      </label>
      <button type="button" disabled={save.isPending || value === null} onClick={() => save.mutate(current, { onSuccess: () => setValue(null) })} className={ghostButton}>Save</button>
      <FormError error={save.error} />
    </div>
  );
}

/** Contract value, approved changes, invoiced and collected, costs, hours and margin. Money roles only. */
export function MoneyStrip({ project }: { project: Project }) {
  const { data, isLoading, error } = useProjectMoney(project.id, true);
  if (isLoading) return <p className="text-sm t-muted">Loading…</p>;
  if (error || !data) return <FormError error={error} />;
  const inr = (value: number | null) => (value === null ? "—" : formatInr(value));
  return (
    <div className="space-y-4">
      {data.missingRate && <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm text-amber-200">No {data.currency} → INR rate is set, so INR figures and margin are hidden. Set it in Settings → Billing.</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Contract value" value={money(data.contractValue, data.currency)} hint="Ex-GST, as agreed" />
        <Stat label="Approved changes" value={money(data.approvedChanges, data.currency)} hint={`Total ${money(data.totalValue, data.currency)}`} />
        <Stat label="Invoiced" value={money(data.invoiced, data.currency)} hint="Issued invoices, incl. GST" />
        <Stat label="Collected" value={money(data.collected, data.currency)} hint={`Incl. TDS withheld · ${money(data.outstanding, data.currency)} outstanding`} tone={data.outstanding > 0 ? "warn" : "default"} />
        <Stat label="Project expenses" value={formatInr(data.expensesInr)} />
        <Stat label="Hours" value={`${data.hours} h`} hint={data.hoursUsedPct === null ? "No estimate set" : `${data.hoursUsedPct}% of ${data.estimatedHours} h`} tone={data.hoursUsedPct !== null && data.hoursUsedPct > 100 ? "warn" : "default"} />
        <Stat label="Internal cost" value={formatInr(data.internalCostInr)} hint={data.missingHourlyCost ? "Set an hourly cost below" : undefined} />
        <Stat label="Margin" value={data.marginPct === null ? "—" : `${data.marginPct}%`} hint={inr(data.marginInr)} tone={data.marginPct !== null && data.marginPct < 30 ? "warn" : "good"} />
        <Stat label="Effective rate" value={data.effectiveRateInr === null ? "—" : `${formatInr(data.effectiveRateInr)}/h`} hint={data.hours === 0 ? "Log time to see it" : "Value less expenses, per hour"} />
      </div>
      <HourlyCost />
    </div>
  );
}
