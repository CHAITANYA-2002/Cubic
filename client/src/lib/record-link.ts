import { useLocation, useParams } from "wouter";

/** The record id from /admin/:tab/:id, or null on the plain tab route. */
export function useRecordId(): number | null {
  const { id } = useParams<{ id?: string }>();
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Returns a callback that closes the open record and goes back to /admin/:tab. */
export function useCloseRecord(tab: string) {
  const [, navigate] = useLocation();
  return () => navigate(`/admin/${tab}`);
}

export const recordHref = (tab: string, id: number) => `/admin/${tab}/${id}`;
