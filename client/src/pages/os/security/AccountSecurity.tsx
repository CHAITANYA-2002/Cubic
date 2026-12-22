import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { formatDate } from "@/lib/os-api";
import { disableTotp, enableTotp, regenerateCodes, revokeOtherSessions, SIGN_IN_LABELS, startTotp, useSignIns, useTotpStatus, type TotpSetup } from "@/lib/security-api";
import { istDateTime } from "@/lib/workspace-api";
import { Actions, Badge, Empty, Field, FormError, ghostButton, inputClass, Panel, primaryButton } from "../ui";

// My account → Security: two-factor sign-in, sign out other devices, and sign-in history.

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["os", "security"] });
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-amber-200">Save these recovery codes somewhere safe, like your password manager. Each works once. They will not be shown again.</p>
      <ul className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/30 p-4 font-mono text-sm t-primary">
        {codes.map((code) => <li key={code}>{code}</li>)}
      </ul>
      <Actions>
        <button type="button" onClick={() => navigator.clipboard?.writeText(codes.join("\n"))} className={ghostButton}>Copy</button>
        <button type="button" onClick={onDone} className={primaryButton}>I have saved them</button>
      </Actions>
    </div>
  );
}

function Enrol({ onCodes }: { onCodes: (codes: string[]) => void }) {
  const [setup, setSetup] = useState<TotpSetup | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(async () => onCodes((await enableTotp(code.trim())).recoveryCodes));
  };
  if (!setup) {
    return (
      <div className="space-y-3">
        <p className="text-sm t-muted">Add a 6-digit code from an authenticator app (Google Authenticator, 1Password, Authy) to every sign-in.</p>
        <FormError error={error} />
        <Actions><button disabled={busy} onClick={() => run(async () => setSetup(await startTotp()))} className={primaryButton}>Set up two-factor sign-in</button></Actions>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <ol className="list-decimal space-y-2 pl-5 text-sm t-secondary">
        <li>On your phone, open <a href={setup.otpauthUrl} className="text-[var(--accent-primary)] underline">this setup link</a>, or add an account in your authenticator app and type this key:</li>
      </ol>
      <p className="break-all rounded-xl border border-white/10 bg-black/30 p-3 font-mono text-sm t-primary">{setup.secret.match(/.{1,4}/g)?.join(" ")}</p>
      <Field label="2. Enter the 6-digit code it shows">
        <input inputMode="numeric" pattern="\d{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} className={inputClass} autoComplete="one-time-code" />
      </Field>
      <FormError error={error} />
      <Actions><button disabled={busy} className={primaryButton}>Turn on</button></Actions>
    </form>
  );
}

function Manage({ codesLeft, onCodes }: { codesLeft: number; onCodes: (codes: string[]) => void }) {
  const refresh = useRefresh();
  const [code, setCode] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
      setCode("");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  const factor = () => (/^\d{6}$/.test(code.trim()) ? { code: code.trim() } : { recoveryCode: code.trim() });
  return (
    <div className="space-y-4">
      <p className="text-sm t-secondary">On. {codesLeft} recovery code{codesLeft === 1 ? "" : "s"} left{codesLeft <= 3 ? " — make new ones soon." : "."}</p>
      <Field label="Current code" hint="Needed to make new recovery codes or turn two-factor off. A recovery code also works for turning it off.">
        <input value={code} onChange={(e) => setCode(e.target.value)} className={inputClass} autoComplete="one-time-code" />
      </Field>
      <FormError error={error} />
      <Actions>
        <button disabled={busy || !code} onClick={() => run(async () => onCodes((await regenerateCodes(code.trim())).recoveryCodes))} className={ghostButton}>New recovery codes</button>
        <button disabled={busy || !code} onClick={() => run(async () => { await disableTotp(factor()); await refresh(); })} className="rounded-xl px-4 py-2 text-sm text-red-300 hover:bg-red-500/10">Turn off</button>
      </Actions>
    </div>
  );
}

export function TwoFactorPanel() {
  const { data, isLoading } = useTotpStatus();
  const refresh = useRefresh();
  const [codes, setCodes] = useState<string[] | null>(null);
  const action = data && <Badge tone={data.enabled ? "good" : "warn"}>{data.enabled ? "On" : "Off"}</Badge>;
  return (
    <Panel title="Two-factor sign-in" action={action}>
      {isLoading || !data ? (
        <p className="t-muted">Loading…</p>
      ) : codes ? (
        <RecoveryCodes codes={codes} onDone={() => { setCodes(null); refresh(); }} />
      ) : data.enabled ? (
        <Manage codesLeft={data.recoveryCodesLeft} onCodes={setCodes} />
      ) : (
        <Enrol onCodes={setCodes} />
      )}
    </Panel>
  );
}

export function SessionsPanel() {
  const refresh = useRefresh();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<unknown>(null);
  const revoke = async () => {
    setState("busy");
    setError(null);
    try {
      await revokeOtherSessions();
      await refresh();
      setState("done");
    } catch (err) {
      setError(err);
      setState("idle");
    }
  };
  return (
    <Panel title="Devices">
      <p className="text-sm t-muted">Signed in somewhere you no longer use, or worried someone else is? This signs out every other browser and Cubic Desk. You stay signed in here.</p>
      <FormError error={error} />
      <Actions><button disabled={state === "busy"} onClick={revoke} className={ghostButton}>{state === "done" ? "Other devices signed out ✓" : "Sign out all other devices"}</button></Actions>
    </Panel>
  );
}

export function SignInHistory({ userId, title = "Sign-in history" }: { userId?: number; title?: string }) {
  const { data = [], isLoading, error } = useSignIns(userId);
  return (
    <Panel title={title}>
      {isLoading ? (
        <p className="t-muted">Loading…</p>
      ) : error ? (
        <FormError error={error} />
      ) : data.length === 0 ? (
        <Empty>No sign-ins recorded yet.</Empty>
      ) : (
        <ul className="divide-y divide-white/5 text-sm">
          {data.map((event) => (
            <li key={event.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <span className="flex items-center gap-2">
                <Badge tone={event.action === "auth.login" ? "good" : event.action === "auth.login_failed" || event.action === "auth.lockout" ? "bad" : event.action === "auth.new_device" ? "warn" : "default"}>
                  {SIGN_IN_LABELS[event.action] ?? event.action}
                </Badge>
                {event.detail && <span className="text-xs t-muted">{event.detail}</span>}
              </span>
              <span className="text-xs t-muted" title={formatDate(event.at)}>{istDateTime(event.at)} · device {event.device}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
