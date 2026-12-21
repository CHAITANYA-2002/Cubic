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

1. Run `desktop\release\Cubic Desk Setup 1.0.0.exe`.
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
| **Sites** | Both websites: live check of the key pages, HTTPS certificate days left, git branch, unpushed commits, unsaved files. Buttons: **Deploy**, **Pull**, **Push**, **VS Code**, **Folder**. The output streams into the Activity log. |
| **Content** | Where each kind of website content is edited (see §5). |
| **Backups** | **Back up now**, the list of backup files, and **What's inside** (record counts per section). |
| **Add** | Quick add a lead or a task. |
| **Help** | The daily routine and shortcuts. |
| **Settings** | Cubic OS address, alert interval, start with Windows, backup folder and count, repo folders. |

**Shortcuts**
- **Ctrl+Shift+L** anywhere in Windows: quick add a lead or task, even when Cubic Desk is hidden.
- **Ctrl+K** inside Cubic OS: search leads, deals, clients, projects, invoices, people and tasks.
- **Alt+←** and **Alt+→**: back and forward. **F5**: reload Cubic OS.
- Closing the window keeps Cubic Desk running in the tray (bottom-right, near the clock), so alerts keep coming. To really exit, right-click the tray icon → **Quit**.

**Alerts.** Every 60 seconds, while signed in, the app checks for:
- new leads, from the website form, the portfolio form, the chatbot or call booking;
- newly booked calls;
- chatbot visitors who left their details;
- paid invoices;
- overdue invoices;
- tasks that are due or overdue.

Each one pops a Windows notification. Click it to open that screen.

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
- **Check one**: Backups → **What's inside** shows the record counts.
- **Restore**: the JSON is the full record. If the database ever had to be rebuilt, these files are what gets re-imported. Keep the folder inside OneDrive or Google Drive for an off-laptop copy (change it in Settings).

---

## 7. Daily and weekly routine

**Every morning (10 min)**
1. Dashboard: read the warnings and the numbers.
2. Inbox: reply to every New lead.
3. Tasks: clear today's.
4. Sites: are both green?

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
  - `POST /api/os/leads`, `POST /api/os/tasks` (quick add).
  - Added in migration `0004_extras.sql` with search (`GET /api/os/search`), client documents (`/api/os/clients/:id/documents`) and recurring invoices (`/api/os/invoices/:id/recurring`).
