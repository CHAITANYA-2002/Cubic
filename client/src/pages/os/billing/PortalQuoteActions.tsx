import { useState, type FormEvent } from "react";
import { quoteStatus } from "@shared/billing";
import { todayIso, type PortalView } from "@shared/os";
import { decideQuoteInPortal } from "@/lib/billing-api";

const inputClass = "glow-input !py-2 !text-sm";

/**
 * Accept or decline a Sent quote from the client portal. The client types their name, which is recorded
 * with the decision. Mounted by M4 in the portal, once per non-draft quote.
 */
export function PortalQuoteActions({ token, quote, onChanged }: { token: string; quote: PortalView["invoices"][number]; onChanged: () => void }): JSX.Element | null {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (quote.kind !== "quote") return null;
  const status = quoteStatus(quote, todayIso());
  if (status === "Accepted" || status === "Declined") {
    return <p className="text-xs t-muted">You {status.toLowerCase()} this quote{quote.decidedAt ? ` on ${quote.decidedAt.slice(0, 10)}` : ""}.</p>;
  }
  if (status === "Expired") return <p className="text-xs text-amber-300">This quote has expired. Ask us for a fresh one.</p>;
  if (status !== "Sent") return null;

  const decide = async (decision: "Accepted" | "Declined") => {
    setError("");
    if (name.trim().length < 2) return setError("Type your name first.");
    setBusy(true);
    try {
      await decideQuoteInPortal(token, quote.id, { decision, name: name.trim() });
      onChanged();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void decide("Accepted");
  };

  return (
    <form onSubmit={submit} className="mt-2 flex flex-wrap items-center gap-2">
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="Your full name" aria-label="Your full name" className={`${inputClass} !w-48`} />
      <button disabled={busy} className="btn-primary rounded-xl px-3 py-1.5 text-xs disabled:opacity-50">Accept quote</button>
      <button type="button" disabled={busy} onClick={() => void decide("Declined")} className="btn-ghost rounded-xl px-3 py-1.5 text-xs disabled:opacity-50">Decline</button>
      {error && <span className="w-full text-xs text-red-400">{error}</span>}
    </form>
  );
}
