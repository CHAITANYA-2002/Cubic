# Cubic Desk: the CubicTech company app

Cubic Desk is the Windows app for running CubicTech from your laptop. It brings these into one window:
- **Cubic OS**: leads, deals, clients, projects, invoices, calls, chatbot, hiring, people, campaigns, team and settings;
- **both websites**: cubictech.chaitanyakhurana.com and chaitanyakhurana.com;
- alerts for new leads, calls and payments;
- daily backups.

Your data lives in Cubic OS in the cloud (Cloudflare D1), not only on the laptop. So:
- Leads from both websites arrive live.
- You can also open the same system from a phone at `https://cubictech.chaitanyakhurana.com/admin`.
- If the laptop dies, nothing is lost.

---

## 1. Install

1. Run `desktop\release\Cubic Desk Setup 1.1.0.exe`.
   - Windows SmartScreen may say "unrecognised app" because the installer is not code-signed. Click **More info → Run anyway**.
2. Choose the folder and finish. You get a desktop shortcut and a Start-menu entry, **Cubic Desk**.
3. Open it. The **OS** tab shows the Cubic OS sign-in.
   - Owner: leave email blank and type your admin password.
   - Staff: their email and their own password.
   - You stay signed in for 12 hours. After that it asks again.

To rebuild the installer after changing the app:

```powershell
cd D:\Ck\Programming\github\Cubic\desktop; npm install; npm run dist
```

---

## 2. The left rail

| Button | What it does |
|---|---|
| **OS** | Cubic OS itself. The badge counts new alerts since you last looked. |
| **Sites** | Both websites: live check of the key pages, HTTPS certificate days left, git branch, unpushed commits, unsaved files. Buttons: **Deploy**, **Pull**, **Push**, **VS Code**, **Folder**. The output streams into the Activity log. Below them, the **Client sites** card checks your clients' domains and HTTPS certificates (read-only, see Alerts). |
| **Content** | Where each kind of website content is edited (see §5). |
| **Backups** | **Back up now**, the list of backup files (encrypted ones are labelled), and **What's inside** (record counts per section; opens encrypted files too). |
| **Add** | Quick add a lead, a task, a time entry on a project, or a support ticket. |
| **Help** | The daily routine and shortcuts. |
| **Settings** | Cubic OS address, alert interval, start with Windows, backup folder and count, **Encrypt backups**, the **Backup passphrase** card, the Monday weekly-review reminder, repo folders. |

**Shortcuts**
- **Ctrl+Shift+L** anywhere in Windows: quick add a lead, task, time entry or support ticket, even when Cubic Desk is hidden.
  - **Log time**: pick the project, type the time as `45`, `90m`, `1.5h`, `1h 30m` or `1:30` (one day at most); a blank date means today.
  - **Ticket**: pick the account, title, who asked, how it came in (phone, email, WhatsApp…), priority and details.
- Tray icon → **Due this week**: compliance dates, renewals and SLA breaches from the latest alerts, each opening its record.
- **Ctrl+K** inside Cubic OS: search leads, deals, clients, projects, invoices, people and tasks.
- **Alt+←** and **Alt+→**: back and forward. **F5**: reload Cubic OS.
- Closing the window keeps Cubic Desk running in the tray (bottom-right, near the clock), so alerts keep coming. To really exit, right-click the tray icon → **Quit**.

**Alerts.** Every 60 seconds, while signed in, the app checks for:
- new leads, from the website form, the portfolio form, the chatbot or call booking;
- newly booked calls;
- chatbot visitors who left their details;
- paid invoices;
- overdue invoices;
- tasks that are due or overdue;
- anything else the bell in Cubic OS shows: quotes expiring or decided, change requests and milestone sign-offs from the portal, silent projects, SLA breaches, renewals and compliance dates, leads waiting over 2 hours for a first reply, and security alerts (new device, lockout).

Each one pops a Windows notification. Click it to open that record.

