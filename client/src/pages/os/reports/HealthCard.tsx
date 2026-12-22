import { Link } from "wouter";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { useOsMutation } from "@/lib/os-api";
import { sendTestMail, useHealth } from "@/lib/reports-api";
import { FormError, ghostButton, Panel } from "../ui";

/** Setup and health checklist for owners and admins (the settings area). */
export function HealthCard({ lastBackupAt }: { lastBackupAt?: string }) {
  const { data = [], isLoading } = useHealth();
  const test = useOsMutation(() => sendTestMail());
  const failing = data.filter((check) => !check.ok).length;
  const backupDays = lastBackupAt ? Math.floor((Date.now() - Date.parse(lastBackupAt)) / 86_400_000) : null;
  const title = isLoading ? "Setup and health" : failing ? `Setup and health · ${failing} to fix` : "Setup and health · all good";
  return (
    <Panel title={title} action={<span className="text-xs t-muted">{backupDays === null ? "No backup recorded" : `Last backup ${backupDays === 0 ? "today" : `${backupDays}d ago`}`}</span>}>
      {isLoading ? (
        <p className="t-muted">Checking…</p>
      ) : (
        <ul className="space-y-3">
          {data.map((check) => (
            <li key={check.id} className="flex items-start gap-3 text-sm">
              {check.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />}
              <div className="min-w-0 flex-1">
                <p className="t-primary">{check.label}</p>
                <p className="text-xs t-muted">{check.detail}</p>
              </div>
              {check.id === "mail" && check.ok ? (
                <button onClick={() => test.mutate(undefined)} disabled={test.isPending} className={`${ghostButton} !px-3 !py-1 !text-xs`}>{test.isSuccess ? `Sent to ${test.data?.to}` : "Send test"}</button>
              ) : (
                !check.ok && <Link href={check.fixHref} className="shrink-0 text-xs text-[var(--accent-primary)] underline">Fix</Link>
              )}
            </li>
          ))}
        </ul>
      )}
      <FormError error={test.error} />
    </Panel>
  );
}

export default HealthCard;
