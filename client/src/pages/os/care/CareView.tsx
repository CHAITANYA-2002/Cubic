import { useCloseRecord, useRecordId } from "@/lib/record-link";
import { useViewParam } from "@/lib/care-api";
import { CarePlansSection } from "./CarePlans";
import { CareReportSection } from "./CareReport";
import { ClientAssetsSection } from "./ClientAssets";
import { SectionPills } from "./parts";
import { TicketsSection } from "./Tickets";

const VIEWS = ["tickets", "plans", "assets", "report"] as const;
const LABELS: ReadonlyArray<readonly [(typeof VIEWS)[number], string]> = [
  ["tickets", "Tickets"],
  ["plans", "Care plans"],
  ["assets", "Client assets"],
  ["report", "Monthly report"],
];

/** Care & support: tickets with SLA, care plans (MRR), client assets and the monthly care report. */
export default function CareView() {
  const recordId = useRecordId();
  const closeRecord = useCloseRecord("care");
  const chosen = useViewParam(VIEWS, "tickets");
  // /admin/care/:id always opens that ticket, whatever ?view= says.
  const view = recordId !== null ? "tickets" : chosen;
  return (
    <div className="space-y-6">
      <header>
        <p className="label mb-2">Delivery</p>
        <h1 className="text-3xl t-primary">Care &amp; support</h1>
      </header>
      <SectionPills tab="care" value={view} options={LABELS} />
      {view === "tickets" && <TicketsSection openId={recordId} onCloseRecord={closeRecord} />}
      {view === "plans" && <CarePlansSection />}
      {view === "assets" && <ClientAssetsSection />}
      {view === "report" && <CareReportSection />}
    </div>
  );
}
