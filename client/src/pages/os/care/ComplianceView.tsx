import { useViewParam } from "@/lib/care-api";
import { ComplianceDueSection } from "./ComplianceDue";
import { ComplianceProfileSection } from "./ComplianceProfile";
import { FilingHistorySection } from "./FilingHistory";
import { SectionPills } from "./parts";
import { SubscriptionsSection } from "./Subscriptions";

const VIEWS = ["due", "subscriptions", "history", "profile"] as const;
const LABELS: ReadonlyArray<readonly [(typeof VIEWS)[number], string]> = [
  ["due", "Due list"],
  ["subscriptions", "Subscriptions"],
  ["history", "Filing history"],
  ["profile", "Profile"],
];

/** Renewals & compliance: statutory due list, the firm's subscriptions, filings and the profile. */
export default function ComplianceView() {
  const view = useViewParam(VIEWS, "due");
  return (
    <div className="space-y-6">
      <header>
        <p className="label mb-2">Money</p>
        <h1 className="text-3xl t-primary">Renewals &amp; compliance</h1>
      </header>
      <SectionPills tab="compliance" value={view} options={LABELS} />
      {view === "due" && <ComplianceDueSection />}
      {view === "subscriptions" && <SubscriptionsSection />}
      {view === "history" && <FilingHistorySection />}
      {view === "profile" && <ComplianceProfileSection />}
    </div>
  );
}
