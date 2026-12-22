import { usePortalOwed } from "@/lib/delivery-api";
import { formatDate } from "@/lib/os-api";
import { PortalSection } from "./common";

/** "Waiting on you": what the client still owes the project, with dates. */
export function ClientOwes({ token }: { token: string }) {
  const { data = [] } = usePortalOwed(token);
  if (data.length === 0) return null;
  return (
    <PortalSection title="Waiting on you">
      <ul className="divide-y divide-white/5 rounded-2xl border border-white/10">
        {data.map((item) => (
          <li key={`${item.projectId}-${item.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
            <span className="t-secondary">{item.label}<span className="ml-2 text-xs t-muted">{item.projectName}</span></span>
            <span className={`text-xs ${item.overdue ? "text-amber-300" : "t-muted"}`}>{item.due ? `${item.overdue ? "Overdue since" : "Needed by"} ${formatDate(item.due)}` : "No date yet"}</span>
          </li>
        ))}
      </ul>
    </PortalSection>
  );
}
