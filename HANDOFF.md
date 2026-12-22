# CubicTech Website — Handoff

**Repo:** `D:\Ck\Programming\github\Cubic` (origin: `github.com/CHAITANYA-2002/Cubic`)
**Branch:** `main` — currently **17 commits ahead of origin (not pushed)**
**Last commit:** `5aafff6` Merge remote-tracking branch 'premium/main'

Purpose: portfolio/showcase site to link from LinkedIn. Visitors browse the work; interested
people submit the contact form so the owner can see what they want.

---

## 1. Run locally

```bash
npm install
cp .dev.vars.example .dev.vars      # set ADMIN_PASSWORD and a 32+ char SESSION_SECRET
npm run db:migrate:local            # creates the local D1 database (.wrangler/, gitignored)
npm run dev                         # http://localhost:5000 — Vite + the Hono API on local D1
```

| Script | Does |
|---|---|
| `npm run dev` | Vite on port 5000; `/api/*` served by `server/app.ts` (Hono) via `@hono/vite-dev-server` with wrangler's local D1 + `.dev.vars` |
| `npm run check` | TypeScript typecheck |
| `npm run build` / `build:static` | Client to `dist/public` |
| `npm run preview` | Build, then run the real Pages runtime locally (`wrangler pages dev`, port 8788) |
| `npm run db:migrate:local` / `db:migrate:remote` | Apply `migrations/*.sql` to the local / Cloudflare D1 database |
| `npm run deploy` | Build and `wrangler pages deploy` (needs `wrangler login`) |

---

## 2. Stack

React 18 + TypeScript + Vite · wouter (routing) · Tailwind + shadcn/ui · framer-motion
Hono on Cloudflare Pages Functions · Cloudflare D1 (SQLite) · Zod validation

```
client/src/pages        route components
client/src/components   shared UI (Navbar, Footer, HeroBackdrop, AdvancedCursor, ...)
server/                 app.ts (Hono API), routes/, os/, db/ (D1 mapping), security/, site/
functions/api/          Cloudflare Pages Functions entry ([[route]].ts → server/app.ts)
migrations/             D1 SQL migrations
shared/                 schema.ts, os.ts, site.ts (Zod), routes.ts (typed API contract)
```

### Routes
`/` `/services` `/services/{web-development,ui-ux-design,web-applications,maintenance,ai-solutions,digital-marketing}`
`/work` `/insights` `/about` `/contact` `/admin` `/privacy` `/terms` `/cookies`

### Design system
Near-black `#0B0B0C` + rose-gold `#D6A77A`. Utility classes in `client/src/index.css`:
`container-w`, `section-pad`, `t-primary|secondary|muted|deco|ghost`, `glass`, `glass-card`,
`blob`, `btn-primary`, `btn-ghost`, `text-gradient`, `label`, `divider`, `aurora`.
Each service has a signature accent colour (blue / pink / cyan / violet / emerald / orange)
used on its Services-grid card **and** carried into its detail page hero + eyebrow label.

---

## 3. API

