import type { ActivityItem } from "../../shared/extras";
import type { AlertProvider } from "../os/registry-types";
import { PAYMENT_DETAIL_ACTIONS } from "./cockpit";

// "security" alerts for the owner (the audit area): sign-in from a new device, an account lockout,
// and a change to the payment details printed on invoices.

const SECURITY_ACTIONS = ["auth.new_device", "auth.lockout", ...PAYMENT_DETAIL_ACTIONS] as const;

type Row = { id: number; at: string; user_name: string; action: string };

export function securityItem(row: Row): ActivityItem {
  const who = row.user_name || "Someone";
  const title =
    row.action === "auth.new_device"
      ? `New sign-in: ${who}`
      : row.action === "auth.lockout"
        ? `Account locked: ${who}`
        : "Payment details changed";
  const detail = row.action === "auth.lockout" ? "Too many failed sign-ins. Locked for 15 minutes." : row.action === "auth.new_device" ? "A device or network not seen before." : `Changed by ${who}. Check before sending invoices.`;
  return { key: `security-${row.id}`, kind: "security", title, detail, at: row.at, href: "/admin/audit" };
}

export const reportAlerts: AlertProvider[] = [
  {
    area: "audit",
    run: async ({ db, since }) => {
      const { results } = await db
        .prepare(`SELECT id, at, user_name, action FROM audit_log WHERE at > ? AND action IN (${SECURITY_ACTIONS.map(() => "?").join(", ")}) ORDER BY id DESC LIMIT 20`)
        .bind(since, ...SECURITY_ACTIONS)
        .all<Row>();
      return results.map(securityItem);
    },
  },
];