**Client sites.** Every 6 hours (and when the laptop wakes), Cubic Desk checks each Domain and SSL item in Cubic OS → Care & support → Client assets. You get one alert when a client site is down or its certificate has 14 days or fewer left, and another only if it recovers and fails again. These sites never get deploy buttons.

**Monday nudge.** At 09:00 India time every Monday (or when the laptop next wakes), a notification opens Reports → Weekly review. Turn it off in Settings.

---

## 3. Cubic OS, screen by screen

**Today**
- **Dashboard**:
  - new leads, your tasks, today's calls, chats to review;
  - open pipeline (raw and weighted), won this month;
  - active projects against your capacity of 2;
  - receivable and overdue, collected this month, spent, cash profit;
  - the Company row: headcount, payroll, hiring, live campaigns;
  - setup warnings.
- **Tasks**: follow-ups with a due date, priority and owner, grouped as overdue, today and upcoming.

**Sales**
- **Inbox**: every enquiry.
  - Sources: website form, portfolio form, chatbot, call booking, manual.
  - Open one for the timeline: add notes, calls, emails, WhatsApp messages and meetings.
  - Set a follow-up task, use the WhatsApp or email buttons, and **Qualify → deal**.
- **Pipeline**: Lead → Qualified → Discovery → Proposal → Negotiation → Won / Lost. **Mark won** creates the client and the project in one step.
- **Calls**:
  - booked calls in IST, with outcome notes (saved to the lead), move, reassign and `.ics`;
  - availability and booking rules for the public `/book` page.
- **Chats**: every chatbot conversation, and which ones left details.
- **Campaigns**:
  - budget, spend, reach and clicks;
  - a `utm_campaign` code that gives you tracked links;
  - leads, won revenue, cost per lead and ROI per campaign.

**Delivery**
- **Clients**:
  - billed and paid per client;
  - **Documents**: links to contracts, SOWs, NDAs and shared folders. Paste the Drive or OneDrive link; never paste passwords;
  - the private **portal link**: copy, preview, reset.
- **Projects**:
  - milestones with a date, amount and status;
  - progress updates, either client-visible or internal;
  - a one-click milestone invoice.

**Money**
- **Invoices & quotes**:
  - numbered invoices with GST: none, IGST, or CGST+SGST;
  - Draft → **Mark sent** → **Mark paid**;
  - Quote → invoice, and PDF;
  - **Repeat monthly**, for care plans and retainers: a draft copy is created on the 1st of each month (when you open the Dashboard). You check it and press Mark sent. Issued invoices cannot be deleted (GST records); mark them Cancelled instead.
- **Expenses**: spend by month and category, GST paid, CSV export.

**Company**
- **Hiring**: openings and a candidate board, Applied → … → Hired. **Hire** moves the person to People.
- **People**:
  - employees, interns and contractors, with pay, manager and their Cubic OS login;
  - the onboarding checklist;
  - **Start exit** with an offboarding checklist, which also switches off their login.

**Website**
- **Chatbot**: answers you teach it, on/off, daily caps, a test box.
- **Site**: public email, phone, address and socials; the accepting-projects switch; the rate card and FX; testimonials. These go live within a minute without a deploy.
- **Subscribers**: newsletter list, CSV export.

**Admin**
- **Team**: staff logins and roles.
  - Admin: everything except Team.
  - Sales: sales screens, and only their own leads.
  - Delivery: clients, projects and calls.
  - Also: who takes leads and calls.
- **Settings**: legal name, GSTIN, PAN, address, UPI and bank details for invoices, invoice prefix, payment terms, backup download.
- **My account**: name, email, password, weekly hours.

The client portal at `/portal/<token>` shows a client their milestones, updates, and the quotes and invoices you have issued. There is no login; the long link is the secret.

**New with the owner cockpit (migration 0005)**

Every record now has its own link, `/admin/<tab>/<id>`, so a search result, a bell alert or a tray alert opens the record itself.

