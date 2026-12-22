import type { SearchSource } from "../os/registry-types";

const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));

/** Tickets in global search. Sales/delivery only find tickets assigned to them or unassigned. */
export const careSearches: SearchSource[] = [
  {
    area: "care",
    kind: "ticket",
    scoped: "t.assigned_to",
    sql: "SELECT t.id, t.title, t.status, c.name AS client FROM tickets t LEFT JOIN clients c ON c.id = t.client_id WHERE (t.title LIKE ?1 OR t.body LIKE ?1 OR t.requester_name LIKE ?1 OR c.name LIKE ?1)",
    map: (r) => ({ id: Number(r.id), title: str(r.title), detail: [r.client, r.status].map(str).filter(Boolean).join(" · "), href: `/admin/care/${str(r.id)}` }),
  },
];
