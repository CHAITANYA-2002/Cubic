import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { healthOf, type AccountDetail } from "@shared/accounts";
import { formatMoney, type BillingCurrency } from "@shared/money";
import { todayIso, type Client } from "@shared/os";
import { useAccount } from "@/lib/crm-api";
import { formatDate, formatInr, osFetch, useOsMutation } from "@/lib/os-api";
import { recordHref } from "@/lib/record-link";
import { useMe } from "@/lib/workspace-api";
import { ClientMoney } from "../billing/ClientMoney";
import { ClientCare } from "../care/ClientCare";
import ClientDocuments from "../ClientDocuments";
import { SendMenu } from "../outreach/SendMenu";
import { SequenceButton } from "../outreach/SequenceButton";
import { Badge, Empty, FormError, ghostButton } from "../ui";
import { AccountForm } from "./AccountForm";
import { AccountTimeline } from "./AccountTimeline";
import { ContactsPanel } from "./ContactsPanel";

export const portalUrl = (client: Pick<Client, "portalToken">) => `${window.location.origin}/portal/${client.portalToken}`;
const HEALTH_TONE = { active: "good", quiet: "warn", dormant: "bad" } as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t border-white/10 pt-5">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] t-muted">{title}</p>
      {children}
    </section>
  );
}

function PortalActions({ account }: { account: Client }) {
  const [copied, setCopied] = useState(false);
  const rotate = useOsMutation(() => osFetch("POST", `/api/os/clients/${account.id}/rotate-portal`));
  async function copy() {
    try {
      await navigator.clipboard.writeText(portalUrl(account));
      setCopied(true);
    } catch {
      prompt("Copy the portal link:", portalUrl(account));
    }
  }
  return (
    <>
      <button type="button" onClick={copy} className={ghostButton}>{copied ? "Link copied" : "Copy portal link"}</button>
      <a href={portalUrl(account)} target="_blank" rel="noreferrer" className={ghostButton}>Preview portal</a>
      <button type="button" onClick={() => confirm("Revoke the current portal link and issue a new one?") && rotate.mutate(undefined)} className="px-2 text-xs t-muted hover:t-primary">Reset link</button>
      <FormError error={rotate.error} />
    </>
  );
}

function Records({ detail }: { detail: AccountDetail }) {
  const me = useMe();
  const has = (area: string) => me.areas.includes(area as (typeof me.areas)[number]);
  return (
    <>
      {has("pipeline") && (
        <Section title={`Deals (${detail.deals.length})`}>
          {detail.deals.length === 0 ? <Empty>No deals.</Empty> : (
            <ul className="space-y-1 text-sm">
              {detail.deals.map((deal) => (
                <li key={deal.id} className="flex flex-wrap items-center gap-2">
                  <Link href={recordHref("pipeline", deal.id)} className="t-primary hover:underline">{deal.title}</Link>
                  <Badge tone={deal.stage === "Won" ? "good" : deal.stage === "Lost" ? "bad" : "info"}>{deal.stage}</Badge>
                  <span className="text-xs t-muted">{deal.currency === "INR" ? formatInr(deal.valueInr) : formatMoney(deal.valueForeign, deal.currency as BillingCurrency)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
      {(has("projects") || has("invoices")) && (
        <Section title={`Projects (${detail.projects.length})`}>
          {detail.projects.length === 0 ? <Empty>No projects.</Empty> : (
            <ul className="space-y-1 text-sm">
              {detail.projects.map((project) => (
                <li key={project.id} className="flex flex-wrap items-center gap-2">
                  {has("projects") ? <Link href={recordHref("projects", project.id)} className="t-primary hover:underline">{project.name}</Link> : <span className="t-primary">{project.name}</span>}
                  <Badge>{project.status}</Badge>
                  {project.budget !== null && project.currency && <span className="text-xs t-muted">{formatMoney(project.budget, project.currency as BillingCurrency)}</span>}
                  {project.dueDate && <span className="text-xs t-muted">due {formatDate(project.dueDate)}</span>}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
      {has("leads") && detail.leads.length > 0 && (
        <Section title={`Leads (${detail.leads.length})`}>
          <ul className="space-y-1 text-sm">
            {detail.leads.map((lead) => (
              <li key={lead.id} className="flex flex-wrap items-center gap-2">
                <Link href={recordHref("leads", lead.id)} className="t-primary hover:underline">{lead.name}</Link>
                <Badge>{lead.status}</Badge>
                <span className="text-xs t-muted">{lead.source} · {formatDate(lead.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

/** The account drawer: health, contacts, deals, projects, money, care, documents, portal and history. */
export function AccountDrawer({ clientId, onDeleted }: { clientId: number; onDeleted?: () => void }) {
  const me = useMe();
  const { data: detail, isLoading, error } = useAccount(clientId);
  const [editing, setEditing] = useState(false);
  if (isLoading) return <p className="t-muted">Loading…</p>;
  if (!detail) return <FormError error={error ?? new Error("Account not found")} />;
  const { account } = detail;
  const health = healthOf({ lastTouchAt: detail.lastTouchAt, createdAt: account.createdAt, openDeals: detail.deals.filter((d) => d.stage !== "Won" && d.stage !== "Lost").length, activeProjects: detail.projects.filter((p) => ["Planning", "Active", "Review"].includes(p.status)).length }, todayIso());
  const primary = detail.contacts.find((person) => person.isPrimary) ?? detail.contacts[0];
  const to = { name: primary?.name ?? account.name, email: primary?.email || account.email, phone: primary?.phone || account.phone, company: account.company || account.name };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="info">{account.stage}</Badge>
        <Badge tone={HEALTH_TONE[health]}>{health}</Badge>
        {detail.dormant && <Badge tone="bad">Dormant 90d</Badge>}
        <span className="text-xs t-muted">Last touch {detail.lastTouchAt ? formatDate(detail.lastTouchAt) : "never"}{account.domain && ` · ${account.domain}`}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setEditing(!editing)} className={ghostButton}>{editing ? "Close editor" : "Edit account"}</button>
        <SendMenu entity="client" id={account.id} to={to} />
        <SequenceButton entity="client" id={account.id} />
        {account.stage !== "Target" && <PortalActions account={account} />}
      </div>
      {editing && <AccountForm account={account} onClose={() => setEditing(false)} onDeleted={onDeleted} />}
      <Section title="Contacts"><ContactsPanel clientId={account.id} /></Section>
      <Records detail={detail} />
      {me.areas.includes("invoices") && <ClientMoney clientId={account.id} />}
      {me.areas.includes("care") && <ClientCare clientId={account.id} />}
      <Section title="Documents"><ClientDocuments clientId={account.id} /></Section>
      <Section title="History"><AccountTimeline clientId={account.id} /></Section>
    </div>
  );
}
