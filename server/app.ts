import { Hono } from "hono";
import { cors } from "hono/cors";
import { csrf } from "hono/csrf";
import type { Area } from "../shared/team";
import type { AppEnv } from "./env";
import { errorResponse, limitBody } from "./http";
import { osRoutes, portalRoutes } from "./os";
import { adminRoutes } from "./routes/admin";
import { authRoutes, requireArea, requireUser } from "./routes/auth";
import { publicRoutes } from "./routes/public";
import { bookingAdminRoutes } from "./booking/admin";
import { bookingPublicRoutes } from "./booking/public";
import { chatAdminRoutes, chatPublicRoutes, knowledgeRoutes } from "./chat/routes";
import { leadRoutes } from "./crm/leads";
import { taskRoutes } from "./crm/tasks";
import { timelineRoutes } from "./crm/timeline";
import { expenseRoutes } from "./finance/expenses";
import { teamRoutes } from "./team/routes";
import { campaignRoutes } from "./company/campaigns";
import { hiringRoutes } from "./company/hiring";
import { peopleRoutes } from "./company/people";
import { billingRoutes } from "./billing";
import { billingPortalRoutes } from "./billing/portal";
import { careRoutes } from "./care";
import { carePortalRoutes } from "./care/portal";
import { crmRoutes } from "./crm";
import { deliveryRoutes } from "./delivery";
import { deliveryPortalRoutes } from "./delivery/portal";
import { outreachRoutes } from "./outreach";
import { reportRoutes } from "./reports";

/**
 * The whole API. Runs on Cloudflare Pages Functions (functions/api/[[route]].ts) and, in local
 * development, inside Vite through @hono/vite-dev-server with a local D1 from wrangler.
 */
const app = new Hono<AppEnv>();

app.use("/api/*", async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
});
// The owner's portfolio (chaitanyakhurana.com) posts its contact form here, so both sites share
// one inbox. Only that origin, only this endpoint, no cookies.
const PORTFOLIO_ORIGINS = [
  "https://chaitanyakhurana.com",
  "https://www.chaitanyakhurana.com",
  "http://localhost:4190",
  "http://localhost:5173",
];
app.use("/api/contact", cors({ origin: PORTFOLIO_ORIGINS, allowMethods: ["POST", "OPTIONS"], allowHeaders: ["Content-Type"], maxAge: 86400 }));
app.use("/api/*", csrf());
app.use("/api/contact", limitBody(16 * 1024));
app.use("/api/newsletter", limitBody(2 * 1024));
app.use("/api/chat", limitBody(4 * 1024));
app.use("/api/chat/*", limitBody(8 * 1024));
app.use("/api/booking/*", limitBody(8 * 1024));
app.use("/api/booking", limitBody(8 * 1024));
app.use("/api/portal/*", limitBody(8 * 1024));
app.use("/api/*", limitBody(1024 * 1024));

// Public and token-gated routes.
app.route("/", publicRoutes);
app.route("/", portalRoutes);
app.route("/", billingPortalRoutes);
app.route("/", deliveryPortalRoutes);
app.route("/", carePortalRoutes);
app.route("/", bookingPublicRoutes);
app.route("/", chatPublicRoutes);
app.route("/", authRoutes);

// Everything below requires a signed-in, active team member.
app.use("/api/admin/*", requireUser);
app.use("/api/os/*", requireUser);

