/** "3 December 2026" (or the locale's own order) from an ISO date. */
export const formatDate = (iso: string, intl: string, month: "long" | "short" = "long") =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(intl, { day: "numeric", month, year: "numeric", timeZone: "UTC" });
