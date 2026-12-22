import { useState, type FormEvent } from "react";
import type { Contact, ContactInput } from "@shared/accounts";
import { useContacts } from "@/lib/crm-api";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { isAdminRole, useMe } from "@/lib/workspace-api";
import { Actions, Badge, dangerButton, Empty, Field, FormError, ghostButton, inputClass, primaryButton } from "../ui";

const blankContact = (): ContactInput => ({ name: "", role: "", email: "", phone: "", linkedin: "", isPrimary: false, isBilling: false, isDecisionMaker: false, notes: "" });

const toDraft = ({ id: _id, clientId: _client, createdAt: _c, updatedAt: _u, ...rest }: Contact): ContactInput => rest;

const FLAGS = [
  ["isPrimary", "Primary"],
  ["isBilling", "Billing"],
  ["isDecisionMaker", "Decision maker"],
] as const;

function ContactForm({ clientId, contact, onDone }: { clientId: number; contact: Contact | null; onDone: () => void }) {
  const me = useMe();
  const [draft, setDraft] = useState<ContactInput>(contact ? toDraft(contact) : blankContact());
  const set = <K extends keyof ContactInput>(key: K, value: ContactInput[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation((body: ContactInput) => (contact ? osFetch("PATCH", `/api/os/contacts/${contact.id}`, body) : osFetch("POST", `/api/os/clients/${clientId}/contacts`, body)));
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/contacts/${contact?.id}`));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(draft, { onSuccess: onDone });
  };
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border border-white/10 p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name"><input required minLength={2} value={draft.name} onChange={(e) => set("name", e.target.value)} className={inputClass} /></Field>
        <Field label="Role"><input value={draft.role} onChange={(e) => set("role", e.target.value)} className={inputClass} placeholder="Founder, CTO, Ops lead…" /></Field>
        <Field label="Email"><input type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} className={inputClass} /></Field>
        <Field label="Phone / WhatsApp"><input value={draft.phone} onChange={(e) => set("phone", e.target.value)} className={inputClass} /></Field>
        <Field label="LinkedIn"><input value={draft.linkedin} onChange={(e) => set("linkedin", e.target.value)} className={inputClass} /></Field>
      </div>
      <div className="flex flex-wrap gap-4 text-sm t-secondary">
        {FLAGS.map(([key, label]) => (
          <label key={key} className="flex items-center gap-2">
            <input type="checkbox" checked={draft[key]} onChange={(e) => set(key, e.target.checked)} /> {label}
          </label>
        ))}
      </div>
      <Field label="Notes"><textarea rows={2} value={draft.notes} onChange={(e) => set("notes", e.target.value)} className={inputClass} /></Field>
      <FormError error={save.error || remove.error} />
      <Actions>
        {contact && isAdminRole(me.role) && (
          <button type="button" onClick={() => confirm(`Delete ${contact.name}?`) && remove.mutate(undefined, { onSuccess: onDone })} className={dangerButton}>Delete</button>
        )}
        <button type="button" onClick={onDone} className={ghostButton}>Cancel</button>
        <button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save contact"}</button>
      </Actions>
    </form>
  );
}

/** People at the account. Anyone with the Accounts tab adds and edits; only owners and admins delete. */
export function ContactsPanel({ clientId }: { clientId: number }) {
  const { data = [], isLoading } = useContacts(clientId);
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  if (isLoading) return <p className="text-sm t-muted">Loading…</p>;
  return (
    <div className="space-y-3">
      {data.length === 0 && editing === null && <Empty>No contacts yet.</Empty>}
      <ul className="divide-y divide-white/5">
        {data.map((person) =>
          editing !== "new" && editing?.id === person.id ? (
            <li key={person.id} className="py-2"><ContactForm clientId={clientId} contact={person} onDone={() => setEditing(null)} /></li>
          ) : (
            <li key={person.id} className="flex flex-wrap items-center gap-2 py-2">
              <button type="button" onClick={() => setEditing(person)} className="text-left">
                <p className="text-sm t-primary">{person.name}{person.role && <span className="t-muted"> · {person.role}</span>}</p>
                <p className="text-xs t-muted">{[person.email, person.phone].filter(Boolean).join(" · ") || "No email or phone"}</p>
              </button>
              <span className="ml-auto flex gap-1">
                {FLAGS.filter(([key]) => person[key]).map(([key, label]) => <Badge key={key} tone={key === "isPrimary" ? "info" : "default"}>{label}</Badge>)}
              </span>
            </li>
          ),
        )}
      </ul>
      {editing === "new" ? (
        <ContactForm clientId={clientId} contact={null} onDone={() => setEditing(null)} />
      ) : (
        <button type="button" onClick={() => setEditing("new")} className={ghostButton}>Add contact</button>
      )}
    </div>
  );
}
