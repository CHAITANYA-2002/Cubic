import { usePortalStatement } from "@/lib/billing-api";
import { money } from "./labels";
import { StatementTable } from "./StatementTable";

/**
 * The client's own statement in the portal (B6), plus the foreign receiving account for clients outside
 * India. For M4 to mount in client/src/pages/Portal.tsx: <PortalStatement token={token} />.
 */
export function PortalStatement({ token }: { token: string }): JSX.Element | null {
  const { data } = usePortalStatement(token);
  if (!data || data.statement.sections.length === 0) return null;
  const { statement, receiving } = data;
  const foreignDetails = receiving && [receiving.beneficiary, receiving.bank, receiving.swift && `SWIFT ${receiving.swift}`, receiving.account && `Account/IBAN ${receiving.account}`, receiving.routing && `Routing/sort ${receiving.routing}`, receiving.address].filter(Boolean);
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-[0.2em] t-muted">Statement of account</h2>
      {statement.receivable.byCurrency.map((row) => (
        <p key={row.currency} className="text-sm t-secondary">Outstanding {money(row.balance, row.currency)}{row.overdue > 0 && <span className="text-red-300"> · overdue {money(row.overdue, row.currency)}</span>}</p>
      ))}
      <div className="overflow-x-auto">{statement.sections.map((section) => <StatementTable key={section.currency} section={section} />)}</div>
      {foreignDetails && foreignDetails.length > 0 && (
        <div className="text-xs t-muted">
          <p className="font-medium t-secondary">International payments</p>
          <p>{foreignDetails.join(" · ")}</p>
          {receiving?.notes && <p className="whitespace-pre-line">{receiving.notes}</p>}
        </div>
      )}
    </section>
  );
}
