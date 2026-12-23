import { CalendarCheck, FolderLock, MessagesSquare, type LucideIcon } from "lucide-react";
import { projects, type Project, type ProjectSlug } from "./work";

// What /built shows. Copy lives in the i18n dictionaries (built.*, work.projects[slug]).
// Rule (firm/COMPANY.md): only what existing copy already says. A product here is one our own
// copy calls a product of ours; client builds are never listed; demos stay labelled as demos.

/** Products the studio builds and owns. Briefcase: "a Windows desktop app we built", "a private product". */
export const PRODUCT_SLUGS: readonly ProjectSlug[] = ["briefcase"];

/** Longer reading for a product, where an article about it already exists. */
export const PRODUCT_ARTICLE: Partial<Record<ProjectSlug, string>> = {
  briefcase: "/insights/private-ai-legal-review-on-a-laptop",
};

/** The systems that run this site, in page order. Copy: built.system.items[id]. */
export const SYSTEM_IDS = ["assistant", "booking", "portal"] as const;
export type SystemId = (typeof SYSTEM_IDS)[number];

export const SYSTEM_ICON: Record<SystemId, LucideIcon> = {
  assistant: MessagesSquare,
  booking: CalendarCheck,
  portal: FolderLock,
};

/**
 * Demos left out of "Starting points we adapt". Packgrid's copy calls it "a website demo for Packgrid's"
 * own business, so it was made for one named company, not as a general starting point.
 */
const NOT_A_STARTING_POINT: readonly ProjectSlug[] = ["packgrid"];

const isProduct = (project: Project) => PRODUCT_SLUGS.includes(project.slug);

/** Our own products, in the order listed above. Never a client build. */
export const builtProducts: Project[] = PRODUCT_SLUGS
  .map((slug) => projects.find((project) => project.slug === slug))
  .filter((project): project is Project => Boolean(project && project.kind !== "client"));

/** Product demos on sample data that we adapt for a client. Products are shown above, not here. */
export const builtDemos: Project[] = projects.filter(
  (project) => project.kind === "demo" && !isProduct(project) && !NOT_A_STARTING_POINT.includes(project.slug),
);
