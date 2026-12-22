import { useState } from "react";
import type { Project } from "@shared/os";
import type { OsState } from "@/lib/os-api";
import { TimelinePanel } from "../parts";
import { ChangeRequests } from "./ChangeRequests";
import { Checklists } from "./Checklists";
import { useHasMoney } from "./common";
import { MeetingNote } from "./MeetingNote";
import { MoneyStrip } from "./MoneyStrip";
import { ProjectMilestones } from "./ProjectMilestones";
import { ProjectOverview } from "./ProjectOverview";
import { ProjectTasks } from "./ProjectTasks";
import { TimeLog } from "./TimeLog";

const TABS = ["Overview", "Milestones", "Tasks", "Changes", "Checklists", "Time", "History", "Money"] as const;
type Tab = (typeof TABS)[number];

/**
 * The project modal. Only one tab is mounted at a time, so each tab starts from the freshest
 * project in the OS state and sends it back with expectedUpdatedAt.
 */
export function ProjectTabs({ project, state, onClose }: { project: Project; state: OsState; onClose: () => void }) {
  const hasMoney = useHasMoney();
  const [tab, setTab] = useState<Tab>("Overview");
  const tabs = TABS.filter((value) => value !== "Money" || hasMoney);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Project sections">
        {tabs.map((value) => (
          <button key={value} role="tab" aria-selected={tab === value} aria-pressed={tab === value} onClick={() => setTab(value)} className="filter-pill">
            {value}
          </button>
        ))}
      </div>
      {tab === "Overview" && <ProjectOverview key={project.updatedAt} project={project} state={state} onSaved={() => undefined} onClose={onClose} />}
      {tab === "Milestones" && <ProjectMilestones key={project.updatedAt} project={project} />}
      {tab === "Tasks" && <ProjectTasks project={project} />}
      {tab === "Changes" && <ChangeRequests project={project} />}
      {tab === "Checklists" && <Checklists projectId={project.id} />}
      {tab === "Time" && <TimeLog project={project} />}
      {tab === "History" && (
        <div className="space-y-6">
          <MeetingNote project={project} />
          <TimelinePanel entity="project" id={project.id} />
        </div>
      )}
      {tab === "Money" && hasMoney && <MoneyStrip project={project} />}
    </div>
  );
}
