import { useState } from "react";
import { useMe } from "@/lib/workspace-api";
import Import from "./Import";
import Sequences from "./Sequences";
import Targets from "./Targets";
import Templates from "./Templates";

const VIEWS = [
  { id: "targets", label: "Targets", area: null },
  { id: "templates", label: "Templates", area: null },
  { id: "sequences", label: "Sequences", area: null },
  { id: "import", label: "Import", area: "settings" },
] as const;

type ViewId = (typeof VIEWS)[number]["id"];

/** The Outreach tab: outbound targets, message templates, sequences and CSV import. */
export default function OutreachView() {
  const me = useMe();
  const views = VIEWS.filter((view) => view.area === null || me.areas.includes(view.area));
  const [view, setView] = useState<ViewId>("targets");
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label mb-2">Sales · agents draft, the principal sends</p>
          <h1 className="text-3xl t-primary">Outreach</h1>
        </div>
        <nav className="flex flex-wrap gap-1.5" aria-label="Outreach views">
          {views.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={view === item.id}
              onClick={() => setView(item.id)}
              className={`rounded-full border px-3.5 py-1.5 text-sm ${view === item.id ? "border-white/40 bg-white/10 t-primary" : "border-white/10 t-muted hover:t-secondary"}`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>
      {view === "targets" && <Targets />}
      {view === "templates" && <Templates />}
      {view === "sequences" && <Sequences />}
      {view === "import" && views.some((item) => item.id === "import") && <Import />}
    </div>
  );
}
