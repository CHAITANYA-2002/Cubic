import { useState } from "react";
import type { AccountRow } from "@shared/accounts";
import { crmFetch, useAccounts, useContacts } from "@/lib/crm-api";
import { useOsMutation } from "@/lib/os-api";
import { FormError, ghostButton, inputClass, primaryButton } from "../ui";

const NEW = "__new";
const accountLabel = (row: AccountRow) => `${row.company || row.name}${row.stage === "Client" ? "" : ` · ${row.stage}`}`;

type NewProspect = { company: string; name: string; email: string };

/** Inline "new prospect" form: creates a Prospect account (with its first contact) and selects it. */
function NewProspectForm({ seed, onCreated, onCancel }: { seed: Partial<NewProspect>; onCreated: (row: AccountRow) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<NewProspect>({ company: seed.company ?? "", name: seed.name ?? "", email: seed.email ?? "" });
  const create = useOsMutation((body: NewProspect) => crmFetch<AccountRow>("POST", "/api/os/clients", { ...body, name: body.name || body.company, stage: "Prospect" }));
  const set = (key: keyof NewProspect, value: string) => setDraft((prev) => ({ ...prev, [key]: value }));
  return (
    <div className="space-y-2 rounded-xl border border-white/10 p-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <input aria-label="Company" placeholder="Company" value={draft.company} onChange={(e) => set("company", e.target.value)} className={inputClass} />
        <input aria-label="Contact name" placeholder="Contact name" value={draft.name} onChange={(e) => set("name", e.target.value)} className={inputClass} />
        <input aria-label="Contact email" type="email" placeholder="Email" value={draft.email} onChange={(e) => set("email", e.target.value)} className={inputClass} />
      </div>
      <FormError error={create.error} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className={ghostButton}>Cancel</button>
        <button
          type="button"
          disabled={create.isPending || (draft.company.trim().length < 2 && draft.name.trim().length < 2)}
          onClick={() => create.mutate(draft, { onSuccess: onCreated })}
          className={primaryButton}
        >
          {create.isPending ? "Creating…" : "Create prospect"}
        </button>
      </div>
    </div>
  );
}

/**
 * Pick an existing account, or (allowNew) create a new prospect inline. `only` limits the stages
 * offered, e.g. Clients and Partners for "Referred by".
 */
export function AccountPicker({
  value,
  onChange,
  label = "Account",
  allowNew = false,
  only,
  seed = {},
}: {
  value: number | null;
  onChange: (id: number | null) => void;
  label?: string;
  allowNew?: boolean;
  only?: ReadonlyArray<AccountRow["stage"]>;
  seed?: Partial<NewProspect>;
}) {
  const { data = [] } = useAccounts("all");
  const [creating, setCreating] = useState(false);
  const options = data.filter((row) => !only || only.includes(row.stage) || row.id === value).sort((a, b) => accountLabel(a).localeCompare(accountLabel(b)));
  if (creating) return <NewProspectForm seed={seed} onCancel={() => setCreating(false)} onCreated={(row) => { setCreating(false); onChange(row.id); }} />;
  return (
    <select
      aria-label={label}
      value={value ?? ""}
      onChange={(e) => (e.target.value === NEW ? setCreating(true) : onChange(e.target.value ? Number(e.target.value) : null))}
      className={inputClass}
    >
      <option value="">— None —</option>
      {options.map((row) => <option key={row.id} value={row.id}>{accountLabel(row)}</option>)}
      {allowNew && <option value={NEW}>+ New prospect…</option>}
    </select>
  );
}

/** Contacts of one account. Disabled until an account is chosen. */
export function ContactPicker({ clientId, value, onChange }: { clientId: number | null; value: number | null; onChange: (id: number | null) => void }) {
  const { data = [] } = useContacts(clientId);
  return (
    <select aria-label="Contact" disabled={!clientId} value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} className={inputClass}>
      <option value="">{clientId ? "— None —" : "Pick an account first"}</option>
      {data.map((person) => (
        <option key={person.id} value={person.id}>
          {person.name}{person.role ? ` · ${person.role}` : ""}{person.isPrimary ? " (primary)" : ""}
        </option>
      ))}
    </select>
  );
}
