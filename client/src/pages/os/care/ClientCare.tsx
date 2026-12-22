import { Link } from "wouter";
import { formatMinutes } from "@shared/care";
import { useCarePlans, useRenewals, useTickets } from "@/lib/care-api";
import { formatDate } from "@/lib/os-api";
import { recordHref } from "@/lib/record-link";
import { useMe } from "@/lib/workspace-api";
import { Badge, Empty } from "../ui";
import { daysLeft, dueLabel, dueTone, money, useSeesMoney } from "./parts";

function CareBody({ clientId }: { clientId: number }) {
  const seesMoney = useSeesMoney();
  const { data: plans } = useCarePlans(clientId);
  const { data: tickets = [] } = useTickets({ clientId, open: true });
  const { data: assets = [] } = useRenewals(clientId);
  const active = (plans?.plans ?? []).filter((plan) => plan.status !== "Cancelled");
  const dueSoon = assets.filter((asset) => asset.status === "Active" && (daysLeft(asset.nextRenewal) ?? 999) <= 30);

  return (
    <div className="space-y-4 text-sm">
      <div>
        <p className="mb-1 text-[11px] uppercase tracking-[0.15em] t-muted">Care plan</p>
        {active.length === 0 ? (
          <p className="t-muted">No care plan.</p>
        ) : (
          active.map((plan) => (
            <p key={plan.id} className="t-secondary">
              {plan.tier} · reply within {plan.responseHours} h · {formatMinutes(plan.includedMinutes)} a month
              {seesMoney && ` · ${money(plan.monthlyAmount, plan.currency)}/mo`}
              {plan.renewalDate && ` · renews ${formatDate(plan.renewalDate)}`} {plan.status !== "Active" && <Badge tone="warn">{plan.status}</Badge>}
            </p>
          ))
        )}
      </div>
      <div>
        <p className="mb-1 text-[11px] uppercase tracking-[0.15em] t-muted">Open tickets</p>
        {tickets.length === 0 ? (
          <p className="t-muted">None open.</p>
        ) : (
          <ul className="space-y-1">
            {tickets.map((ticket) => (
              <li key={ticket.id} className="flex items-center gap-2">
                <Link href={recordHref("care", ticket.id)} className="min-w-0 flex-1 truncate t-secondary hover:underline">{ticket.title}</Link>
                {ticket.breached && <Badge tone="bad">SLA</Badge>}
                <Badge tone={ticket.status === "Open" ? "info" : "warn"}>{ticket.status}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <p className="mb-1 text-[11px] uppercase tracking-[0.15em] t-muted">Assets due in 30 days</p>
        {dueSoon.length === 0 ? (
          <Empty>Nothing renews soon.</Empty>
        ) : (
          <ul className="space-y-1">
            {dueSoon.map((asset) => (
              <li key={asset.id} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate t-secondary">{asset.name} · {asset.kind}</span>
                <Badge tone={dueTone(daysLeft(asset.nextRenewal))}>{dueLabel(daysLeft(asset.nextRenewal))}</Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Care summary for the account drawer. Renders nothing for roles without the "care" area. */
export function ClientCare({ clientId }: { clientId: number }): JSX.Element | null {
  const me = useMe();
  if (!me.areas.includes("care")) return null;
  return <CareBody clientId={clientId} />;
}
