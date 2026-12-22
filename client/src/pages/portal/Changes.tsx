import { useState } from "react";
import type { PortalChange } from "@shared/delivery";
import { formatMoney } from "@shared/money";
import { portalFetch, usePortalChanges } from "@/lib/delivery-api";
import { formatDate } from "@/lib/os-api";
import { PortalError, portalGhost, portalInput, portalPrimary, PortalSection, usePortalMutation } from "./common";

type Decision = { decision: "Approved" | "Rejected"; name: string; note: string };

function PendingChange({ token, change }: { token: string; change: PortalChange }) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const decide = usePortalMutation(token, (body: Decision) => portalFetch("POST", token, `/changes/${change.id}/decision`, body));
  const ready = name.trim().length >= 2 && !decide.isPending;
  return (
    <li className="space-y-3 rounded-2xl border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/5 p-5 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs t-muted">{change.projectName}</p>
          <p className="text-lg t-primary">{change.title}</p>
        </div>
        <p className="text-right t-primary">
          {formatMoney(change.amount, change.currency)}
          <span className="block text-xs t-muted">+{change.extraDays} day{change.extraDays === 1 ? "" : "s"} to the timeline</span>
        </p>
      </div>
      {change.description && <p className="whitespace-pre-line t-secondary">{change.description}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <input value={name} onChange={(e) => setName(e.target.value)} className={portalInput} placeholder="Your full name" aria-label="Your full name" />
        <input value={note} onChange={(e) => setNote(e.target.value)} className={portalInput} placeholder="Note (optional)" aria-label="Note" />
      </div>
      <p className="text-xs t-muted">Approving adds this work, its price and the extra days to your project. Your name and the time are recorded.</p>
      <div className="flex flex-wrap gap-2">
        <button disabled={!ready} onClick={() => decide.mutate({ decision: "Approved", name, note })} className={portalPrimary}>Approve change</button>
        <button disabled={!ready} onClick={() => decide.mutate({ decision: "Rejected", name, note })} className={portalGhost}>Decline</button>
      </div>
      <PortalError error={decide.error} />
    </li>
  );
}

/** Change requests sent by the team: approve or decline in writing; past decisions stay listed. */
export function PortalChanges({ token }: { token: string }) {
  const { data = [] } = usePortalChanges(token);
  if (data.length === 0) return null;
  const pending = data.filter((change) => change.status === "Sent");
  const decided = data.filter((change) => change.status !== "Sent");
  return (
    <PortalSection title="Change requests">
      {pending.length > 0 && <ul className="space-y-4">{pending.map((change) => <PendingChange key={change.id} token={token} change={change} />)}</ul>}
      {decided.length > 0 && (
        <ul className="divide-y divide-white/5 rounded-2xl border border-white/10">
          {decided.map((change) => (
            <li key={change.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
              <span className="t-secondary">{change.title}<span className="ml-2 text-xs t-muted">{change.projectName}</span></span>
              <span className="text-xs t-muted">{change.status} by {change.decidedByName} · {formatDate(change.decidedAt)} · {formatMoney(change.amount, change.currency)}</span>
            </li>
          ))}
        </ul>
      )}
    </PortalSection>
  );
}
