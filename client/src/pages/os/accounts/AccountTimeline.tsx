import { useAccountTimeline } from "@/lib/crm-api";
import { TimelineEntries, TimelineForm } from "../parts";

/** Everything that happened with an account: its own log plus its leads, deals and projects. */
export function AccountTimeline({ clientId }: { clientId: number }) {
  const { data = [], isLoading } = useAccountTimeline(clientId);
  return (
    <div className="space-y-4">
      <TimelineForm entity="client" id={clientId} />
      <TimelineEntries entries={data} loading={isLoading} />
    </div>
  );
}