*Today*
- **Dashboard**, now honest about money:
  - profit is without GST and after expenses **and payroll**;
  - collected comes from recorded payments; receivable is net of payments, TDS and credit notes;
  - won this month counts the day a deal was won; the win rate covers the last 90 days;
  - new tiles: milestones done but not billed, quotes out, care-plan MRR, renewals in 30 days, compliance due;
  - the scorecard row (your five Monday numbers against goals) and the **Setup and health** card (email, alerts inbox, chatbot AI, call host, last backup, 2FA, payment details).
- **Reports** (new):
  - **Scorecard & goals**: set monthly, quarterly or FY goals;
  - **Sales**: funnel by source, close rate, average deal, days in stage, why deals were lost, referral share;
  - **P&L** by FY month, **Receivables** ageing, **Cash forecast** (13 weeks, lowest week, runway);
  - **Weekly review**: the week's numbers are frozen when you save; write notes and the one decision;
  - every table has a CSV button.
- **Tasks**: repeating tasks (the next one is booked when you tick it done), a waiting-on-client flag, and badges for tasks that belong to a sequence.

*Sales*
- **Inbox**: a second message from the same person (same email, or the same last 10 phone digits) is added to their open lead instead of creating a new one, and it shows in the bell as "Wrote again". **Possible duplicate** badge and **Merge**. Closing a lead asks why. **Refer to partner** closes it as referred out.
- **Pipeline**:
  - **Won** only through **Mark won**, which creates the project; it asks first if 2 projects are already active;
  - **Lost** asks for the reason;
  - deals show days in stage (red after 14), can be priced in USD, GBP or EUR (set the rate in Settings first), and carry their quotes;
  - **Send…** opens a filled-in email or WhatsApp in your own app and logs it; **Start sequence** books the follow-up tasks.
- **Outreach** (new):
  - **Targets**: companies you have researched, with this week's count against 25, contacts made, and your reply rate against 8%. **Promote** turns a target into a prospect with a deal;
  - **Templates**: your message skeletons; fill in the [brackets] before sending;
  - **Sequences**: cold 3-touch, after delivery, 90-day reactivation. They stop on their own when someone replies, closes or is won;
  - **Import**: CSV of targets, leads or deals, with a dry run first. Duplicates are skipped.

*Delivery*
- **Accounts** (was Clients): every company, from Target to Prospect, Client, Partner or Churned. Sort by health or last touch; quiet accounts are flagged dormant. Open one for contacts, deals, projects, leads, money, care, documents, the portal link and one combined timeline.
- **Projects**:
  - tabs: Overview, Milestones, Tasks, Changes, Checklists, Time, History, Money;
  - a project cannot go Active until **Signed SOW** and **Deposit** are ticked on the Kickoff checklist (or a payment is recorded);
  - **Changes**: write the change request, send it, and the client approves it in the portal (or you record their emailed approval). Approval adds a milestone and raises the budget;
  - **Invoice** on a milestone now applies GST and your payment terms, and the same milestone cannot be billed twice;
  - **Time** and **Money**: hours against the estimate, margin and effective rate;
  - list badges for silent projects (no client update in 7 days), waiting on client, and clients 15+ days overdue.
- **Care & support** (new):
  - **Tickets** with an SLA from the client's care plan; clients can raise them from the portal;
  - **Care plans**: tier, monthly amount, response time, included minutes; MRR at today's rates;
  - **Client assets**: domains, hosting, SSL and other renewals per client (Cubic Desk checks the domains and certificates);
  - **Monthly report** per plan: tickets, resolved, first response, breaches, minutes used.

*Money*
- **Invoices & quotes**:
  - once issued, an invoice is locked: it can never go back to Draft. Correct it with a **credit note**, or **Cancel** it with a reason before any payment;
  - **Record payment**: part payments, TDS withheld, method, INR received, FIRA; the TDS register per quarter is under **Payments & TDS**;
  - invoices in USD, GBP or EUR, export under LUT (needs a GSTIN and LUT ARN), SAC per line, place of supply; IGST or CGST+SGST is worked out for you;
  - quotes can be accepted or declined in the portal, and expire on their valid-until date;
  - client statement (also in the portal); **GST return** tab (GSTR-1 sections and a 3B summary as CSV) appears once a GSTIN is set.
