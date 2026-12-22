import { Link, useLocation } from "wouter";
import { invoiceLabel, type Invoice, type Milestone, type Project } from "@shared/os";
import { osFetch, useOsMutation, useOsState } from "@/lib/os-api";
import { recordHref } from "@/lib/record-link";

/**
 * "Invoice" on a project milestone. Creates a Draft through /api/os/invoices/from-milestone (GST head
 * derived, due date from payment terms) and opens it; once billed it reads "Invoiced CT/26-27/014".
 * Mounted by M4 in Projects, money roles only.
 */
export function MilestoneInvoiceButton({ project, milestone }: { project: Project; milestone: Milestone }): JSX.Element | null {
  const { data } = useOsState();
  const [, navigate] = useLocation();
  const create = useOsMutation(() => osFetch<Invoice>("POST", "/api/os/invoices/from-milestone", { projectId: project.id, milestoneId: milestone.id }));
  const existing = data?.invoices.find((i) => i.kind === "invoice" && i.projectId === project.id && i.milestoneId === milestone.id && i.status !== "Cancelled");

  if (existing) {
    return (
      <Link href={recordHref("invoices", existing.id)} className="text-xs t-muted hover:t-primary">
        Invoiced {invoiceLabel(existing)}
      </Link>
    );
  }
  if (milestone.amountInr <= 0) return null;
  const error = create.error instanceof Error ? create.error.message : "";
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={create.isPending}
        onClick={() => create.mutate(undefined, { onSuccess: (invoice) => navigate(recordHref("invoices", invoice.id)) })}
        className="text-xs text-[var(--accent-primary)] hover:underline disabled:opacity-50"
      >
        {create.isPending ? "Creating…" : "Invoice"}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </span>
  );
}
