import { useState, type FormEvent } from "react";
import { ExternalLink, Trash2 } from "lucide-react";
import { DOCUMENT_KINDS, type DocumentKind } from "@shared/extras";
import { formatDate, osFetch, useOsMutation } from "@/lib/os-api";
import { useClientDocuments } from "@/lib/extras-api";
import { Badge, Empty, Field, FormError, inputClass, primaryButton } from "./ui";

type Draft = { title: string; kind: DocumentKind; url: string; docDate: string };
const blank = (): Draft => ({ title: "", kind: "Contract", url: "", docDate: new Date().toISOString().slice(0, 10) });

/** Links to a client's contracts, SOWs and files (Drive, Dropbox, OneDrive…). Files themselves stay where they are. */
export default function ClientDocuments({ clientId }: { clientId: number }) {
  const { data, isLoading } = useClientDocuments(clientId);
  const [draft, setDraft] = useState<Draft>(blank);
  const add = useOsMutation((body: Draft) => osFetch("POST", `/api/os/clients/${clientId}/documents`, body));
  const remove = useOsMutation((id: number) => osFetch("DELETE", `/api/os/clients/${clientId}/documents/${id}`));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate(draft, { onSuccess: () => setDraft(blank()) });
  };

  return (
    <div className="space-y-5">
      {isLoading ? (
        <p className="text-sm t-muted">Loading…</p>
      ) : !data?.length ? (
        <Empty>No documents yet. Paste a link to a contract, SOW or shared folder below.</Empty>
      ) : (
        <ul className="divide-y divide-white/5">
          {data.map((doc) => (
            <li key={doc.id} className="flex items-center gap-3 py-3">
              <Badge>{doc.kind}</Badge>
              <a href={doc.url} target="_blank" rel="noreferrer noopener" className="min-w-0 flex-1 truncate text-sm t-primary hover:underline">
                {doc.title} <ExternalLink className="inline h-3 w-3" aria-hidden="true" />
              </a>
              <span className="text-xs t-muted">{formatDate(doc.docDate)}</span>
              <button onClick={() => confirm(`Remove "${doc.title}" from this client? The file itself is not touched.`) && remove.mutate(doc.id)} className="t-muted hover:text-red-300" aria-label={`Remove ${doc.title}`}>
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={submit} className="space-y-3 rounded-xl border border-white/10 p-4">
        <p className="text-xs font-semibold uppercase tracking-wider t-muted">Add a document link</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name"><input required value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={inputClass} placeholder="Signed SOW v2" /></Field>
          <Field label="Type">
            <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as DocumentKind })} className={inputClass}>
              {DOCUMENT_KINDS.map((kind) => <option key={kind}>{kind}</option>)}
            </select>
          </Field>
          <Field label="Link"><input required type="url" value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} className={inputClass} placeholder="https://drive.google.com/…" /></Field>
          <Field label="Date"><input type="date" value={draft.docDate} onChange={(e) => setDraft({ ...draft, docDate: e.target.value })} className={inputClass} /></Field>
        </div>
        <p className="text-[11px] t-muted">Never paste passwords here. For credentials, link to your password manager entry instead.</p>
        <FormError error={add.error || remove.error} />
        <div className="flex justify-end"><button disabled={add.isPending} className={primaryButton}>{add.isPending ? "Adding…" : "Add link"}</button></div>
      </form>
    </div>
  );
}
