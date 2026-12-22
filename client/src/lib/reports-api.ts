import { useQuery } from "@tanstack/react-query";
import type {
  AuditPage,
  CashDoc,
  CashflowReport,
  DashboardV3,
  Goal,
  GoalMetric,
  HealthCheck,
  PnlReport,
  ReceivablesReport,
  Review,
  SalesReport,
  ScorecardReport,
  WeeklyReport,
} from "@shared/reports";
import { osFetch } from "./os-api";

// Reports tab, goals, weekly reviews, the audit log and the health card. Everything sits under the
// ["os"] query key so any OS write refreshes it.

const qs = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]));
  const text = search.toString();
  return text ? `?${text}` : "";
};

export const useDashboardV3 = () => useQuery({ queryKey: ["os", "dashboard"], queryFn: () => osFetch<DashboardV3>("GET", "/api/os/dashboard") });
export const useScorecard = (period: string) => useQuery({ queryKey: ["os", "reports", "scorecard", period], queryFn: () => osFetch<ScorecardReport>("GET", `/api/os/reports/scorecard${qs({ period })}`) });
export const useSalesReport = (from: string, to: string) => useQuery({ queryKey: ["os", "reports", "sales", from, to], queryFn: () => osFetch<SalesReport>("GET", `/api/os/reports/sales${qs({ from, to })}`) });
export const usePnl = (fy: string) => useQuery({ queryKey: ["os", "reports", "pnl", fy], queryFn: () => osFetch<PnlReport>("GET", `/api/os/reports/pnl${qs({ fy })}`) });
export const useReceivables = (fy: string) => useQuery({ queryKey: ["os", "reports", "receivables", fy], queryFn: () => osFetch<ReceivablesReport>("GET", `/api/os/reports/receivables${qs({ fy })}`) });
export const useCashflow = (pipeline: boolean) =>
  useQuery({ queryKey: ["os", "reports", "cashflow", pipeline], queryFn: () => osFetch<CashflowReport>("GET", `/api/os/reports/cashflow${qs({ weeks: 13, pipeline: pipeline ? 1 : 0 })}`) });
export const useCashBalance = () => useQuery({ queryKey: ["os", "reports", "cash"], queryFn: () => osFetch<CashDoc>("GET", "/api/os/reports/cash-balance") });
export const useWeekly = (week: string) => useQuery({ queryKey: ["os", "reports", "weekly", week], queryFn: () => osFetch<WeeklyReport>("GET", `/api/os/reports/weekly${qs({ week })}`) });
export const useReviews = () => useQuery({ queryKey: ["os", "reports", "reviews"], queryFn: () => osFetch<Array<{ week: string; decision: string; updatedAt: string }>>("GET", "/api/os/reviews") });
export const useGoals = (period: string) => useQuery({ queryKey: ["os", "reports", "goals", period], queryFn: () => osFetch<Goal[]>("GET", `/api/os/goals${qs({ period })}`) });
export const useHealth = (enabled = true) => useQuery({ queryKey: ["os", "health"], queryFn: () => osFetch<HealthCheck[]>("GET", "/api/os/health"), enabled });

export const saveGoals = (period: string, goals: Array<{ metric: GoalMetric; target: number }>) => osFetch<Goal[]>("PUT", "/api/os/goals", { period, goals });
export const saveCashBalance = (balance: number, asOf: string) => osFetch<CashDoc>("PUT", "/api/os/reports/cash-balance", { balance, asOf });
export const saveReview = (week: string, body: { notes: string; decision: string; freeze: boolean }) => osFetch<Review>("PUT", `/api/os/reviews/${week}`, body);
export const sendTestMail = () => osFetch<{ sent: boolean; to: string }>("POST", "/api/os/health/mail-test", {});

export type AuditFilters = { userId?: number; entity?: string; action?: string; from?: string; to?: string };
export const fetchAudit = (filters: AuditFilters, before?: number) => osFetch<AuditPage>("GET", `/api/os/audit${qs({ ...filters, before })}`);
export const useAuditFacets = () => useQuery({ queryKey: ["os", "audit", "facets"], queryFn: () => osFetch<{ actions: string[]; entities: string[] }>("GET", "/api/os/audit/facets") });

/**
 * Compliance items due soon, read through M5's calendar endpoint. The shape is read defensively:
 * `{ due: [...] }` (or a bare array) of rows; a row counts unless it carries a filing.
 */
export const useComplianceDueCount = (enabled: boolean, from: string, to: string) =>
  useQuery({
    queryKey: ["os", "compliance", "due-count", from, to],
    enabled,
    retry: false,
    queryFn: async () => {
      const data = await osFetch<unknown>("GET", `/api/os/compliance/calendar${qs({ from, to })}`);
      const box = (data ?? {}) as { due?: unknown; items?: unknown };
      const list = Array.isArray(data) ? data : Array.isArray(box.due) ? box.due : Array.isArray(box.items) ? box.items : null;
      if (!list) return null;
      return list.filter((row) => {
        const r = (row ?? {}) as { filedOn?: string; filed?: boolean | object | null; filing?: unknown };
        return !r.filedOn && !r.filed && !r.filing;
      }).length;
    },
  });
