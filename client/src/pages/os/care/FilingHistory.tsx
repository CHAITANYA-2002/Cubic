import type { FilingView } from "@shared/care";
import { useFilings } from "@/lib/care-api";
import { formatDate, osFetch, saveBlob, toCsv, useOsMutation } from "@/lib/os-api";
import { Badge, dangerButton, Empty, FormError, ghostButton, Panel } from "../ui";

function FilingRow({ filing }: { filing: FilingView }) {
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/compliance/items/${filing.itemId}/filings/${filing.id}`));
  const late = filing.filedOn > filing.dueDate;
  return (
    <li className="flex flex-wrap items-center gap-3 py-3 text-sm">
      <span className="min-w-0 flex-1 t-primary">
        {filing.itemName}
        <span className="block truncate text-xs t-muted">Period {filing.period} · due {formatDate(filing.dueDate)}{filing.reference && ` · ${filing.reference}`}</span>
      </span>
      <span className="w-28 text-right text-xs t-muted">{formatDate(filing.filedOn)}</span>
      <Badge tone={late ? "warn" : "good"}>{late ? "Filed late" : "On time"}</Badge>
      <button onClick={() => confirm("Remove this filing record? The item shows as due again.") && remove.mutate(undefined)} className={dangerButton}>Undo</button>
      <FormError error={remove.error} />
    </li>
  );
}

/** Every "Mark filed" with its ARN, newest first, exportable for the CA. */
export function FilingHistorySection() {
  const { data: rows = [], isLoading } = useFilings();
  const exportCsv = () => {
    const body = rows.map((row) => [row.itemName, row.period, row.dueDate, row.filedOn, row.reference]);
    saveBlob(new Blob([toCsv([["Item", "Period", "Due", "Filed on", "ARN / reference"], ...body])], { type: "text/csv" }), "cubic-compliance-filings.csv");
  };
  return (
    <Panel title="Filing history" action={rows.length > 0 && <button onClick={exportCsv} className={ghostButton}>Export CSV</button>}>
      {isLoading ? (
        <p className="t-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <Empty>No filings recorded yet. Use “Mark filed” on the due list.</Empty>
      ) : (
        <ul className="divide-y divide-white/5">{rows.map((row) => <FilingRow key={row.id} filing={row} />)}</ul>
      )}
    </Panel>
  );
}
