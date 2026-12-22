import { useQuery } from "@tanstack/react-query";
import type { Me } from "@shared/team";
import { announceAuth, ApiError, osFetch } from "./os-api";

// Sign-in (two steps when 2FA is on), two-factor enrolment, sessions and sign-in history.

export type SignInStep = { me: Me } | { challenge: string };

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.message ?? "Sign in failed");
  return data as T;
}

/** Step one: email and password. Returns the challenge when the account has 2FA on. */
export async function signInStep(email: string, password: string): Promise<SignInStep> {
  const data = await postJson<Me | { needsTotp: true; challenge: string }>("/api/admin/login", { email, password });
  if ("needsTotp" in data) return { challenge: data.challenge };
  announceAuth(true);
  return { me: data };
}

/** Step two: the 6-digit code, or a recovery code. */
export async function signInCode(challenge: string, factor: { code?: string; recoveryCode?: string }): Promise<Me> {
  const me = await postJson<Me>("/api/admin/login/totp", { challenge, ...factor });
  announceAuth(true);
  return me;
}

export type TotpStatus = { enabled: boolean; pending: boolean; recoveryCodesLeft: number };
export type TotpSetup = { secret: string; otpauthUrl: string };
export type SignInEvent = { id: number; at: string; action: string; device: string; detail: string };
export type MemberSecurity = { id: number; totpEnabled: boolean; lockedUntil: string; failedLogins: number; lastLoginAt: string };

export const useTotpStatus = () => useQuery({ queryKey: ["os", "security", "totp"], queryFn: () => osFetch<TotpStatus>("GET", "/api/admin/totp") });
export const useSignIns = (userId?: number) =>
  useQuery({ queryKey: ["os", "security", "logins", userId ?? "me"], queryFn: () => osFetch<SignInEvent[]>("GET", `/api/admin/logins${userId ? `?userId=${userId}` : ""}`) });
export const useTeamSecurity = (enabled: boolean) =>
  useQuery({ queryKey: ["os", "security", "team"], queryFn: () => osFetch<MemberSecurity[]>("GET", "/api/os/team/security"), enabled });

export const startTotp = () => osFetch<TotpSetup>("POST", "/api/admin/totp/setup", {});
export const enableTotp = (code: string) => osFetch<{ recoveryCodes: string[] }>("POST", "/api/admin/totp/enable", { code });
export const disableTotp = (factor: { code?: string; recoveryCode?: string }) => osFetch<{ ok: true }>("POST", "/api/admin/totp/disable", factor);
export const regenerateCodes = (code: string) => osFetch<{ recoveryCodes: string[] }>("POST", "/api/admin/totp/recovery-codes", { code });
export const revokeOtherSessions = () => osFetch<{ ok: true }>("POST", "/api/admin/sessions/revoke-others", {});
export const unlockMember = (id: number) => osFetch<{ ok: true }>("POST", `/api/os/team/${id}/unlock`, {});
export const resetMemberTotp = (id: number) => osFetch<{ ok: true }>("POST", `/api/os/team/${id}/reset-2fa`, {});

export const SIGN_IN_LABELS: Record<string, string> = {
  "auth.login": "Signed in",
  "auth.login_failed": "Failed sign-in",
  "auth.lockout": "Locked out",
  "auth.new_device": "New device",
  "auth.totp": "Two-factor changed",
  "auth.revoke_sessions": "Signed out other devices",
};

export const isLockedNow = (lockedUntil: string) => Boolean(lockedUntil && Date.parse(lockedUntil) > Date.now());