- **Expenses**: vendor GSTIN, vendor invoice number and ITC eligible.
- **Renewals & compliance** (new):
  - **Due list**: statutory dates worked out from your profile (GST items only once you are registered), plus subscriptions renewing in 30 days. **Mark filed** stores the ARN;
  - **Subscriptions**: your own tools and hosting; **Log renewal** books the expense and moves the date;
  - **Filing history** with CSV, and **Profile** (entity type, GST scheme, TDS, advance tax) with an editor for each item.

*Admin*
- **Audit log** (new, owner only): who did what and when, including sign-ins, settings, money, permission and delete actions, with before and after. Kept for 2 years.
- **Team**: 2FA status, unlock a locked account, reset someone's 2FA, sign-in history.
- **Settings → Billing & GST**: state code, default SAC, LUT ARN, IEC, foreign receiving account, and exchange rates (warned after 30 days).
- **My account**: turn on two-step sign-in (an authenticator app) and save the 10 recovery codes; **Sign out other devices**.
- **Sign-in**: with 2FA on, the password step is followed by the 6-digit code (or a recovery code). 10 wrong passwords in a row lock the account for 15 minutes.

*Client portal* now also lets the client accept or decline quotes, approve change requests, sign off finished milestones, raise support requests, open shared files, and see their statement and what they still owe you.

---

## 4. A lead, from first message to paid

1. A lead fills a form, books a call or chats. You get a Windows alert, and it appears in **Inbox**, auto-assigned.
2. Reply the same day (WhatsApp or email button), and log it on the timeline.
3. **Qualify → deal**. Move it across **Pipeline**, and set a next action and date every time.
4. **Mark won**. The client and the project are created.
5. **Projects**: add the milestones (40/30/30) and use **Invoice** on each milestone.
6. **Invoices**: **Mark sent**, share the PDF or portal link, then **Mark paid** when the money lands. Cubic Desk alerts you when an invoice goes overdue.
7. Care plan? Open the invoice row and press **Repeat monthly**.

---

## 5. Editing the websites

**CubicTech studio site**
- **No deploy needed**, done in Cubic OS → **Site** / **Chatbot** / **Settings**:
  - contact details, socials, prices, testimonials, chatbot answers, accepting-projects.
- **Deploy needed**, because these live in the code:
  1. Edit in VS Code (**Sites → VS Code**): page text, projects (`client/src/data/work.ts` + `client/src/i18n/*/pages.ts`), articles (`client/src/data/insights/`).
  2. Commit.
  3. **Sites → Deploy**. It runs `npm run db:migrate:remote` then `npm run deploy`.
  4. **Push**.

**Portfolio (chaitanyakhurana.com)**
1. **Content** → open one of the data files:
   - `portfolio.js`: name, contact, experience, skills, metrics;
   - `showcase.js`: projects;
   - `caseStudies.js`;
   - `labNotes.js`.
2. Edit and save.
3. **Build & deploy portfolio**. It runs `npm run build` then `npx wrangler deploy`.
4. Commit and **Push** from VS Code or Git.

Deploy needs Wrangler signed in once on the laptop (`npx wrangler login`). Every deploy asks for confirmation first, and the full log is kept in the Activity log until you clear it.

---

## 6. Backups and restore

- **Automatic**:
  - once a day, while Cubic Desk is open and signed in, the full export is saved to `Documents\CubicTech\backups\cubic-os-backup-YYYY-MM-DD-HH-MM-SS.json`;
  - the newest 30 are kept.
- **What's included**:
  - leads, deals, clients, projects, invoices, client documents, recurring rules;
  - tasks, calls, chats, chatbot answers, expenses;
  - hiring, people, campaigns, team (without passwords), site and company settings, activity, invoice counters.
  - since migration 0005 also accounts' contacts, deal history, templates and sequences, payments, credit notes, change requests, time, care plans, tickets, renewals, compliance, goals, reviews and the audit log. Portal tokens and TOTP secrets are never included.
