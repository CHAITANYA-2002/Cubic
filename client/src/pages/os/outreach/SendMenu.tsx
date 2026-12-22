import { useMemo, useState } from "react";
import { mailtoUrl, renderTemplate, templateVars, whatsappUrl, type MessageTemplate, type TemplateChannel } from "@shared/outreach";
import { osFetch, useOsMutation } from "@/lib/os-api";
import { bookingLink, useTemplates } from "@/lib/outreach-api";
import { useMe } from "@/lib/workspace-api";
import { Badge, Empty, Field, FormError, ghostButton, inputClass, Modal, primaryButton } from "../ui";

/** Who a prefilled message goes to. */
export type SendTarget = { name: string; email: string; phone: string; company: string };

type Props = {
  entity: "lead" | "deal" | "client";
  id: number;
  to: SendTarget;
  vars?: Record<string, string>;
  /** Optional: called after the message was opened and logged (e.g. to mark a target Contacted). */
  onSent?: (channel: TemplateChannel) => void;
};

const hasPhone = (phone: string) => phone.replace(/\D/g, "").length >= 7;

function Composer({ entity, id, to, vars, onSent, onDone }: Props & { onDone: () => void }) {
  const me = useMe();
  const { data: templates = [], isLoading, error } = useTemplates();
  const active = useMemo(() => templates.filter((t) => t.active), [templates]);
  const values = useMemo(
    () => templateVars({ name: to.name, company: to.company, service: vars?.service, bookingLink: bookingLink(), senderName: me.name, extra: vars }),
    [to.name, to.company, vars, me.name],
  );
  const [picked, setPicked] = useState<MessageTemplate | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const log = useOsMutation((channel: TemplateChannel) =>
    osFetch("POST", `/api/os/timeline/${entity}/${id}`, { kind: channel, text: `Sent template: ${picked?.name ?? "message"}` }),
  );

  const pick = (templateId: string) => {
    const template = active.find((t) => String(t.id) === templateId) ?? null;
    setPicked(template);
    setSubject(template ? renderTemplate(template.subject, values) : "");
    setBody(template ? renderTemplate(template.body, values) : "");
  };

  if (isLoading) return <p className="text-sm t-muted">Loading templates…</p>;
  if (active.length === 0) return <><FormError error={error} /><Empty>No active templates. An admin can add them in Outreach → Templates.</Empty></>;

  const channel = picked?.channel ?? "email";
  const url = channel === "email" ? mailtoUrl(to.email, subject, body) : whatsappUrl(to.phone, body);
  const missing = channel === "email" ? !to.email && "No email on this record: your mail app will ask for one." : !hasPhone(to.phone) && "No phone number: WhatsApp will ask whom to send it to.";
  const opened = () => log.mutate(channel, { onSuccess: () => { onSent?.(channel); onDone(); } });

  return (
    <div className="space-y-4">
      <Field label="Template">
        <select value={picked ? String(picked.id) : ""} onChange={(e) => pick(e.target.value)} className={inputClass}>
          <option value="">Choose a template…</option>
          {active.map((t) => <option key={t.id} value={t.id}>{t.channel === "whatsapp" ? "WhatsApp" : "Email"} · {t.name}</option>)}
        </select>
      </Field>
      {picked && (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs t-muted">
            <Badge tone={channel === "email" ? "info" : "good"}>{channel === "email" ? "Email" : "WhatsApp"}</Badge>
            <span>To {to.name || to.company || "—"}{channel === "email" ? (to.email ? ` <${to.email}>` : "") : to.phone ? ` · ${to.phone}` : ""}</span>
          </div>
          {channel === "email" && <Field label="Subject"><input value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} /></Field>}
          <Field label="Message" hint="Fill every [bracket] before sending. Nothing is sent from here: it opens in your own app.">
            <textarea rows={10} value={body} onChange={(e) => setBody(e.target.value)} className={inputClass} />
          </Field>
          {missing && <p className="text-xs text-amber-300">{missing}</p>}
          {/[[\]]/.test(`${subject}${body}`) && <p className="text-xs text-amber-300">There are still [brackets] to fill in.</p>}
          <FormError error={log.error} />
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => navigator.clipboard?.writeText(channel === "email" ? `${subject}\n\n${body}` : body)} className={ghostButton}>Copy text</button>
            <a href={url} target={channel === "whatsapp" ? "_blank" : undefined} rel="noreferrer" onClick={opened} className={primaryButton}>
              {channel === "email" ? "Open in mail" : "Open WhatsApp"}
            </a>
          </div>
        </>
      )}
    </div>
  );
}

/**
 * "Send…": pick a template, check the filled text, and open it in the owner's own mail (mailto:) or
 * WhatsApp (wa.me). It never sends anything itself; the click is logged on the record's timeline.
 */
export function SendMenu(props: Props): JSX.Element | null {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={ghostButton}>Send…</button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Message ${props.to.name || props.to.company || "contact"}`} wide>
        {open && <Composer {...props} onDone={() => setOpen(false)} />}
      </Modal>
    </>
  );
}
