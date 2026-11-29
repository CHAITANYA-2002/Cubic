import type { CheckItem } from "@shared/company";

/** "₹40k–60k / month" style range, or the single value, or a dash. */
export function payRange(min: number, max: number): string {
  const short = (value: number) => (value >= 100_000 ? `${Math.round(value / 1000) / 100}L` : value >= 1000 ? `${Math.round(value / 1000)}k` : `${value}`);
  if (!min && !max) return "—";
  if (min && max && min !== max) return `₹${short(min)}–${short(max)}`;
  return `₹${short(max || min)}`;
}

/** Ticked items out of total, e.g. "3 / 7". */
export const progress = (items: CheckItem[]) => `${items.filter((item) => item.done).length} / ${items.length}`;

/** A list of checkboxes for onboarding / offboarding, with a box to add a custom step. */
export function Checklist({ items, onChange, label }: { items: CheckItem[]; onChange: (items: CheckItem[]) => void; label: string }) {
  const toggle = (index: number) => onChange(items.map((item, i) => (i === index ? { ...item, done: !item.done } : item)));
  const remove = (index: number) => onChange(items.filter((_, i) => i !== index));
  const add = (labelText: string) => labelText.trim() && onChange([...items, { label: labelText.trim(), done: false }]);
  const done = items.filter((item) => item.done).length;

  return (
    <fieldset className="rounded-xl border border-white/10 p-4">
      <legend className="px-1 text-xs font-medium t-secondary">
        {label} · {done}/{items.length}
      </legend>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
        <div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} />
      </div>
      <ul className="space-y-1.5">
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={item.done} onChange={() => toggle(index)} className="h-4 w-4 accent-emerald-400" aria-label={item.label} />
            <span className={item.done ? "t-muted line-through" : "t-secondary"}>{item.label}</span>
            <button type="button" onClick={() => remove(index)} className="ml-auto text-xs t-muted hover:text-red-300" aria-label={`Remove ${item.label}`}>×</button>
          </li>
        ))}
      </ul>
      <input
        className="glow-input mt-3 !py-2 !text-sm"
        placeholder="Add a step and press Enter"
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          add(event.currentTarget.value);
          event.currentTarget.value = "";
        }}
      />
    </fieldset>
  );
}
