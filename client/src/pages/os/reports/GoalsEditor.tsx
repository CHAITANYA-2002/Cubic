import { useEffect, useState, type FormEvent } from "react";
import { GOAL_METRICS, METRIC_INFO, type GoalMetric } from "@shared/reports";
import { useOsMutation } from "@/lib/os-api";
import { saveGoals, useGoals } from "@/lib/reports-api";
import { Actions, Field, FormError, inputClass, Panel, primaryButton } from "../ui";

type Draft = Record<GoalMetric, string>;

const blank = (): Draft => Object.fromEntries(GOAL_METRICS.map((metric) => [metric, ""])) as Draft;

const HINTS: Partial<Record<GoalMetric, string>> = {
  available_build_hours_week: "Used for utilisation. 30 when blank.",
  referral_share_pct: "The playbook target is 50% when blank.",
  qualified_conversations: "Monthly goal; the dashboard shows a weekly share.",
};

/** Goals for one period. Blank means no goal; saving replaces the period's goals. */
export function GoalsEditor({ period }: { period: string }) {
  // Depend on the query's own data: a `= []` default would be a new array every render and loop the effect.
  const { data: goals, isLoading } = useGoals(period);
  const [draft, setDraft] = useState<Draft>(blank);
  useEffect(() => {
    setDraft({ ...blank(), ...Object.fromEntries((goals ?? []).map((g) => [g.metric, String(g.target)])) });
  }, [goals]);
  const save = useOsMutation(() =>
    saveGoals(
      period,
      GOAL_METRICS.filter((metric) => draft[metric].trim() !== "").map((metric) => ({ metric, target: Number(draft[metric]) })),
    ),
  );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(undefined);
  };
  return (
    <Panel title={`Goals for ${period}`}>
      {isLoading ? (
        <p className="t-muted">Loading…</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {GOAL_METRICS.map((metric) => (
              <Field key={metric} label={`${METRIC_INFO[metric].label}${METRIC_INFO[metric].unit === "inr" ? " (₹)" : METRIC_INFO[metric].unit === "pct" ? " (%)" : ""}`} hint={HINTS[metric]}>
                <input type="number" min={0} step="any" value={draft[metric]} onChange={(e) => setDraft({ ...draft, [metric]: e.target.value })} className={inputClass} />
              </Field>
            ))}
          </div>
          <FormError error={save.error} />
          <Actions><button disabled={save.isPending} className={primaryButton}>{save.isSuccess ? "Saved ✓" : "Save goals"}</button></Actions>
        </form>
      )}
    </Panel>
  );
}
