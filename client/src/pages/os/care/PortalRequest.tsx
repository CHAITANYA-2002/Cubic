import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { raisePortalTicket, usePortalTickets } from "@/lib/care-api";
import { formatDate } from "@/lib/os-api";

const statusClass = { Open: "text-sky-300", "Waiting on client": "text-amber-300", Resolved: "text-emerald-300" } as const;
const statusLabel = { Open: "Open", "Waiting on client": "Waiting on you", Resolved: "Resolved" } as const;

function RequestForm({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const raise = useMutation({
    mutationFn: () => raisePortalTicket(token, { name, title, body }),
    onSuccess: () => {
      setTitle("");
      setBody("");
      return queryClient.invalidateQueries({ queryKey: ["portal", token, "tickets"] });
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    raise.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs t-secondary">Your name
          <input required minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className="glow-input mt-1 !py-2.5 !text-base" autoComplete="name" />
        </label>
        <label className="block text-xs t-secondary">What do you need?
          <input required minLength={3} maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)} className="glow-input mt-1 !py-2.5 !text-base" placeholder="e.g. Update the pricing page" />
        </label>
      </div>
      <label className="block text-xs t-secondary">Details (optional)
        <textarea rows={4} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} className="glow-input mt-1 !py-2.5 !text-base" />
      </label>
      {raise.error && <p className="text-sm text-red-400">{raise.error instanceof Error ? raise.error.message : "Could not send"}</p>}
      {raise.isSuccess && <p className="text-sm text-emerald-300">Thanks. Your request is logged and the team will reply here.</p>}
      <button disabled={raise.isPending} className="btn-primary min-h-[44px] rounded-xl px-5 py-2 text-sm disabled:opacity-50">{raise.isPending ? "Sending…" : "Raise request"}</button>
    </form>
  );
}

/** Client portal: "raise a request" plus the client's requests with the notes shared with them. */
export function PortalRequest({ token }: { token: string }): JSX.Element | null {
  const { data: tickets = [], error } = usePortalTickets(token);
  if (error) return null;
  return (
    <section className="mt-12 space-y-4">
      <h2 className="text-sm font-semibold uppercase tracking-[0.2em] t-muted">Support requests</h2>
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6">
        <RequestForm token={token} />
      </div>
      {tickets.length > 0 && (
        <ul className="space-y-3">
          {tickets.map((ticket) => (
            <li key={ticket.id} className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="t-primary">{ticket.title}</p>
                <p className={`text-xs ${statusClass[ticket.status]}`}>{statusLabel[ticket.status]} · raised {formatDate(ticket.openedAt)}</p>
              </div>
              {ticket.notes.length > 0 && (
                <ul className="mt-3 space-y-2 border-l border-white/10 pl-4">
                  {ticket.notes.map((note, index) => (
                    <li key={`${note.at}-${index}`} className="text-sm">
                      <p className="text-xs t-muted">{note.by} · {formatDate(note.at)}</p>
                      <p className="whitespace-pre-line t-secondary">{note.text}</p>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
