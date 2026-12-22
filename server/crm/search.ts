import type { SearchSource } from "../os/registry-types";

const str = (value: unknown) => (value === null || value === undefined ? "" : String(value));

/** Global search over account contacts; a hit opens the account it belongs to. */
export const crmSearches: SearchSource[] = [
  {
    area: "clients",
    kind: "contact",
    sql: `SELECT ct.id, ct.name, ct.role, ct.email, ct.client_id, c.company, c.name AS account
            FROM contacts ct JOIN clients c ON c.id = ct.client_id
           WHERE (ct.name LIKE ?1 OR ct.email LIKE ?1 OR ct.phone LIKE ?1 OR ct.role LIKE ?1)`,
    map: (r) => ({
      id: Number(r.id),
      title: str(r.name),
      detail: [r.role, r.company || r.account, r.email].map(str).filter(Boolean).join(" · "),
      href: `/admin/clients/${str(r.client_id)}`,
    }),
  },
];
