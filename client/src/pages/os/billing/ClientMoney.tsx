import { useState } from "react";
import { Link } from "wouter";
import { PAUSE_AFTER_DAYS } from "@shared/billing";
import { useStatement } from "@/lib/billing-api";
import { Badge, FormError, ghostButton } from "../ui";
import { money } from "./labels";
import { StatementTable } from "./StatementTable";

/**
 * Balance, overdue amount and age, the pause-work flag, TDS certificate status and a printable statement
 * for one account. Mounted by M1 in the account drawer, money roles only.
 */
export function ClientMoney({ clientId }: { clientId: number }): JSX.Element | null {
  const { data, error, isLoading } = useStatement(clientId);
  const [showStatement, setShowStatement] = useState(false);
  if (isLoading) return <p className="text-xs t-muted">Loading money…</p>;
  if (error) return <FormError error={error} />;
  if (!data) return null;
  const { receivable, tds } = data;

  return (
    <div className="space-y-3 rounded-xl border border-white/10 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium t-primary">Money</p>
        <span className="flex gap-2">
          <button type="button" onClick={() => setShowStatement(!showStatement)} className={ghostButton}>{showStatement ? "Hide statement" : "Statement"}</button>
          <Link href={`/admin/print/${clientId}?doc=statement`} className={ghostButton}>Print</Link>
        </span>
      </div>
      {receivable.byCurrency.length === 0 ? (
        <p className="text-xs t-muted">Nothing outstanding.</p>
      ) : (
        <ul className="space-y-1">
          {receivable.byCurrency.map((row) => (
            <li key={row.currency} className="flex flex-wrap justify-between gap-2">
              <span className="t-secondary">Balance {money(row.balance, row.currency)}</span>
              {row.overdue > 0 && <span className="text-red-300">Overdue {money(row.overdue, row.currency)}</span>}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {receivable.oldestOverdueDays > 0 && <Badge tone={receivable.pauseWork ? "bad" : "warn"}>Oldest overdue {receivable.oldestOverdueDays} days</Badge>}
        {receivable.pauseWork && <Badge tone="bad">Pause work: over {PAUSE_AFTER_DAYS} days overdue</Badge>}
        {tds.withheld > 0 && <Badge tone={tds.certificatesPending ? "warn" : "good"}>{tds.certificatesPending ? `${tds.certificatesPending} Form 16A pending` : "All TDS certificates in"}</Badge>}
      </div>
      {showStatement && (data.sections.length === 0 ? <p className="text-xs t-muted">No issued invoices yet.</p> : data.sections.map((section) => <StatementTable key={section.currency} section={section} />))}
    </div>
  );
}
