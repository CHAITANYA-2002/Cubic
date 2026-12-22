import type { StatementSection } from "@shared/billing";
import { formatDate } from "@/lib/os-api";
import { money } from "./labels";

/** One currency's statement: opening balance, dated lines with a running balance, closing balance. */
export function StatementTable({ section, light = false }: { section: StatementSection; light?: boolean }) {
  const muted = light ? "text-neutral-500" : "t-muted";
  const strong = light ? "text-neutral-900" : "t-primary";
  return (
    <table className="w-full text-left text-sm">
      <thead className={muted}>
        <tr>{["Date", "Reference", "Details", "Debit", "Credit", "Balance"].map((h) => <th key={h} className="pb-2 font-medium">{h}</th>)}</tr>
      </thead>
      <tbody>
        <tr><td colSpan={5} className={`py-1 ${muted}`}>Opening balance</td><td className={`py-1 ${strong}`}>{money(section.opening, section.currency)}</td></tr>
        {section.lines.map((line, index) => (
          <tr key={`${line.ref}-${line.kind}-${index}`} className={light ? "border-t border-neutral-100" : "border-t border-white/5"}>
            <td className={`py-1 ${muted}`}>{formatDate(line.date)}</td>
            <td className={`py-1 ${strong}`}>{line.ref}</td>
            <td className={`py-1 ${muted}`}>{line.description}</td>
            <td className="py-1">{line.debit ? money(line.debit, section.currency) : ""}</td>
            <td className="py-1">{line.credit ? money(line.credit, section.currency) : ""}</td>
            <td className={`py-1 ${strong}`}>{money(line.balance, section.currency)}</td>
          </tr>
        ))}
        <tr className={light ? "border-t border-neutral-300" : "border-t border-white/10"}>
          <td colSpan={5} className={`py-1 font-semibold ${strong}`}>Closing balance ({section.currency})</td>
          <td className={`py-1 font-semibold ${strong}`}>{money(section.closing, section.currency)}</td>
        </tr>
      </tbody>
    </table>
  );
}
