import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { accountCsvRows, daysSince, healthOf, sortByHealth, type AccountRow } from "@shared/accounts";
import { todayIso } from "@shared/os";
import { useAccounts, type AccountStageFilter } from "@/lib/crm-api";
import { formatDate, saveBlob, toCsv } from "@/lib/os-api";
import { recordHref, useCloseRecord, useRecordId } from "@/lib/record-link";
import { AccountDrawer } from "./accounts/AccountDrawer";
import { AccountForm } from "./accounts/AccountForm";
import { Badge, Empty, ghostButton, inputClass, Modal, Panel, primaryButton } from "./ui";

// The Accounts tab (tab id stays "clients"). Targets live in Outreach.
const CHIPS: Array<[AccountStageFilter, string]> = [
  ["all", "All"],
  ["Client", "Clients"],
  ["Prospect", "Prospects"],
  ["Partner", "Partners"],
  ["Churned", "Churned"],
];
const SORTS = { health: "Health (needs attention first)", touch: "Last touch (oldest first)", name: "Name", deals: "Open deals" } as const;
type SortKey = keyof typeof SORTS;
const HEALTH_TONE = { active: "good", quiet: "warn", dormant: "bad" } as const;

const accountName = (row: AccountRow) => row.company || row.name;

function sortRows(rows: AccountRow[], key: SortKey, today: string): AccountRow[] {
  if (key === "health") return sortByHealth(rows, today);
  const touchAge = (row: AccountRow) => daysSince(row.lastTouchAt || row.createdAt, today);
  const compare: Record<Exclude<SortKey, "health">, (a: AccountRow, b: AccountRow) => number> = {
    touch: (a, b) => touchAge(b) - touchAge(a),
    name: (a, b) => accountName(a).localeCompare(accountName(b)),
    deals: (a, b) => b.openDeals - a.openDeals,
  };
  return [...rows].sort(compare[key]);
}

function AccountCard({ row, today, onOpen }: { row: AccountRow; today: string; onOpen: () => void }) {
  const health = healthOf(row, today);
  return (
    <button onClick={onOpen} className="block w-full rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-left transition-colors hover:bg-white/[0.04]">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold t-primary">{accountName(row)}</p>
        <Badge tone="info">{row.stage}</Badge>
        <Badge tone={HEALTH_TONE[health]}>{health}</Badge>
        {row.dormant && <Badge tone="bad">Dormant 90d</Badge>}
        <span className="ml-auto text-xs t-muted">Last touch {row.lastTouchAt ? formatDate(row.lastTouchAt) : "never"}</span>
      </div>
      <p className="mt-1 text-xs t-muted">
        {[row.primaryContact || row.name, row.email, row.domain].filter(Boolean).join(" · ")}
      </p>
      <p className="mt-2 text-xs t-secondary">{row.openDeals} open deal{row.openDeals === 1 ? "" : "s"} · {row.activeProjects} active project{row.activeProjects === 1 ? "" : "s"}</p>
    </button>
  );
}

export default function ClientsView() {
  const [stage, setStage] = useState<AccountStageFilter>("all");
  const [sort, setSort] = useState<SortKey>("health");
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const { data = [], isLoading } = useAccounts(stage);
  const openId = useRecordId();
  const close = useCloseRecord("clients");
  const [, navigate] = useLocation();
  const today = todayIso();

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const matching = data.filter((row) => !needle || `${row.name} ${row.company} ${row.email} ${row.domain} ${row.primaryContact}`.toLowerCase().includes(needle));
    return sortRows(matching, sort, today);
  }, [data, search, sort, today]);
  const open = openId === null ? null : data.find((row) => row.id === openId);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label mb-2">Companies, contacts and relationship health</p>
          <h1 className="text-3xl t-primary">Accounts</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={() => saveBlob(new Blob([toCsv(accountCsvRows(rows))], { type: "text/csv" }), `cubic-accounts-${today}.csv`)} className={ghostButton}>Export CSV</button>
          <button onClick={() => setAdding(true)} className={primaryButton}>New account</button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Stage">
          {CHIPS.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={stage === value} onClick={() => setStage(value)} className={`rounded-full border px-3 py-1 text-xs ${stage === value ? "border-white/40 bg-white/10 t-primary" : "border-white/10 t-muted"}`}>
              {label}
            </button>
          ))}
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} className={`${inputClass} max-w-xs`} placeholder="Search name, email, domain" aria-label="Search accounts" />
        <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className={`${inputClass} !w-auto`}>
          {(Object.keys(SORTS) as SortKey[]).map((key) => <option key={key} value={key}>{SORTS[key]}</option>)}
        </select>
      </div>

      {isLoading ? (
        <p className="t-muted">Loading…</p>
      ) : rows.length === 0 ? (
        <Panel><Empty>No accounts here yet. Qualify a lead, win a deal, or add one.</Empty></Panel>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {rows.map((row) => <AccountCard key={row.id} row={row} today={today} onOpen={() => navigate(recordHref("clients", row.id))} />)}
        </div>
      )}

      <Modal open={openId !== null} onClose={close} title={open ? accountName(open) : "Account"} wide>
        {openId !== null && <AccountDrawer clientId={openId} onDeleted={close} />}
      </Modal>
      <Modal open={adding} onClose={() => setAdding(false)} title="New account" wide>
        {adding && <AccountForm account={null} stage={stage === "all" ? "Client" : stage} onClose={() => setAdding(false)} />}
      </Modal>
    </div>
  );
}
