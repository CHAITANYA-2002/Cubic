import { useLocation } from "wouter";
import { BILLING_CURRENCIES, formatMoney, type BillingCurrency } from "@shared/money";
import { useOsState } from "@/lib/os-api";
import { useMe, useTeam } from "@/lib/workspace-api";
import { inputClass } from "../ui";

// Small building blocks shared by the Care & support and Renewals & compliance views.

/** Sub-section pills that write `?view=` so bell and Desk links land on the right section. */
export function SectionPills<T extends string>({ tab, value, options }: { tab: string; value: T; options: ReadonlyArray<readonly [T, string]> }) {
  const [, navigate] = useLocation();
  return (
    <div className="flex flex-wrap gap-2" role="tablist">
      {options.map(([id, label]) => (
        <button key={id} role="tab" aria-selected={value === id} aria-pressed={value === id} onClick={() => navigate(`/admin/${tab}?view=${id}`)} className="filter-pill">
          {label}
        </button>
      ))}
    </div>
  );
}

export const asCurrency = (value: string): BillingCurrency => ((BILLING_CURRENCIES as readonly string[]).includes(value) ? (value as BillingCurrency) : "INR");
export const money = (amount: number, currency: string) => formatMoney(amount, asCurrency(currency));

/** Owners and admins see prices; delivery works the queue without them. */
export function useSeesMoney(): boolean {
  return useMe().areas.includes("invoices");
}

export function CurrencySelect({ value, onChange }: { value: string; onChange: (value: BillingCurrency) => void }) {
  return (
    <select value={value} onChange={(e) => onChange(asCurrency(e.target.value))} className={inputClass}>
      {BILLING_CURRENCIES.map((c) => <option key={c}>{c}</option>)}
    </select>
  );
}

export function ClientSelect({ value, onChange, required = true }: { value: number | null; onChange: (id: number | null) => void; required?: boolean }) {
  const { data } = useOsState();
  return (
    <select required={required} value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={inputClass}>
      <option value="">Choose an account…</option>
      {data?.clients.map((client) => <option key={client.id} value={client.id}>{client.company ? `${client.company} (${client.name})` : client.name}</option>)}
    </select>
  );
}

export function ProjectSelect({ clientId, value, onChange }: { clientId: number | null; value: number | null; onChange: (id: number | null) => void }) {
  const { data } = useOsState();
  const projects = (data?.projects ?? []).filter((project) => project.clientId === clientId);
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={inputClass} disabled={!clientId}>
      <option value="">No project</option>
      {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
    </select>
  );
}

export function AssigneePicker({ value, onChange }: { value: number | null; onChange: (id: number | null) => void }) {
  const me = useMe();
  const { data: team = [] } = useTeam();
  const admin = me.role === "owner" || me.role === "admin";
  const people = admin ? team : team.filter((member) => member.id === me.id);
  return (
    <select value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={inputClass}>
      <option value="">Unassigned</option>
      {people.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
    </select>
  );
}

export const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

export function daysLeft(date: string): number | null {
  if (!date) return null;
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${todayIst()}T00:00:00Z`)) / 86_400_000);
}

export function dueTone(days: number | null): "bad" | "warn" | "default" {
  if (days === null) return "default";
  if (days < 0) return "bad";
  return days <= 14 ? "warn" : "default";
}

export function dueLabel(days: number | null): string {
  if (days === null) return "No date";
  if (days < 0) return `${-days} d overdue`;
  return days === 0 ? "Today" : `in ${days} d`;
}
