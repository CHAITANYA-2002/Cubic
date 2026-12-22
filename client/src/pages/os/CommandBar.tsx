import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Bell, Search, X } from "lucide-react";
import type { SearchHit } from "@shared/extras";
import { loadSeen, saveSeen, searchOs, useActivity } from "@/lib/extras-api";
import { formatDate } from "@/lib/os-api";

const KIND_LABEL: Record<SearchHit["kind"], string> = {
  lead: "Lead",
  deal: "Deal",
  client: "Account",
  contact: "Contact",
  project: "Project",
  invoice: "Invoice",
  person: "Person",
  task: "Task",
  ticket: "Ticket",
};

/** Ctrl/Cmd+K search across the workspace. */
function SearchDialog({ onClose }: { onClose: () => void }) {
  const [, navigate] = useLocation();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    let live = true;
    setBusy(true);
    const timer = setTimeout(() => {
      searchOs(q.trim())
        .then((res) => live && (setHits(res.hits), setActive(0)))
        .catch(() => live && setHits([]))
        .finally(() => live && setBusy(false));
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q]);

  const open = (hit: SearchHit) => {
    navigate(hit.href);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[12vh]" onClick={onClose} role="presentation">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/10 bg-[#111113] shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Search workspace">
        <div className="flex items-center gap-3 border-b border-white/10 px-4">
          <Search className="h-4 w-4 t-muted" aria-hidden="true" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") (e.preventDefault(), setActive((i) => Math.min(i + 1, hits.length - 1)));
              if (e.key === "ArrowUp") (e.preventDefault(), setActive((i) => Math.max(i - 1, 0)));
              if (e.key === "Enter" && hits[active]) open(hits[active]);
            }}
            placeholder="Search leads, deals, clients, projects, invoices, people, tasks…"
            className="h-14 flex-1 bg-transparent text-sm t-primary outline-none placeholder:text-white/30"
            aria-label="Search"
          />
          <kbd className="rounded border border-white/10 px-1.5 text-[10px] t-muted">Esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2">
          {q.trim().length < 2 && <li className="px-3 py-6 text-center text-sm t-muted">Type at least 2 letters.</li>}
          {q.trim().length >= 2 && !busy && hits.length === 0 && <li className="px-3 py-6 text-center text-sm t-muted">Nothing found.</li>}
          {hits.map((hit, index) => (
            <li key={`${hit.kind}-${hit.id}`}>
              <button
                onClick={() => open(hit)}
                onMouseEnter={() => setActive(index)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${index === active ? "bg-white/10" : ""}`}
              >
                <span className="w-16 shrink-0 text-[10px] uppercase tracking-wider t-muted">{KIND_LABEL[hit.kind]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm t-primary">{hit.title}</span>
                  {hit.detail && <span className="block truncate text-xs t-muted">{hit.detail}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Bell with unread count. Opening it marks everything up to now as seen. */
function ActivityBell() {
  const { data } = useActivity();
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(loadSeen);
  const [, navigate] = useLocation();
  const items = data?.items ?? [];
  const unread = items.filter((item) => item.at > seen).length;

  const toggle = () => {
    setOpen((value) => !value);
    if (!open && data) {
      saveSeen(data.now);
      setSeen(data.now);
    }
  };

  return (
    <div className="relative">
      <button onClick={toggle} className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 t-muted hover:t-primary" aria-label={`Notifications${unread ? `, ${unread} new` : ""}`} aria-expanded={open}>
        <Bell className="h-4 w-4" />
        {unread > 0 && <span className="absolute -right-1 -top-1 min-w-[18px] rounded-full bg-[var(--accent-primary)] px-1 text-center text-[10px] font-semibold leading-[18px] text-black">{unread > 99 ? "99+" : unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-white/10 bg-[#111113] shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <p className="text-sm font-semibold t-primary">Last 7 days</p>
            <button onClick={() => setOpen(false)} className="t-muted hover:t-primary" aria-label="Close"><X className="h-4 w-4" /></button>
          </div>
          <ul className="max-h-[60vh] overflow-y-auto p-2">
            {items.length === 0 && <li className="px-3 py-6 text-center text-sm t-muted">All quiet.</li>}
            {items.map((item) => (
              <li key={item.key}>
                <button onClick={() => (navigate(item.href), setOpen(false))} className="w-full rounded-xl px-3 py-2.5 text-left hover:bg-white/5">
                  <span className="block text-sm t-primary">{item.title}</span>
                  <span className="block text-xs t-muted">{item.detail ? `${item.detail} · ` : ""}{formatDate(item.at.slice(0, 10))}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function CommandBar() {
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="mb-6 flex items-center justify-end gap-2">
      <button onClick={() => setSearching(true)} className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/10 px-3 text-sm t-muted hover:t-primary sm:max-w-xs" aria-label="Search (Ctrl+K)">
        <Search className="h-4 w-4 shrink-0" />
        <span className="truncate">Search…</span>
        <kbd className="ml-auto hidden rounded border border-white/10 px-1.5 text-[10px] sm:inline">Ctrl K</kbd>
      </button>
      <ActivityBell />
      {searching && <SearchDialog onClose={() => setSearching(false)} />}
    </div>
  );
}
