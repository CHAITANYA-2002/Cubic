import type { OfferId } from "@shared/site";
import type { ArtName } from "@/components/art/IsoArt";
import type { ServiceLine } from "./work";

// Non-text facts about each service. Copy lives in the i18n dictionaries (services.items[slug]).
export const SERVICE_SLUGS = [
  "web-development",
  "web-applications",
  "ai-solutions",
  "digital-marketing",
  "ui-ux-design",
  "maintenance",
] as const;
export type ServiceSlug = (typeof SERVICE_SLUGS)[number];

/** The rate-card line a service's "from" price comes from. */
export const SERVICE_OFFER: Record<ServiceSlug, OfferId> = {
  "web-development": "landing",
  "web-applications": "webapp",
  "ai-solutions": "ai",
  "digital-marketing": "marketing",
  "ui-ux-design": "uiux",
  maintenance: "care",
};

/** The line drawing (components/art) shown with each service. */
export const SERVICE_ART: Record<ServiceSlug, ArtName> = {
  "web-development": "website",
  "web-applications": "dashboard",
  "ai-solutions": "agent",
  "digital-marketing": "growth",
  "ui-ux-design": "design",
  maintenance: "support",
};

/** Which live work to show as proof on each service page. */
export const SERVICE_LINE: Record<ServiceSlug, ServiceLine | null> = {
  "web-development": "websites",
  "web-applications": "apps",
  "ai-solutions": "ai",
  "digital-marketing": "marketing",
  "ui-ux-design": null,
  maintenance: null,
};

export const isServiceSlug = (value: string): value is ServiceSlug => (SERVICE_SLUGS as readonly string[]).includes(value);