// Section guards. Routes not listed here (state, team, me, timeline, export, settings) check the
// role inside the handler because what they return depends on it.
const GUARDS: Array<[string, Area]> = [
  ["/api/admin/submissions", "leads"],
  ["/api/admin/submissions/*", "leads"],
  ["/api/admin/stats", "dashboard"],
  ["/api/admin/subscribers", "subscribers"],
  ["/api/admin/site", "site"],
  ["/api/os/dashboard", "dashboard"],
  ["/api/os/leads", "leads"],
  ["/api/os/leads/*", "leads"],
  ["/api/os/leads/:id/convert", "pipeline"],
  ["/api/os/deals", "pipeline"],
  ["/api/os/deals/*", "pipeline"],
  ["/api/os/clients", "clients"],
  ["/api/os/clients/*", "clients"],
  ["/api/os/projects", "projects"],
  ["/api/os/projects/*", "projects"],
  ["/api/os/invoices", "invoices"],
  ["/api/os/invoices/*", "invoices"],
  ["/api/os/tasks", "tasks"],
  ["/api/os/tasks/*", "tasks"],
  ["/api/os/calls", "calls"],
  ["/api/os/calls/*", "calls"],
  ["/api/os/scheduling", "calls"],
  ["/api/os/chats", "chats"],
  ["/api/os/chats/*", "chats"],
  ["/api/os/kb", "knowledge"],
  ["/api/os/kb/*", "knowledge"],
  ["/api/os/chatbot", "knowledge"],
  ["/api/os/chatbot/*", "knowledge"],
  ["/api/os/expenses", "expenses"],
  ["/api/os/expenses/*", "expenses"],
  ["/api/os/openings", "hiring"],
  ["/api/os/openings/*", "hiring"],
  ["/api/os/candidates", "hiring"],
  ["/api/os/candidates/*", "hiring"],
  ["/api/os/people", "people"],
  ["/api/os/people/*", "people"],
  ["/api/os/campaigns", "campaigns"],
  ["/api/os/campaigns/*", "campaigns"],
  // Owner cockpit (migration 0005). Each module's routes live under these prefixes.
  ["/api/os/accounts", "clients"],
  ["/api/os/accounts/*", "clients"],
  ["/api/os/contacts", "clients"],
  ["/api/os/contacts/*", "clients"],
  ["/api/os/targets", "leads"],
  ["/api/os/targets/*", "leads"],
  ["/api/os/import/*", "settings"],
  ["/api/os/templates", "tasks"],
  ["/api/os/templates/*", "tasks"],
  ["/api/os/sequences", "tasks"],
  ["/api/os/sequences/*", "tasks"],
  ["/api/os/payments", "invoices"],
  ["/api/os/payments/*", "invoices"],
  ["/api/os/credit-notes", "invoices"],
  ["/api/os/credit-notes/*", "invoices"],
  ["/api/os/billing/*", "invoices"],
  ["/api/os/fx", "invoices"],
  ["/api/os/change-requests/*", "projects"],
  ["/api/os/time/*", "projects"],
  ["/api/os/care-plans", "care"],
  ["/api/os/care-plans/*", "care"],
  ["/api/os/tickets", "care"],
  ["/api/os/tickets/*", "care"],
  ["/api/os/renewals", "care"],
  ["/api/os/renewals/*", "care"],
  ["/api/os/compliance/*", "compliance"],
  ["/api/os/reports/*", "reports"],
  ["/api/os/goals", "reports"],
  ["/api/os/reviews/*", "reports"],
  ["/api/os/audit", "audit"],
  ["/api/os/health", "settings"],
  ["/api/os/health/*", "settings"],
  // Bare and nested forms of the prefixes above, so no module path falls between two guards.
  ["/api/os/import", "settings"],
  ["/api/os/billing", "invoices"],
  ["/api/os/fx/*", "invoices"],
  ["/api/os/change-requests", "projects"],
  ["/api/os/time", "projects"],
  ["/api/os/compliance", "compliance"],
  ["/api/os/reports", "reports"],
  ["/api/os/goals/*", "reports"],
  ["/api/os/reviews", "reports"],
  ["/api/os/audit/*", "audit"],
];
GUARDS.forEach(([path, area]) => app.use(path, requireArea(area)));

app.route("/", adminRoutes);
app.route("/", leadRoutes);
app.route("/", osRoutes);
app.route("/", teamRoutes);
app.route("/", timelineRoutes);
app.route("/", taskRoutes);
app.route("/", bookingAdminRoutes);
app.route("/", chatAdminRoutes);
app.route("/", knowledgeRoutes);
app.route("/", expenseRoutes);
app.route("/", hiringRoutes);
app.route("/", peopleRoutes);
app.route("/", campaignRoutes);
app.route("/", crmRoutes);
app.route("/", outreachRoutes);
app.route("/", billingRoutes);
app.route("/", deliveryRoutes);
app.route("/", careRoutes);
app.route("/", reportRoutes);

app.notFound((c) => c.json({ message: "Not found" }, 404));
app.onError(errorResponse);

export default app;
