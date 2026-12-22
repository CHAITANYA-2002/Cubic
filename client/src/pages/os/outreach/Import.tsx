import { useMemo, useState, type ChangeEvent } from "react";
import { applyMapping, guessMapping, IMPORT_FIELDS, IMPORT_KINDS, IMPORT_MAX_ROWS, parseCsv, type ImportKind, type ImportResult } from "@shared/csv";
import { useOsMutation } from "@/lib/os-api";
import { runImport } from "@/lib/outreach-api";
import { Badge, Field, FormError, ghostButton, inputClass, Panel, primaryButton } from "../ui";

const KIND_LABEL: Record<ImportKind, string> = { targets: "Targets (firm/targets.csv)", leads: "Leads", deals: "Deals (firm/pipeline.csv)" };
type Parsed = { name: string; headers: string[]; rows: string[][] };

function ResultPanel({ result }: { result: ImportResult }) {
  return (
    <Panel title={result.dryRun ? "Dry run: nothing saved yet" : "Imported"}>
      <div className="flex flex-wrap gap-2 text-sm">
        <Badge tone="good">{result.dryRun ? "Would create" : "Created"} {result.create}</Badge>
        <Badge tone={result.skip.length ? "warn" : "default"}>Skipped {result.skip.length}</Badge>
        <Badge tone={result.errors.length ? "bad" : "default"}>Errors {result.errors.length}</Badge>
      </div>
      {[...result.errors.map((e) => ({ row: e.row, text: e.message, bad: true })), ...result.skip.map((s) => ({ row: s.row, text: s.reason, bad: false }))]
        .sort((a, b) => a.row - b.row)
        .slice(0, 100)
        .map((item) => (
          <p key={`${item.row}-${item.text}`} className={`mt-1 text-xs ${item.bad ? "text-red-300" : "t-muted"}`}>Row {item.row}: {item.text}</p>
        ))}
    </Panel>
  );
}

/** CSV import: upload, map columns, preview, dry run, then apply. Duplicates are skipped by the server. */
export default function Import() {
  const [kind, setKind] = useState<ImportKind>("targets");
  const [file, setFile] = useState<Parsed | null>(null);
  const [mapping, setMapping] = useState<string[]>([]);
  const [readError, setReadError] = useState<Error | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const rows = useMemo(() => (file ? applyMapping(file.rows, mapping) : []), [file, mapping]);
  const run = useOsMutation((dryRun: boolean) => runImport(kind, rows, dryRun));

  const reset = (next: Parsed | null, nextKind: ImportKind) => {
    setFile(next);
    setMapping(next ? guessMapping(next.headers, nextKind) : []);
    setResult(null);
    run.reset();
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    setReadError(null);
    if (!picked) return reset(null, kind);
    try {
      const [headers = [], ...data] = parseCsv(await picked.text());
      if (data.length > IMPORT_MAX_ROWS) throw new Error(`${data.length} rows: split the file into parts of ${IMPORT_MAX_ROWS} or fewer.`);
      reset({ name: picked.name, headers, rows: data }, kind);
    } catch (error) {
      setReadError(error instanceof Error ? error : new Error("Could not read that file"));
      reset(null, kind);
    }
  };

  const go = (dryRun: boolean) => run.mutate(dryRun, { onSuccess: (r) => setResult(r) });
  const mapped = mapping.some(Boolean);

  return (
    <div className="space-y-6">
      <Panel>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="What are you importing?">
            <select value={kind} onChange={(e) => { const next = e.target.value as ImportKind; setKind(next); reset(file, next); }} className={inputClass}>
              {IMPORT_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </Field>
          <Field label="CSV file" hint={`Up to ${IMPORT_MAX_ROWS} rows. Header row first.`}>
            <input type="file" accept=".csv,text/csv" onChange={onFile} className={inputClass} />
          </Field>
        </div>
        <FormError error={readError} />
      </Panel>

      {file && (
        <Panel title={`${file.name}: ${file.rows.length} rows`}>
          <p className="mb-3 text-xs t-muted">Check where each column goes. Unmapped columns are ignored.</p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {file.headers.map((header, index) => (
              <Field key={`${header}-${index}`} label={header || `Column ${index + 1}`}>
                <select value={mapping[index] ?? ""} onChange={(e) => { setResult(null); setMapping((prev) => prev.map((field, i) => (i === index ? e.target.value : field))); }} className={inputClass}>
                  <option value="">Ignore</option>
                  {IMPORT_FIELDS[kind].map((field) => <option key={field} value={field}>{field}</option>)}
                </select>
              </Field>
            ))}
          </div>
          {mapped && (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="t-muted"><tr>{IMPORT_FIELDS[kind].filter((f) => mapping.includes(f)).map((f) => <th key={f} className="px-2 py-1 font-medium">{f}</th>)}</tr></thead>
                <tbody>
                  {rows.slice(0, 5).map((row, i) => (
                    <tr key={i} className="border-t border-white/5 t-secondary">{IMPORT_FIELDS[kind].filter((f) => mapping.includes(f)).map((f) => <td key={f} className="max-w-[200px] truncate px-2 py-1">{row[f]}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <FormError error={run.error} />
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button disabled={!mapped || run.isPending} onClick={() => go(true)} className={ghostButton}>Dry run</button>
            <button
              disabled={!mapped || run.isPending || !result?.dryRun || result.create === 0}
              onClick={() => confirm(`Create ${result?.create ?? 0} ${kind}? Skipped and invalid rows are left out.`) && go(false)}
              className={primaryButton}
            >
              {run.isPending ? "Working…" : "Apply import"}
            </button>
          </div>
        </Panel>
      )}
      {result && <ResultPanel result={result} />}
    </div>
  );
}
