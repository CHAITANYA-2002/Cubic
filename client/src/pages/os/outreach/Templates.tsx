import { useState, type FormEvent } from "react";
import { PLACEHOLDERS, TEMPLATE_CHANNELS, TEMPLATE_STAGES, type MessageTemplate, type TemplateInput } from "@shared/outreach";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { useTemplates } from "@/lib/outreach-api";
import { isAdminRole, useMe } from "@/lib/workspace-api";
import { Actions, Badge, dangerButton, Empty, Field, FormError, ghostButton, inputClass, Modal, Panel, primaryButton } from "../ui";

const blank: TemplateInput = { key: "", name: "", channel: "email", stage: "", subject: "", body: "", active: true };
const placeholderHint = `Placeholders: ${PLACEHOLDERS.map((p) => `{{${p}}}`).join(" ")}. Anything else renders blank; keep [brackets] for what you fill by hand.`;

function TemplateForm({ template, onClose }: { template: MessageTemplate | null; onClose: () => void }) {
  const [draft, setDraft] = useState<TemplateInput>(template ? { key: template.key, name: template.name, channel: template.channel, stage: template.stage, subject: template.subject, body: template.body, active: template.active } : blank);
  const set = <K extends keyof TemplateInput>(key: K, value: TemplateInput[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const save = useOsMutation(() => (template ? osFetch("PATCH", `/api/os/templates/${template.id}`, draft) : osFetch("POST", "/api/os/templates", draft)));
  const remove = useOsMutation(() => osFetch("DELETE", `/api/os/templates/${template?.id}`));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined, { onSuccess: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name"><input required minLength={2} value={draft.name} onChange={(e) => set("name", e.target.value)} className={inputClass} /></Field>
        <Field label="Key" hint="Lowercase, digits and dashes. Sequences point at keys like cold-touch-1.">
          <input required pattern="[a-z0-9][a-z0-9-]{1,59}" value={draft.key} onChange={(e) => set("key", e.target.value.toLowerCase())} className={inputClass} />
        </Field>
        <Field label="Channel">
          <select value={draft.channel} onChange={(e) => set("channel", e.target.value as TemplateInput["channel"])} className={inputClass}>
            {TEMPLATE_CHANNELS.map((c) => <option key={c} value={c}>{c === "email" ? "Email" : "WhatsApp"}</option>)}
          </select>
        </Field>
        <Field label="Stage">
          <select value={draft.stage} onChange={(e) => set("stage", e.target.value as TemplateInput["stage"])} className={inputClass}>
            <option value="">—</option>
            {TEMPLATE_STAGES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
      </div>
      {draft.channel === "email" && <Field label="Subject"><input value={draft.subject} onChange={(e) => set("subject", e.target.value)} className={inputClass} /></Field>}
      <Field label="Message" hint={placeholderHint}><textarea required rows={10} value={draft.body} onChange={(e) => set("body", e.target.value)} className={inputClass} /></Field>
      <label className="flex items-center gap-2 text-sm t-secondary">
        <input type="checkbox" checked={draft.active} onChange={(e) => set("active", e.target.checked)} className="h-4 w-4 accent-[var(--accent-primary)]" /> Show in the Send menu
      </label>
      <FormError error={save.error || remove.error} />
      <Actions>
        {template && <button type="button" onClick={() => confirm(`Delete "${template.name}"?`) && remove.mutate(undefined, { onSuccess: onClose })} className={dangerButton}>Delete</button>}
        <button disabled={save.isPending} className={primaryButton}>{save.isPending ? "Saving…" : "Save template"}</button>
      </Actions>
    </form>
  );
}

/** Message templates for the Send menu. Everyone reads them; owners and admins edit. */
export default function Templates() {
  const me = useMe();
  const admin = isAdminRole(me.role);
  const { data: templates = [], isLoading, error } = useTemplates();
  const [editing, setEditing] = useState<MessageTemplate | "new" | null>(null);
  const [preview, setPreview] = useState<number | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm t-muted">Skeletons, not scripts: fill the [brackets] from real research before anything goes out. Nothing is ever sent from here.</p>
        {admin && <button onClick={() => setEditing("new")} className={primaryButton}>Add template</button>}
      </div>
      <FormError error={error} />
      {isLoading ? (
        <p className="t-muted">Loading…</p>
      ) : templates.length === 0 ? (
        <Panel><Empty>No templates.</Empty></Panel>
      ) : (
        <ul className="space-y-2">
          {templates.map((t) => (
            <li key={t.id} className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => setPreview(preview === t.id ? null : t.id)} className="text-left font-semibold t-primary">{t.name}</button>
                <Badge tone={t.channel === "email" ? "info" : "good"}>{t.channel === "email" ? "Email" : "WhatsApp"}</Badge>
                {t.stage && <Badge>{t.stage}</Badge>}
                {!t.active && <Badge tone="warn">Hidden</Badge>}
                <span className="text-xs t-muted">{t.key}</span>
                {admin && <button onClick={() => setEditing(t)} className={`${ghostButton} ml-auto`}>Edit</button>}
              </div>
              {preview === t.id && (
                <div className="mt-3 space-y-1 text-sm">
                  {t.subject && <p className="t-secondary">Subject: {t.subject}</p>}
                  <p className="whitespace-pre-line t-muted">{t.body}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add a template" : "Edit template"} wide>
        {editing !== null && <TemplateForm template={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      </Modal>
    </div>
  );
}
