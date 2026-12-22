import { useState, type FormEvent } from "react";
import { LOST_REASONS, type Deal } from "@shared/os";
import { crmFetch, winDeal } from "@/lib/crm-api";
import { useOsMutation } from "@/lib/os-api";
import { Actions, Field, FormError, ghostButton, inputClass, Modal, primaryButton } from "../ui";

/** "Mark won → start project": the only way to Won. Asks before going over delivery capacity. */
export function WinButton({ deal, onWon, label = "Mark won → start project" }: { deal: Deal; onWon?: () => void; label?: string }) {
  const win = useOsMutation(() => winDeal(deal.id));
  return (
    <>
      <button
        type="button"
        disabled={win.isPending}
        onClick={() => win.mutate(undefined, { onSuccess: (result) => result && onWon?.() })}
        className={ghostButton}
        title="Marks Won, makes the account a Client and creates the project"
      >
        {win.isPending ? "Winning…" : label}
      </button>
      <FormError error={win.error} />
    </>
  );
}

type LostDraft = { lostReasonCode: (typeof LOST_REASONS)[number] | ""; lostReason: string };

/** Moving a deal to Lost asks for a reason code and the client's own words. */
export function LostDialog({ deal, onClose }: { deal: Deal | null; onClose: () => void }) {
  return (
    <Modal open={deal !== null} onClose={onClose} title={deal ? `Lost: ${deal.title}` : "Lost"}>
      {deal && <LostForm deal={deal} onClose={onClose} />}
    </Modal>
  );
}

function LostForm({ deal, onClose }: { deal: Deal; onClose: () => void }) {
  const [draft, setDraft] = useState<LostDraft>({ lostReasonCode: deal.lostReasonCode, lostReason: deal.lostReason });
  const save = useOsMutation((body: LostDraft) => crmFetch("PATCH", `/api/os/deals/${deal.id}`, { stage: "Lost", ...body }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(draft, { onSuccess: onClose });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <LostFields value={draft} onChange={setDraft} />
      <FormError error={save.error} />
      <Actions>
        <button type="button" onClick={onClose} className={ghostButton}>Cancel</button>
        <button disabled={save.isPending || !draft.lostReasonCode} className={primaryButton}>{save.isPending ? "Saving…" : "Mark lost"}</button>
      </Actions>
    </form>
  );
}

/** Reason code plus verbatim text; shared by the dialog and the deal form. */
export function LostFields({ value, onChange }: { value: LostDraft; onChange: (next: LostDraft) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Why lost">
        <select required value={value.lostReasonCode} onChange={(e) => onChange({ ...value, lostReasonCode: e.target.value as LostDraft["lostReasonCode"] })} className={inputClass}>
          <option value="">Pick a reason…</option>
          {LOST_REASONS.map((reason) => <option key={reason}>{reason}</option>)}
        </select>
      </Field>
      <Field label="In their words" hint="What they actually said">
        <input value={value.lostReason} onChange={(e) => onChange({ ...value, lostReason: e.target.value })} className={inputClass} />
      </Field>
    </div>
  );
}
