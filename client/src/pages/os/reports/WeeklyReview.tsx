import { useEffect, useState, type FormEvent } from "react";
import { addDays, weekStart, type WeeklySnapshot } from "@shared/reports";
import { todayIso } from "@shared/os";
import { formatDate, useOsMutation } from "@/lib/os-api";
import { saveReview, useReviews, useWeekly } from "@/lib/reports-api";
import { istDateTime } from "@/lib/workspace-api";
import { Actions, Field, FormError, ghostButton, inputClass, Panel, primaryButton } from "../ui";
import { CsvButton, inr0, ScoreTile } from "./parts";

const NUMBERS: Array<{ key: keyof WeeklySnapshot; label: string; money?: boolean }> = [
  { key: "newLeads", label: "New leads" },
  { key: "qualified", label: "Qualified conversations" },
  { key: "dealsWon", label: "Deals won" },
  { key: "bookedInr", label: "Booked", money: true },
  { key: "collectedExGstInr", label: "Collected ex-GST", money: true },
  { key: "receivableInr", label: "Owed to us", money: true },
  { key: "overdueInr", label: "Overdue", money: true },
  { key: "openPipelineInr", label: "Open pipeline", money: true },
  { key: "weightedPipelineInr", label: "Weighted pipeline", money: true },
];

function Snapshot({ snapshot }: { snapshot: WeeklySnapshot }) {
  const value = (n: (typeof NUMBERS)[number]) => {
    const raw = Number(snapshot[n.key] ?? 0);
    return n.money ? inr0(raw) : String(raw);
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {NUMBERS.map((n) => (
          <div key={n.key} className="rounded-xl border border-white/10 p-3">
            <p className="text-[11px] uppercase tracking-[0.14em] t-muted">{n.label}</p>
            <p className="mt-1 text-lg font-semibold t-primary">{value(n)}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">{snapshot.scorecard.map((row) => <ScoreTile key={row.metric} row={row} />)}</div>
      <CsvButton filename={`cubic-week-${snapshot.week}.csv`} header={["Number", "Value"]} rows={NUMBERS.map((n) => [n.label, snapshot[n.key] as number])} />
    </div>
  );
}

function ReviewForm({ week, notes: savedNotes, decision: savedDecision, frozen }: { week: string; notes: string; decision: string; frozen: boolean }) {
  const [notes, setNotes] = useState(savedNotes);
  const [decision, setDecision] = useState(savedDecision);
  useEffect(() => {
    setNotes(savedNotes);
    setDecision(savedDecision);
  }, [week, savedNotes, savedDecision]);
  const save = useOsMutation((freeze: boolean) => saveReview(week, { notes, decision, freeze }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(false);
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="The one decision this week" hint="One thing you will do differently, written so you can check it next Monday.">
        <input value={decision} maxLength={600} onChange={(e) => setDecision(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Notes">
        <textarea value={notes} maxLength={4000} rows={6} onChange={(e) => setNotes(e.target.value)} className={inputClass} />
      </Field>
      <FormError error={save.error} />
      <Actions>
        {frozen && <button type="button" disabled={save.isPending} onClick={() => save.mutate(true)} className={ghostButton}>Refreeze with today's numbers</button>}
        <button disabled={save.isPending} className={primaryButton}>{save.isSuccess ? "Saved ✓" : frozen ? "Save" : "Save and freeze numbers"}</button>
      </Actions>
    </form>
  );
}

export default function WeeklyReview() {
  const [week, setWeek] = useState(weekStart(todayIso()));
  const { data, isLoading, error } = useWeekly(week);
  const { data: past = [] } = useReviews();
  const frozen = data?.review?.snapshot ?? null;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setWeek(addDays(week, -7))} className={ghostButton}>← Previous</button>
        <span className="px-2 text-sm t-primary">Week of {formatDate(week)}</span>
        <button onClick={() => setWeek(addDays(week, 7))} disabled={week >= weekStart(todayIso())} className={ghostButton}>Next →</button>
      </div>
      {isLoading ? <p className="t-muted">Loading…</p> : error || !data ? <p className="text-red-400">{error instanceof Error ? error.message : "Could not load the week"}</p> : (
        <div className="grid gap-6 xl:grid-cols-[3fr_2fr]">
          <Panel title={frozen ? `Frozen ${istDateTime(frozen.frozenAt)}` : "Live numbers (not yet frozen)"}>
            <Snapshot snapshot={frozen ?? data.live} />
          </Panel>
          <div className="space-y-6">
            <Panel title="Review">
              <ReviewForm week={week} notes={data.review?.notes ?? ""} decision={data.review?.decision ?? ""} frozen={Boolean(frozen)} />
            </Panel>
            <Panel title="Past decisions">
              {past.length === 0 ? <p className="text-sm t-muted">No reviews saved yet.</p> : (
                <ul className="space-y-2 text-sm">
                  {past.map((r) => (
                    <li key={r.week}>
                      <button onClick={() => setWeek(r.week)} className="text-left">
                        <span className="text-xs t-muted">{formatDate(r.week)}</span>
                        <span className="block t-secondary">{r.decision || "No decision recorded"}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