Hono app in `server/` (entry `server/app.ts`), deployed as Cloudflare Pages Functions
(`functions/api/[[route]].ts`), data in Cloudflare D1 (`migrations/`).

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/contact` | — | Zod-validated, honeypot `botcheck`, 5/min per IP; stores the lead in D1 |
| POST | `/api/newsletter` | — | Unique email in D1, 5/min per IP |
| GET | `/api/site` | — | Site settings (defaults from `shared/site.ts` + admin overrides), cached 60 s |
| GET | `/api/geo` | — | `{ country, currency }` from Cloudflare geolocation |
| GET | `/api/portal/:token` | token | One client's projects, milestones and issued documents |
| POST | `/api/admin/login` | — | Body `{password}`; sets an HttpOnly signed session cookie (12 h). 5 failures / IP / 15 min → 429 |
| POST | `/api/admin/logout` | — | Clears the cookie |
| GET | `/api/admin/session` | cookie | 200 when signed in, else 401 |
| GET/PATCH/DELETE | `/api/admin/submissions[/:id]` | cookie | Leads |
| GET | `/api/admin/stats`, `/api/admin/subscribers` | cookie | Counts, newsletter list |
| PUT | `/api/admin/site` | cookie | Save site settings |
| * | `/api/os/*` | cookie | Cubic OS (see §10) |

There is no default password: admin login is disabled until `ADMIN_PASSWORD` and
`SESSION_SECRET` are set.

---

## 4. Where contact submissions go — READ THIS

Every submission is stored in D1 and shows in `/admin` → Inbox. If `VITE_WEB3FORMS_KEY` is set at
build time, the browser also sends it to Web3Forms, which emails it to the key's address. The two
are independent: the form succeeds if either accepts it. Back everything up from
`/admin/settings` → Download backup (JSON).

Contact email throughout the site: **chaitanyakhurana10@gmail.com** (editable in `/admin/site`).

---

## 5. Environment variables

| Var | Where | Needed for |
|---|---|---|
| `ADMIN_PASSWORD` | Pages secret / `.dev.vars` | Admin login |
| `SESSION_SECRET` | Pages secret / `.dev.vars` | Signing the admin cookie (32+ chars; rotating it signs everyone out) |
| `VITE_WEB3FORMS_KEY` | Pages build env var (optional) | Email copy of each enquiry |
| `DB` | `wrangler.toml` D1 binding | All data |

---

## 6. Deployment — Cloudflare Pages + D1 (free tier)

**Live:** https://cubictech.pages.dev (project `cubictech`, D1 `cubictech`, region APAC).
Already done: database created and migrated, Pages project created, `SESSION_SECRET` set.

| Task | Command |
|---|---|
| Set or change the admin password (prompts, then redeploys) | `npm run admin:password` |
| Deploy the current code | `npm run deploy` |
| Apply new DB migrations | `npm run db:migrate:remote` |

`npm run build` prerenders every page in all five languages; set `VITE_SITE_URL` before building
once a custom domain is attached so canonical, hreflang, sitemap and OG URLs use it.
Optional build-time `VITE_WEB3FORMS_KEY` emails each enquiry; without it leads are still saved
in D1 and shown in `/admin`.

---

## 7. Known state / gotchas

- **Unpushed:** local `main` is 17 commits ahead of `origin/main`. Push before deploying.
- **`submissions.csv`** is dirty in git — contains test rows from API verification. Safe to
  clear/discard.
- **`premium` git remote** points at `D:\Ck\Programming\Cubic-Technologies-Showcase`, an older
  local copy that was merged in (shared base `97ca6dd`). That folder is now redundant; keep it
  as backup or delete. Do not develop in both.
- **`.claude/launch.json` in the old folder** was edited to `npm --prefix D:/Ck/Programming/github/Cubic run dev`
  because the preview tool resolved launch config from the original session directory and kept
  starting the wrong copy. If the preview ever serves stale code, check which folder the served
  module paths point to.
- **Vite transform cache** (`node_modules/.vite`) can serve stale modules after a git merge —
  delete it and restart if edits don't appear.
- Bundle is ~790 kB (217 kB gzip), single chunk. Code-splitting not done; acceptable but
  improvable.

---

## 8. Verified working (last check)

TypeScript clean · production build passes · all 16 routes return 200 ·
`POST /api/contact` → 201 · admin login → 200, wrong password → 401 ·
cookie consent banner shows and persists choice · WhatsApp floating CTA present ·
custom cursor (dot + ring + aura + particle trail) tracks the mouse ·
no console errors · no horizontal overflow at 375 px on any page.

---

## 9. Suggested next steps

1. Decide hosting (§6), then push `main` to origin.
2. Get a free Web3Forms key, set `VITE_WEB3FORMS_KEY`, submit a real test, confirm the email lands.
3. Replace the Open Graph image (currently an Unsplash photo) with a screenshot of the site so
   the LinkedIn preview card shows actual work.
4. Fill in real social URLs in `client/src/components/Footer.tsx` (LinkedIn / Instagram /
   Dribbble are `#` placeholders).
5. Update `cubictech.in` to the real domain in `client/index.html` (canonical, OG url, JSON-LD)
   and `client/public/sitemap.xml`.
6. Owner asked for an admin panel that edits socials/email/phone/address site-wide. **Not built**
   — those values are hardcoded across ~8 files. Requires persistent storage plus a settings
   API, so it depends on the §6 hosting decision.

---

## 10. Cubic OS — the firm's internal system (`/admin`)

Login at `/admin` (password = `ADMIN_PASSWORD`; disabled until it and `SESSION_SECRET` are set).
Sessions are HMAC-signed HttpOnly cookies, 12 h expiry, 5 failed logins per IP per 15 min → 429.

| Tab | Does |
|---|---|
| Dashboard | Pipeline value (raw + weighted), won this month, active projects vs capacity 2, receivable / overdue / collected, follow-ups due, upcoming milestones, setup warnings |
| Inbox | Website enquiries. Email / WhatsApp shortcuts, status, **Qualify → deal** |
| Pipeline | Kanban Lead → Qualified → Discovery → Proposal → Negotiation → Won/Lost. **Mark won** creates the client + project |
| Clients | Billed / paid per client, private **portal link** (copy, preview, reset) |
| Projects | Milestones (date, amount, status), progress updates (client-visible or internal), one-click milestone invoice |
| Invoices & quotes | Numbered `CT-YYYY-NNN` / `CT-Q-YYYY-NNN`, GST none / IGST / CGST+SGST, Draft → Sent → Paid, quote → invoice, print / save as PDF |
| Subscribers | Newsletter sign-ups, CSV export |
| Site | Public contact details, socials, accepting-projects flag, FX, rate card (INR/USD, EUR/AED preview), testimonials |
| Settings | Legal name, GSTIN, PAN, address, UPI + bank details, prefix, payment terms, JSON backup |

Client portal: `/portal/<token>` — milestones, client-visible updates, non-draft quotes and
invoices with payment details. No login; the 48-char token is the secret, reset it from Clients.

Code: `shared/os.ts` (types, zod, invoice maths), `server/os/` (routes, dashboard, numbering),
`server/routes/auth.ts`, `server/security/`, `client/src/pages/os/`, `client/src/pages/Portal.tsx`,
`client/src/components/InvoiceDocument.tsx`. Public `/pricing` mirrors
`firm/playbooks/pricing.md` Part 2 — change both together.

### 10.1 Workspace v2 — team, sales desk, calls, chatbot (migration `0002_workspace.sql`)

**Sign-in.** Owner: email blank (or the owner's email) + `ADMIN_PASSWORD`; the owner row is
created on first sign-in. Staff: their work email + their own password (PBKDF2, set by the owner
in Team). Sessions are `v2` signed cookies carrying user id + token version; deactivating someone,
changing their role or password signs them out everywhere. Old `v1` cookies are rejected.

| Role | Opens |
|---|---|
| Owner | Everything, including Team |
| Admin | Everything except Team |
| Sales | Dashboard, Tasks, Inbox, Pipeline, Calls, Chats, Clients — own records + unassigned |
| Delivery | Dashboard, Tasks, Clients, Projects, Calls |

Guards live in `server/app.ts` (`GUARDS`) and `shared/team.ts` (`can`); ownership checks in
`server/crm/access.ts`. The UI hides tabs but the server is the authority.

| Tab | Does |
|---|---|
| Tasks | Follow-ups with due date, priority, owner; overdue / today / upcoming |
| Inbox | Leads from the form, chatbot, call booking and manual entry; source, page, UTM, owner; detail with timeline (note / call / email / WhatsApp / meeting), follow-up task, qualify → deal |
| Pipeline | Owner per deal, owner filter, deal timeline |
| Calls | Calendar in IST, outcome notes (saved to the lead), move / reassign / .ics; availability and booking rules |
| Chats | Every chatbot conversation, review status, linked lead |
| Chatbot | Taught answers (knowledge base), on/off, daily caps, extra instructions, test box |
| Expenses | Spend by month and category, GST paid, CSV; dashboard shows cash profit |
| Team | Staff logins, roles, lead routing (least busy), who takes calls |
| My account | Name, email, password (staff), weekly hours |

**Lead routing.** New leads go to the active owner/admin/sales person with `takes_leads` and the
fewest open leads + open deals (`server/crm/assign.ts`). Toggle in Team.

**Call booking** (`/book`, 5 languages). Slots = each host's weekly IST hours, minus holidays,
notice period and other calls ± buffer (`server/booking/slots.ts`, unit-tested). A unique index
stops double booking. Visitors get a manage link `/book/manage/<token>` to add to calendar,
reschedule or cancel. Every booking creates or updates a lead.

**Chatbot.** Floating "Ask us anything" on every public page; the panel's code loads on click.
Answers come from Cloudflare Workers AI (`[ai]` binding, Llama 3.3 70B with an 8B fallback),
grounded only on the English site copy, live prices/contact from Site settings and the owner's
taught answers (`server/chat/`). Per-visitor and site-wide daily caps; over the cap or without
AI it answers from the best-matching FAQ / price list. Visitors can leave details; the lead gets
the transcript. Local `wrangler pages dev` cannot run the AI binding without a workers.dev
subdomain — comment out `[ai]` locally to test the fallback.

**Optional e-mail alerts.** Set Pages secrets `RESEND_API_KEY`, `MAIL_FROM` (a verified sender)
and `NOTIFY_EMAIL` to get new-lead / new-call mails and send booking confirmations. Without them
nothing is sent and everything else works.

Tests: `npm test` (vitest — slots, chatbot retrieval and fallback, passwords, sessions, roles).

### 10.2 Company — hiring, people, campaigns (migration `0003_company.sql`)

| Tab | Does |
|---|---|
| Hiring | Openings (team, type, mode, pay range, headcount, hiring manager) and a candidate board Applied → Screening → Interview → Assignment → Offer → Hired / Rejected, with rating, resume / LinkedIn links, next step and notes. **Hire → People** creates the person with the onboarding checklist. An opening with candidates cannot be deleted (close it instead). |
| People | Employees, interns, contractors: title, department, pay, manager, linked Cubic OS login, onboarding checklist. **Start exit** sets reason and last day, moves them to On notice / Exited, loads the offboarding checklist and (owner only) switches off their login and signs them out. Headcount and monthly payroll; CSV export. |
| Campaigns | Campaigns for CubicTech, the portfolio, both or offline: channel, dates, budget vs spent, reach, clicks, owner. A `utm_campaign` code gives copyable tracked links; leads whose `utm` contains `campaign=<code>` are counted, with won-deal revenue, cost per lead and ROI. |

Access: owner and admin see all three; sales sees Campaigns; delivery sees none (pay data stays with owner/admin).
Dashboard shows a Company row (headcount, payroll, hiring, live campaigns) to roles that can open those areas.
Code: `shared/company.ts` (+ `company.test.ts`), `server/company/`, `client/src/pages/os/{Hiring,People,Campaigns}.tsx`, `client/src/pages/os/company/`.
Portfolio enquiries (chaitanyakhurana.com/contact) post to `/api/contact` (CORS for that origin only) and arrive as source **Portfolio form**.
**Deploy needs** `npm run db:migrate:remote` before `npm run deploy`.

### 10.3 Extras and the Cubic Desk app (migration `0004_extras.sql`)

| Feature | Where |
|---|---|
| Ctrl+K search across leads, deals, clients, projects, invoices, people, tasks (role-scoped) | `GET /api/os/search`, `client/src/pages/os/CommandBar.tsx` |
| Notification bell (last 7 days: new leads, calls, chatbot leads, paid / overdue invoices, due tasks) | `GET /api/os/activity` |
| Client documents (links to contracts, SOWs, folders; http(s) only) | `/api/os/clients/:id/documents`, `ClientDocuments.tsx` |
| Recurring invoices (draft copy on the chosen day each month, issued on first dashboard load) | `PUT /api/os/invoices/:id/recurring`, `runRecurring` in `server/os/extras.ts` |
| Backup now also covers hiring, people, campaigns, client documents, recurring rules | `GET /api/os/export` |

**Cubic Desk** (`desktop/`, Electron) wraps Cubic OS with tray alerts, both websites' status and
deploy, portfolio content shortcuts, daily backups to `Documents\CubicTech\backups` and a
Ctrl+Shift+L quick add. Build the installer with `cd desktop && npm install && npm run dist`
(output `desktop/release/`, gitignored). User guide: [docs/CUBIC-DESK-GUIDE.md](docs/CUBIC-DESK-GUIDE.md).

### 10.4 Owner cockpit and CRM (migration `0005_owner.sql`)

One migration adds accounts and contacts, deal stage history, outreach templates and sequences,
payments, credit notes, export and GST fields, change requests, time log, care plans, tickets,
renewals, the compliance calendar, goals, weekly reviews and the audit log. The **Clients** tab is
now **Accounts** (route still `/admin/clients`): one row per company, with a `stage` of
Target / Prospect / Client / Partner / Churned. Every list record opens by URL:
`/admin/<tab>/<id>` (search, the bell and the Desk tray link straight to it).

| Tab (area) | Does | Main endpoints |
|---|---|---|
| Accounts (`clients`) | Stage chips, search, sort by health / last touch / open deals, dormant flag, CSV. Drawer: contacts, deals, projects, leads, money and care panels (role-gated), documents, portal actions, Send… and sequences, merged timeline | `GET /api/os/accounts[?stage=]`, `GET /api/os/accounts/:id[/timeline]`, `GET/POST /api/os/clients/:id/contacts`, `PATCH/DELETE /api/os/contacts/:id` |
| Outreach (`leads`) | Targets (accounts at stage Target) with weekly counters (25 researched, 8% reply goal), templates, sequences, CSV import (targets, leads, deals; dry run first) and export | `GET/POST /api/os/targets`, `PATCH /api/os/targets/:id`, `POST /api/os/targets/:id/promote`, `GET/POST /api/os/templates`, `PATCH/DELETE /api/os/templates/:id`, `GET /api/os/sequences[/runs]`, `POST /api/os/sequences/start`, `POST /api/os/sequences/runs/:id/stop`, `POST /api/os/import/:kind?dryRun=1` (settings area) |
| Care & support (`care`) | Tickets with SLA from the care plan, care plans (tier, monthly amount, response hours, included minutes, MRR), client assets (domains, hosting, SSL…), monthly care report | `/api/os/care-plans[/:id][/:id/report?month=]`, `/api/os/tickets[/:id][/:id/log]`, `/api/os/renewals[/:id][/:id/renewed]` |
| Renewals & compliance (`compliance`) | Statutory due list from the profile (GST items only once a GSTIN is set), mark filed with ARN, the firm's own subscriptions ("Log renewal" books the expense), filing history, profile and per-item schedule editor | `GET /api/os/compliance/calendar`, `GET/PUT /api/os/compliance/profile`, `GET /api/os/compliance/items`, `PATCH /api/os/compliance/items/:id`, `POST/DELETE /api/os/compliance/items/:id/filings[/:filingId]`, `GET /api/os/compliance/filings`, `/api/os/compliance/subscriptions[/:id][/:id/renewed]` |
| Reports (`reports`) | Scorecard and goals, sales (funnel, trailing-90 close rate, cycle time, loss reasons, referral share), FY P&L ex-GST, receivables ageing, 13-week cash forecast and runway, weekly review (snapshot frozen on save, notes, the one decision). CSV on every table; `?view=weekly` deep link | `GET /api/os/reports/{scorecard,sales,pnl,receivables,cashflow,weekly}`, `GET/PUT /api/os/reports/cash-balance`, `GET/PUT /api/os/goals`, `GET /api/os/reviews`, `GET/PUT /api/os/reviews/:week` (Monday, `YYYY-MM-DD`) |
| Audit log (`audit`, owner only) | Who did what, when: sign-ins, settings (account numbers masked), money, permission and delete actions, with before/after. Filters, CSV, 2-year retention (older rows are pruned on read) | `GET /api/os/audit`, `GET /api/os/audit/facets` |

Changes to existing tabs:
- **Dashboard**: won this month counts by `won_at`; win rate is trailing 90 days; collected comes
  from payments (with and without GST); profit is ex-GST after expenses **and payroll**;
  receivable is net of payments, TDS and credit notes. New tiles: done-not-billed milestones,
  quotes out, MRR, renewals in 30 days, compliance due. Scorecard row, health card, backup age.
  Delivery sees no deal or money fields; sales sees no money fields.
- **Pipeline**: Won only through **Mark won** (a capacity confirm when 2 projects are Active or in
  Review); Lost needs a reason code; days in stage (red after 14); deal currency INR/USD/GBP/EUR
  with an INR snapshot; account and contact pickers; quotes on the deal. `GET /api/os/deals/stats`.
- **Inbox**: repeat enquiries fold into the open lead (same email or last 10 phone digits);
  "Possible duplicate" badge and merge (`POST /api/os/leads/:id/merge`); decline and refer
  (`POST /api/os/leads/:id/refer`); closing needs a reason; Qualify finds or creates the account
  and contact.
- **Tasks**: repeat (weekly / monthly…), waiting-on-client flag, sequence badges, filters.
- **Projects**: tabs Overview / Milestones / Tasks / Changes / Checklists / Time / History / Money.
  Kickoff gate: Planning → Active needs "Signed SOW" and "Deposit" ticked, or any payment.
  Change requests (client approves in the portal, or you record an emailed approval) add a
  `cr-<id>` milestone and raise the budget. Time log and money strip (margin, effective rate).
  Silent-project, waiting and pause flags. Endpoints under `/api/os/projects/:id/{checklists,changes,approvals,tasks,time,money}`,
  `GET /api/os/projects/flags`, `GET/PUT /api/os/projects/settings`, `PATCH /api/os/change-requests/:id`, `DELETE /api/os/time/:id`.
- **Invoices & quotes**: a real state machine (an issued document never goes back to Draft;
  Cancel needs a reason and no payments). Numbers are now `{prefix}/26-27/001` per financial
  year: invoices `CT/…`, quotes `CT-Q/…`, credit notes `CT-CN/…`. Payments ledger with TDS,
  method, INR realised and FIRA; credit notes; milestone invoices with GST head and due date
  (one invoice per milestone, enforced by a unique index); quote Accepted / Declined / Expired;
  client statement; GST return pack (GSTR-1 sections + 3B summary CSV, only with a GSTIN).
  Endpoints: `/api/os/invoices/:id/{payments,credit-notes,decision}`, `POST /api/os/invoices/from-milestone`,
  `GET /api/os/payments`, `PATCH/DELETE /api/os/payments/:id`, `GET /api/os/credit-notes`,
  `GET /api/os/billing/statement/:clientId`, `GET /api/os/billing/gst-return?period=`,
  `GET/PUT /api/os/billing/settings`, `GET/PUT /api/os/fx`. Print: `/admin/print/:id?doc=cn|statement`.
- **Expenses**: vendor GSTIN, vendor invoice number, ITC eligible.
- **Settings → Billing & GST**: state code, default SAC, scheme, LUT ARN and FY, IEC, foreign
  receiving account, FX rates (warning after 30 days).
- **Calls**: link a call to an account and project; the outcome lands on that timeline.
- **Team / My account / Login**: owner and admin 2FA (TOTP), 10 single-use recovery codes, sign
  out other devices, sign-in history, lockout after 10 failures for 15 minutes (emails
  `NOTIFY_EMAIL`), new-device alert. Owner can unlock a user or reset their 2FA.
  `/api/admin/totp[/setup|/enable|/disable|/recovery-codes]`, `/api/admin/sessions/revoke-others`,
  `/api/admin/logins`, `/api/admin/login/totp`, `/api/os/team/security`, `/api/os/team/:id/{unlock,reset-2fa}`.
- **Health** (Dashboard card, settings area): mail, `NOTIFY_EMAIL`, AI binding, a host taking
  calls, backup age, 2FA, payment details. `GET /api/os/health`, `POST /api/os/health/mail-test`
  (team inbox only), `POST /api/os/health/backup` (called by Cubic Desk).

Role changes: Delivery also opens **Care & support**. Admin opens everything except Team and
Audit log. Sales does not open Reports. `server/security/guards.test.ts` fails if any `/api/os`
route has no guard.

**Money convention.** Every amount is stored in whole units of that record's own `currency`
(the old `*_inr` column and JSON names are kept). INR equivalents: `deals.value_inr` is a
snapshot at save, `invoices.fx_to_inr` a snapshot at issue; everything else uses the current
rate from the `fx` doc when a report runs. A non-INR record cannot be saved while its rate is 0,
and reports name any currency without a rate instead of guessing.

**GST features switch on only when Settings has a GSTIN**: LUT export invoices, the GST return
pack, GST items on the compliance calendar, ITC in profit. Foreign-currency invoicing works
without GST (`gstMode` none).

**Client portal** (`/portal/<token>`, Target and Partner accounts get 404). The client can accept
or decline a quote, approve or decline a change request, sign off a Done milestone, raise a
support request, see shared files, the statement of account and what they still owe you. Every
portal write is rate-limited per IP hash and audited as "Client portal: <name>".
`/api/portal/:token/{quotes/:id/decision,changes,changes/:id/decision,milestones/:projectId/:milestoneId/approve,documents,owed,statement,tickets}`.

**Lazy runners (Pages has no cron).** Recurring invoices run on dashboard load. Sequences
reconcile once a day (claim in `app_docs` key `sequences-run`, IST date) on the first Tasks or
alerts load: after-delivery runs for Delivered projects, 90-day reactivation, stops on reply,
close, win or loss. Alerts (quote expiring, change decided, silent project, SLA breach, renewal
and compliance due, lead waiting over 2 h, security) are computed on each bell load. Nothing is
emailed to a client; Send… opens your own mail or WhatsApp with the template filled in and logs
it on the timeline.

**2FA recovery.** Lost the authenticator? Sign in with a recovery code (each works once), then
in My account turn 2FA off (another recovery code confirms it) and enrol the new device, which
gives 10 new codes. A staff member's 2FA can be reset by the owner in Team. If the owner has lost
both the device and every code, changing `ADMIN_PASSWORD` does not bypass 2FA; clear it in D1 and
re-enrol:
`npx wrangler d1 execute cubictech --remote --command "UPDATE users SET totp_enabled = 0, totp_secret = '', recovery_codes = '[]' WHERE role = 'owner'"`.

**Restore runbook (D1 Time Travel).** The JSON backups are deliberately lossy (no password
hashes, portal or manage tokens, IP hashes), so there is no restore endpoint. For a real
disaster use Time Travel:
1. `npx wrangler d1 time-travel info cubictech` shows the current bookmark and the restore window.
2. `npx wrangler d1 time-travel restore cubictech --timestamp=<ISO time before the incident>`.
3. Retention depends on the Cloudflare plan (check the current limits before relying on it).
   Cubic Desk backups (optionally encrypted, `.json.enc`) remain the off-site record.

Code: `shared/{accounts,outreach,csv,billing,billing-gst,delivery,care,reports}.ts` (each with
tests), `server/{crm,outreach,billing,delivery,care,reports,security}/`, `client/src/pages/os/{accounts,outreach,billing,delivery,care,reports,audit,security}/`,
`client/src/pages/portal/`.

**Deploy order is unchanged:** `npm run db:migrate:remote`, then `npm run deploy`.
