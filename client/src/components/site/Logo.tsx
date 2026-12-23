import { LOCKUP_WIDTH, MARK_C, MARK_SIZE, MARK_T, WORDMARK } from "@shared/brand";

// Ink follows the text colour and the T follows --logo-copper, so both flip with the surface.
const Mark = () => (
  <>
    <path fill="currentColor" d={MARK_C} />
    <path fill="var(--logo-copper)" d={MARK_T} />
  </>
);

/** The CubicTech mark on its own: the initials C and T folded round the corner of a cube. */
export function LogoMark({ className = "h-7 w-7 t-primary" }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${MARK_SIZE} ${MARK_SIZE}`} className={`logo shrink-0 ${className}`} aria-hidden="true">
      <Mark />
    </svg>
  );
}

/** Mark and wordmark. The name is outlined, so it looks the same before and after fonts load. */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${LOCKUP_WIDTH} ${MARK_SIZE}`} className={`logo block h-7 w-auto shrink-0 t-primary ${className}`} role="img" aria-label="CubicTech">
      <Mark />
      <path fill="currentColor" d={WORDMARK} />
    </svg>
  );
}
