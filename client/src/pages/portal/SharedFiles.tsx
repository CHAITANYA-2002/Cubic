import { ExternalLink } from "lucide-react";
import { usePortalDocuments } from "@/lib/delivery-api";
import { formatDate } from "@/lib/os-api";
import { PortalSection } from "./common";

/** Document links the team chose to share in the portal. Files stay where they are. */
export function SharedFiles({ token, projectName }: { token: string; projectName: (id: number | null) => string }) {
  const { data = [] } = usePortalDocuments(token);
  if (data.length === 0) return null;
  return (
    <PortalSection title="Shared files">
      <ul className="divide-y divide-white/5 rounded-2xl border border-white/10">
        {data.map((doc) => (
          <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
            <a href={doc.url} target="_blank" rel="noreferrer noopener" className="t-primary hover:underline">
              {doc.title} <ExternalLink className="inline h-3 w-3" aria-hidden="true" />
            </a>
            <span className="text-xs t-muted">{[doc.kind, projectName(doc.projectId), formatDate(doc.docDate)].filter(Boolean).join(" · ")}</span>
          </li>
        ))}
      </ul>
    </PortalSection>
  );
}
