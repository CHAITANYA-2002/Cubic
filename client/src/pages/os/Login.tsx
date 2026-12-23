import { useState, type FormEvent } from "react";
import { LogoMark } from "@/components/site/Logo";
import { signInCode, signInStep } from "@/lib/security-api";

const errorText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

function PasswordStep({ onChallenge }: { onChallenge: (challenge: string) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const step = await signInStep(email.trim(), password);
      setPassword("");
      if ("challenge" in step) onChallenge(step.challenge);
    } catch (err) {
      setError(errorText(err, "Sign in failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor="admin-email" className="mb-1.5 block text-xs font-medium t-secondary">Work email <span className="t-muted">(owner: leave blank)</span></label>
      <input id="admin-email" name="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="glow-input mb-3" autoFocus />
      <label htmlFor="admin-password" className="mb-1.5 block text-xs font-medium t-secondary">Password</label>
      <input
        id="admin-password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="glow-input mb-3"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "admin-login-error" : undefined}
      />
      {error && <p id="admin-login-error" role="alert" className="mb-3 text-sm text-red-400">{error}</p>}
      <button disabled={busy} className="btn-primary h-12 w-full rounded-xl disabled:opacity-50">{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

function CodeStep({ challenge, onRestart }: { challenge: string; onRestart: () => void }) {
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await signInCode(challenge, recovery ? { recoveryCode: code.trim() } : { code: code.replace(/\s/g, "") });
    } catch (err) {
      setError(errorText(err, "That code did not work"));
      setCode("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor="admin-code" className="mb-1.5 block text-xs font-medium t-secondary">{recovery ? "Recovery code" : "6-digit code from your authenticator app"}</label>
      <input
        id="admin-code"
        name="code"
        inputMode={recovery ? "text" : "numeric"}
        autoComplete="one-time-code"
        pattern={recovery ? undefined : "\\d{6}"}
        maxLength={recovery ? 20 : 6}
        required
        value={code}
        onChange={(e) => setCode(e.target.value)}
        className="glow-input mb-3 tracking-[0.3em]"
        autoFocus
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "admin-code-error" : undefined}
      />
      {error && <p id="admin-code-error" role="alert" className="mb-3 text-sm text-red-400">{error}</p>}
      <button disabled={busy} className="btn-primary h-12 w-full rounded-xl disabled:opacity-50">{busy ? "Checking…" : "Verify"}</button>
      <div className="mt-4 flex justify-between text-xs">
        <button type="button" onClick={() => { setRecovery(!recovery); setCode(""); setError(""); }} className="t-muted hover:t-primary">
          {recovery ? "Use the authenticator code" : "Lost your phone? Use a recovery code"}
        </button>
        <button type="button" onClick={onRestart} className="t-muted hover:t-primary">Start again</button>
      </div>
    </form>
  );
}

/** The Cubic OS sign-in screen: password, then a TOTP or recovery code when 2FA is on. */
export default function Login() {
  const [challenge, setChallenge] = useState<string | null>(null);
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="glass-card w-full max-w-md p-8">
        <LogoMark className="mb-6 h-[42px] w-[42px] t-primary" />
        <p className="label mb-4">Private access</p>
        <h1 className="mb-2 text-3xl t-primary">Cubic OS</h1>
        <p className="mb-6 text-sm t-muted">{challenge ? "Two-factor sign-in is on for this account." : "Sales, delivery and billing for the CubicTech team."}</p>
        {challenge ? <CodeStep challenge={challenge} onRestart={() => setChallenge(null)} /> : <PasswordStep onChallenge={setChallenge} />}
      </div>
    </main>
  );
}
