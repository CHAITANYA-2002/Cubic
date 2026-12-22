import type { ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

// Shared bits of the public client portal. No admin UI kit here: the portal has its own look.

export const portalInput = "w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-sm t-primary placeholder:t-muted focus:border-white/30 focus:outline-none";
export const portalPrimary = "rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-sm font-medium text-black disabled:opacity-50";
export const portalGhost = "rounded-lg border border-white/15 px-4 py-2 text-sm t-secondary hover:border-white/30 disabled:opacity-50";

export function PortalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12 space-y-4">
      <h2 className="text-sm font-semibold uppercase tracking-[0.2em] t-muted">{title}</h2>
      {children}
    </section>
  );
}

export function PortalError({ error }: { error: unknown }) {
  if (!error) return null;
  return <p className="text-sm text-red-400">{error instanceof Error ? error.message : "Something went wrong. Please try again."}</p>;
}

/** A portal write that refreshes every portal query for this token. */
export function usePortalMutation<TArgs, TResult = unknown>(token: string, run: (args: TArgs) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({ mutationFn: run, onSuccess: () => queryClient.invalidateQueries({ queryKey: ["portal", token] }) });
}
