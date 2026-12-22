import { useI18n } from "@/i18n";
import { useSite } from "@/lib/site";

/**
 * Restates the admin "accepting projects" switch. Renders nothing until live settings arrive, so
 * prerendered pages never claim availability from the built-in default.
 */
export function AvailabilityBadge({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  const { site, live } = useSite();
  if (!live) return null;
  const open = site.acceptingProjects;
  return (
    <p className={`availability ${open ? "is-open" : "is-waitlist"} ${className}`}>
      <span className="availability-dot" aria-hidden="true" />
      {open ? t.common.availability.open : t.common.availability.waitlist}
    </p>
  );
}
