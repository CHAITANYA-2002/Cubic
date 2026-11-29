import { Link } from "wouter";
import { isOnPayroll, OPEN_CANDIDATE_STAGES } from "@shared/company";
import { formatInr } from "@/lib/os-api";
import { useCampaigns, useCandidates, useMe, useOpenings, usePeople } from "@/lib/workspace-api";
import { Stat } from "../ui";

function PeopleStats() {
  const { data: people = [] } = usePeople();
  const current = people.filter(isOnPayroll);
  const payroll = current.reduce((sum, person) => sum + person.monthlyPayInr, 0);
  const leaving = people.filter((person) => person.status === "On notice").length;
  return (
    <>
      <Stat label="Headcount" value={current.length} hint={leaving ? `${leaving} on notice` : "Current team"} />
      <Stat label="Monthly payroll" value={formatInr(payroll)} hint={`${formatInr(payroll * 12)} a year`} />
    </>
  );
}

function HiringStats() {
  const { data: openings = [] } = useOpenings();
  const { data: candidates = [] } = useCandidates();
  const open = openings.filter((opening) => opening.status === "Open").length;
  const pipeline = candidates.filter((candidate) => OPEN_CANDIDATE_STAGES.includes(candidate.stage)).length;
  return <Stat label="Hiring" value={`${open} open`} hint={`${pipeline} candidates in pipeline`} />;
}

function CampaignStats() {
  const { data: campaigns = [] } = useCampaigns();
  const live = campaigns.filter((campaign) => campaign.status === "Live");
  const leads = campaigns.reduce((sum, campaign) => sum + campaign.leads, 0);
  return <Stat label="Campaigns live" value={live.length} hint={`${leads} leads traced`} />;
}

/** Company-level numbers on the dashboard, each shown only to roles that may open that area. */
export function CompanySummary() {
  const me = useMe();
  const sees = (area: (typeof me.areas)[number]) => me.areas.includes(area);
  if (!sees("people") && !sees("hiring") && !sees("campaigns")) return null;
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-wide t-primary">Company</h2>
        <div className="flex gap-4 text-xs">
          {sees("hiring") && <Link href="/admin/hiring" className="t-muted hover:t-primary">Hiring →</Link>}
          {sees("people") && <Link href="/admin/people" className="t-muted hover:t-primary">People →</Link>}
          {sees("campaigns") && <Link href="/admin/campaigns" className="t-muted hover:t-primary">Campaigns →</Link>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {sees("people") && <PeopleStats />}
        {sees("hiring") && <HiringStats />}
        {sees("campaigns") && <CampaignStats />}
      </div>
    </section>
  );
}