- **Encrypted backups** (optional):
  1. Settings → **Backup passphrase**: 12 characters or more. Windows keeps it for your account; write it down somewhere safe, because without it an encrypted backup cannot be opened.
  2. Tick **Encrypt backups** and save. New files end in `.json.enc`. If the passphrase cannot be read, the backup fails with an error ("set it again in Settings") rather than saving plain JSON.
  3. To open one without the app: `$env:DESK_BACKUP_PASSPHRASE='…'; node desktop\src\main\vault.js file.json.enc > backup.json`.
- After each backup, Cubic Desk tells Cubic OS, so the Dashboard shows the backup's age.
- **Check one**: Backups → **What's inside** shows the record counts.
- **Restore**: the JSON is the full business record (it deliberately leaves out passwords and portal links). For a real database disaster, use Cloudflare D1 Time Travel (HANDOFF.md §10.4). If the database ever had to be rebuilt, these files are what gets re-imported. Keep the folder inside OneDrive or Google Drive for an off-laptop copy (change it in Settings).

---

## 7. Daily and weekly routine

**Every morning (10 min)**
1. Dashboard: read the warnings and the numbers.
2. Inbox: reply to every New lead.
3. Tasks: clear today's.
4. Sites: are both green?

**Every Monday (20 min)**
1. The 09:00 reminder opens **Reports → Weekly review**: read the numbers, write the one decision, save (that freezes the week).
2. Tray → **Due this week**: compliance dates and renewals.
3. **Outreach**: research this week's targets (up to 25).

**Every Friday (30 min)**
1. Pipeline: does every deal have a next action and date?
2. Invoices: chase anything overdue.
3. Expenses: add the week's spend.
4. Campaigns: update spend and clicks.
5. Backups: check the last one is from this week.

---

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| "Not signed in to Cubic OS" in Backups or Quick add | Open the OS tab and sign in (sessions last 12 hours). |
| No alerts | Is Windows Focus or Do Not Disturb on? Is Cubic Desk in the tray? Settings → check the interval. |
| Sites shows "Repo folder not found" | Settings → set the CubicTech and Portfolio repo folders. |
| Deploy fails at `wrangler` | Run `npx wrangler login` once in a terminal, then retry. |
| Deploy fails at a migration | Read the log. Nothing went live, because migrations run before the deploy. |
| Cubic OS page is blank | Press F5. If you are offline, the OS tab says so; use Retry. |
| Want to start fresh | Quit from the tray, delete `%APPDATA%\Cubic Desk`, open again. |

---

## 9. For developers

- **App**: `desktop/`, Electron, plain JS.
  - `src/main/index.js`: windows, tray, alerts, IPC.
  - `src/main/sites.js`: status, git, deploy.
  - `src/main/backup.js`, `src/main/settings.js`, `src/main/poller.js`.
  - `src/renderer/`: the rail and panels.
  - Tests: `npm test` (node:test).
- **Security**:
  - The Cubic OS view runs sandboxed with no preload.
  - The app's own pages use a small IPC allowlist.
  - Deploy commands are fixed in code; only the repo folders are configurable.
  - External links open in your normal browser.
- **APIs it uses**:
  - `GET /api/os/activity` (alerts);
  - `GET /api/os/export` (backups);
  - `POST /api/os/leads`, `POST /api/os/tasks`, `POST /api/os/projects/:id/time`, `POST /api/os/tickets` (quick add; project and account lists from `GET /api/os/state`, ids and names only);
  - `GET /api/os/renewals?kind=Domain|SSL` (client site checks), `POST /api/os/health/backup` (backup age).
  - New main-process modules: `vault.js` (encryption and recovery command), `keystore.js` (safeStorage passphrase), `quickadd.js`, `schedule.js` (Monday 09:00 IST), `clientsites.js`, `features.js` (timers).
  - Added in migration `0004_extras.sql` with search (`GET /api/os/search`), client documents (`/api/os/clients/:id/documents`) and recurring invoices (`/api/os/invoices/:id/recurring`).
