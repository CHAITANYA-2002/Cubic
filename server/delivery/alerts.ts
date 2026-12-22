import { isoWeek, isSilent, overdueOwed, silentDays } from "../../shared/delivery";
import type { ActivityItem } from "../../shared/extras";
import { projects } from "../db/tables";
import type { AlertContext, AlertProvider } from "../os/registry-types";
import { all, str } from "./common";

const href = (projectId: unknown) => `/admin/projects/${str(projectId)}`;
const morning = (day: string) => `${day}T03:30:00.000Z`;

/** Active or Review projects with no client-visible update for 7+ days. Announced once a week. */
async function silentProjects({ db, day }: AlertContext): Promise<ActivityItem[]> {
  const rows = await projects.all(db, "status IN ('Active', 'Review')");
  return rows.flatMap((project): ActivityItem[] => {
    const days = silentDays(project, day);
    if (!isSilent(days)) return [];
    return [{ key: `project-silent-${project.id}-${isoWeek(day)}`, kind: "project-silent", title: `Silent ${days} days: ${project.name}`, detail: "No client-visible update. Send the Friday update.", at: morning(day), href: href(project.id) }];
  });
}

/** Open "client owes us" items past their due date, once a day per project. */
async function clientOwes({ db, day }: AlertContext): Promise<ActivityItem[]> {
  const rows = await projects.all(db, "status IN ('Planning', 'Active', 'Review', 'On hold')");
  return rows.flatMap((project): ActivityItem[] => {
    const late = overdueOwed(project.checklists, day);
    if (late.length === 0) return [];
    return [{ key: `client-owes-${project.id}-${day}`, kind: "client-owes", title: `Client owes ${late.length} item${late.length === 1 ? "" : "s"}: ${project.name}`, detail: late.map((item) => item.label).join(", ").slice(0, 200), at: morning(day), href: href(project.id) }];
  });
}

async function changesDecided({ db, since }: AlertContext): Promise<ActivityItem[]> {
  const rows = await all(
    db,
    `SELECT cr.id, cr.title, cr.status, cr.decided_by_name, cr.decided_at, cr.project_id, p.name AS project
       FROM change_requests cr JOIN projects p ON p.id = cr.project_id
      WHERE cr.decided_at > ? AND cr.status IN ('Approved', 'Rejected') ORDER BY cr.decided_at DESC LIMIT 20`,
    [since],
  );
  return rows.map((r): ActivityItem => ({ key: `change-${str(r.id)}-${str(r.status)}`, kind: "change-decided", title: `Change ${str(r.status).toLowerCase()}: ${str(r.title)}`, detail: `${str(r.project)} · by ${str(r.decided_by_name)}`, at: str(r.decided_at), href: href(r.project_id) }));
}

async function milestonesApproved({ db, since }: AlertContext): Promise<ActivityItem[]> {
  const rows = await all(
    db,
    `SELECT a.id, a.project_id, a.approved_by_name, a.via, a.at, p.name AS project,
            (SELECT json_extract(m.value, '$.title') FROM json_each(p.milestones) m WHERE json_extract(m.value, '$.id') = a.milestone_id) AS milestone
       FROM milestone_approvals a JOIN projects p ON p.id = a.project_id
      WHERE a.at > ? ORDER BY a.at DESC LIMIT 20`,
    [since],
  );
  return rows.map((r): ActivityItem => ({ key: `milestone-approved-${str(r.id)}`, kind: "milestone-approved", title: `Milestone approved: ${str(r.milestone) || "milestone"}`, detail: `${str(r.project)} · ${str(r.approved_by_name)}${r.via === "portal" ? " in the portal" : ""}`, at: str(r.at), href: href(r.project_id) }));
}

/** Alert providers for the activity feed (bell and Desk). Delivery roles have the projects area. */
export const deliveryAlerts: AlertProvider[] = [
  { area: "projects", run: silentProjects },
  { area: "projects", run: clientOwes },
  { area: "projects", run: changesDecided },
  { area: "projects", run: milestonesApproved },
];
