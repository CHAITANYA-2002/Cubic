-- 0005_owner: accounts & contacts, deal history, billing (payments, credit notes, export), delivery
-- (checklists, change requests, time), care (plans, tickets, renewals), compliance, goals, reviews, audit.
-- Additive only. The CHECK constraints on leads.status, invoices.kind and timeline.entity are untouched.

-- ===== A. Accounts (clients) and contacts =====
ALTER TABLE clients ADD COLUMN stage TEXT NOT NULL DEFAULT 'Client';      -- Target | Prospect | Client | Partner | Churned
ALTER TABLE clients ADD COLUMN website TEXT NOT NULL DEFAULT '';
ALTER TABLE clients ADD COLUMN domain TEXT NOT NULL DEFAULT '';
ALTER TABLE clients ADD COLUMN country TEXT NOT NULL DEFAULT 'IN';        -- ISO 3166-1 alpha-2
ALTER TABLE clients ADD COLUMN state_code TEXT NOT NULL DEFAULT '';       -- GST state code, e.g. '08'
ALTER TABLE clients ADD COLUMN industry TEXT NOT NULL DEFAULT '';
ALTER TABLE clients ADD COLUMN size TEXT NOT NULL DEFAULT '';
ALTER TABLE clients ADD COLUMN source TEXT NOT NULL DEFAULT '';
ALTER TABLE clients ADD COLUMN referred_by_client_id INTEGER;
ALTER TABLE clients ADD COLUMN currency TEXT NOT NULL DEFAULT 'INR';
ALTER TABLE clients ADD COLUMN assigned_to INTEGER;
ALTER TABLE clients ADD COLUMN outreach_status TEXT NOT NULL DEFAULT '';  -- '' | Researched | Contacted | Replied | Disqualified
ALTER TABLE clients ADD COLUMN observed_trigger TEXT NOT NULL DEFAULT '';
ALTER TABLE clients ADD COLUMN warmth INTEGER NOT NULL DEFAULT 0;         -- 0-10
ALTER TABLE clients ADD COLUMN wedge_service TEXT NOT NULL DEFAULT '';
ALTER TABLE clients ADD COLUMN researched_on TEXT NOT NULL DEFAULT '';
ALTER TABLE clients ADD COLUMN partner_terms TEXT NOT NULL DEFAULT '';
CREATE INDEX clients_stage ON clients(stage);
CREATE INDEX clients_domain ON clients(domain);
UPDATE clients SET state_code = substr(gstin, 1, 2) WHERE length(gstin) = 15;
UPDATE clients SET domain = lower(substr(email, instr(email, '@') + 1))
 WHERE instr(email, '@') > 0
   AND lower(substr(email, instr(email, '@') + 1)) NOT IN
       ('gmail.com','yahoo.com','yahoo.co.in','outlook.com','hotmail.com','live.com','icloud.com','proton.me','protonmail.com','rediffmail.com');

CREATE TABLE contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  linkedin TEXT NOT NULL DEFAULT '',
  is_primary INTEGER NOT NULL DEFAULT 0,
  is_billing INTEGER NOT NULL DEFAULT 0,
  is_decision_maker INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX contacts_client ON contacts(client_id);
CREATE INDEX contacts_email ON contacts(email);
INSERT INTO contacts (client_id, name, email, phone, is_primary, is_billing, created_at, updated_at)
SELECT id, name, email, phone, 1, 1, created_at, updated_at FROM clients;

-- ===== B. Leads =====
ALTER TABLE leads ADD COLUMN client_id INTEGER;
ALTER TABLE leads ADD COLUMN contact_id INTEGER;
ALTER TABLE leads ADD COLUMN duplicate_of INTEGER;
ALTER TABLE leads ADD COLUMN close_reason TEXT NOT NULL DEFAULT '';       -- Qualified | Disqualified | Duplicate | Referred out | No response | Spam
ALTER TABLE leads ADD COLUMN close_note TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN first_response_at TEXT NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN referred_by_client_id INTEGER;
ALTER TABLE leads ADD COLUMN phone_digits TEXT NOT NULL DEFAULT '';
CREATE INDEX leads_client ON leads(client_id);
CREATE INDEX leads_phone_digits ON leads(phone_digits);
UPDATE leads SET phone_digits = replace(replace(replace(replace(replace(replace(phone, ' ', ''), '-', ''), '+', ''), '(', ''), ')', ''), '.', '');
UPDATE leads SET first_response_at = COALESCE((SELECT MIN(t.at) FROM timeline t
  WHERE t.entity = 'lead' AND t.entity_id = leads.id AND t.kind IN ('call', 'email', 'whatsapp', 'meeting')), '');
UPDATE leads SET contact_id = (SELECT c.id FROM contacts c WHERE c.email <> '' AND lower(c.email) = lower(leads.email) ORDER BY c.id LIMIT 1)
 WHERE email <> '';
UPDATE leads SET client_id = (SELECT c.client_id FROM contacts c WHERE c.id = leads.contact_id) WHERE contact_id IS NOT NULL;

-- ===== C. Deals and stage history =====
ALTER TABLE deals ADD COLUMN contact_id INTEGER;
ALTER TABLE deals ADD COLUMN won_at TEXT NOT NULL DEFAULT '';
ALTER TABLE deals ADD COLUMN lost_at TEXT NOT NULL DEFAULT '';
ALTER TABLE deals ADD COLUMN stage_changed_at TEXT NOT NULL DEFAULT '';
ALTER TABLE deals ADD COLUMN lost_reason_code TEXT NOT NULL DEFAULT '';   -- Price | Timing | No budget | Went elsewhere | No decision | Bad fit | No reply
ALTER TABLE deals ADD COLUMN currency TEXT NOT NULL DEFAULT 'INR';
ALTER TABLE deals ADD COLUMN value_foreign INTEGER NOT NULL DEFAULT 0;    -- whole units of currency when currency <> 'INR'
ALTER TABLE deals ADD COLUMN fx_to_inr REAL NOT NULL DEFAULT 1;
ALTER TABLE deals ADD COLUMN referred_by_client_id INTEGER;
CREATE INDEX deals_won_at ON deals(won_at);
CREATE INDEX deals_lost_at ON deals(lost_at);
UPDATE deals SET won_at = COALESCE(
  (SELECT MAX(t.at) FROM timeline t WHERE t.entity = 'deal' AND t.entity_id = deals.id AND t.text LIKE 'Stage: % → Won'),
  (SELECT p.created_at FROM projects p WHERE p.deal_id = deals.id),
  updated_at) WHERE stage = 'Won';
UPDATE deals SET lost_at = COALESCE(
  (SELECT MAX(t.at) FROM timeline t WHERE t.entity = 'deal' AND t.entity_id = deals.id AND t.text LIKE 'Stage: % → Lost'),
  updated_at) WHERE stage = 'Lost';
UPDATE deals SET stage_changed_at = CASE
  WHEN stage = 'Won' THEN won_at
  WHEN stage = 'Lost' THEN lost_at
  ELSE COALESCE((SELECT MAX(t.at) FROM timeline t WHERE t.entity = 'deal' AND t.entity_id = deals.id AND t.text LIKE 'Stage: %'), created_at)
END;
UPDATE deals SET contact_id = (SELECT c.id FROM contacts c WHERE c.client_id = deals.client_id AND c.is_primary = 1 LIMIT 1)
 WHERE client_id IS NOT NULL;

CREATE TABLE deal_stage_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  from_stage TEXT NOT NULL DEFAULT '',
  to_stage TEXT NOT NULL,
  at TEXT NOT NULL,
  user_id INTEGER
);
CREATE INDEX deal_stage_history_deal ON deal_stage_history(deal_id, at);
CREATE INDEX deal_stage_history_to ON deal_stage_history(to_stage, at);
-- 'Stage: ' is 7 characters; the arrow separator ' → ' is 3.
INSERT INTO deal_stage_history (deal_id, from_stage, to_stage, at, user_id)
SELECT t.entity_id, substr(t.text, 8, instr(t.text, ' → ') - 8), substr(t.text, instr(t.text, ' → ') + 3), t.at, t.user_id
  FROM timeline t WHERE t.entity = 'deal' AND t.text LIKE 'Stage: % → %' AND t.entity_id IN (SELECT id FROM deals);
INSERT INTO deal_stage_history (deal_id, from_stage, to_stage, at, user_id)
SELECT d.id, '', COALESCE((SELECT h.from_stage FROM deal_stage_history h WHERE h.deal_id = d.id ORDER BY h.at, h.id LIMIT 1), d.stage), d.created_at, NULL
  FROM deals d;
INSERT INTO deal_stage_history (deal_id, from_stage, to_stage, at, user_id)
SELECT d.id, COALESCE((SELECT h.to_stage FROM deal_stage_history h WHERE h.deal_id = d.id ORDER BY h.at DESC, h.id DESC LIMIT 1), ''), 'Won', d.won_at, NULL
  FROM deals d WHERE d.stage = 'Won' AND NOT EXISTS (SELECT 1 FROM deal_stage_history h WHERE h.deal_id = d.id AND h.to_stage = 'Won');

-- ===== D. Outreach: templates and sequence runs =====
CREATE TABLE message_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'email',     -- email | whatsapp
  stage TEXT NOT NULL DEFAULT '',            -- inbound | cold | follow-up | post-call | delivery | collections | referral | decline
  subject TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE sequence_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sequence_key TEXT NOT NULL,
  entity TEXT NOT NULL,                      -- lead | deal | client | project
  entity_id INTEGER NOT NULL,
  anchor_date TEXT NOT NULL,
  started_at TEXT NOT NULL,
  stopped_at TEXT NOT NULL DEFAULT '',
  stop_reason TEXT NOT NULL DEFAULT '',
  started_by INTEGER
);
CREATE INDEX sequence_runs_entity ON sequence_runs(entity, entity_id);
CREATE UNIQUE INDEX sequence_runs_live ON sequence_runs(sequence_key, entity, entity_id) WHERE stopped_at = '';

-- ===== E. Tasks, bookings, client documents =====
ALTER TABLE tasks ADD COLUMN milestone_id TEXT NOT NULL DEFAULT '';
ALTER TABLE tasks ADD COLUMN waiting_on_client INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tasks ADD COLUMN repeat TEXT NOT NULL DEFAULT '';             -- '' | weekly | monthly | quarterly
ALTER TABLE tasks ADD COLUMN sequence_run_id INTEGER;
CREATE INDEX tasks_entity ON tasks(entity, entity_id);
CREATE INDEX tasks_sequence ON tasks(sequence_run_id);
ALTER TABLE bookings ADD COLUMN client_id INTEGER;
ALTER TABLE bookings ADD COLUMN project_id INTEGER;
ALTER TABLE client_documents ADD COLUMN visible_in_portal INTEGER NOT NULL DEFAULT 0;
ALTER TABLE client_documents ADD COLUMN project_id INTEGER;

-- ===== F. Billing: invoices, payments, credit notes =====
ALTER TABLE invoices ADD COLUMN deal_id INTEGER;
ALTER TABLE invoices ADD COLUMN milestone_id TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN currency TEXT NOT NULL DEFAULT 'INR';
ALTER TABLE invoices ADD COLUMN fx_to_inr REAL NOT NULL DEFAULT 1;
ALTER TABLE invoices ADD COLUMN place_of_supply TEXT NOT NULL DEFAULT '';  -- state code; '96' = other country
ALTER TABLE invoices ADD COLUMN lut_arn TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN decided_at TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN decided_by TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN cancel_reason TEXT NOT NULL DEFAULT '';
CREATE INDEX invoices_deal ON invoices(deal_id);
CREATE UNIQUE INDEX invoices_one_per_milestone ON invoices(project_id, milestone_id)
  WHERE kind = 'invoice' AND milestone_id <> '' AND status <> 'Cancelled';
UPDATE invoices SET place_of_supply = (SELECT c.state_code FROM clients c WHERE c.id = invoices.client_id)
 WHERE gst_mode IN ('igst', 'cgst_sgst');

CREATE TABLE payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  client_id INTEGER NOT NULL REFERENCES clients(id),
  date TEXT NOT NULL,
  amount REAL NOT NULL,                      -- received, invoice currency
  tds REAL NOT NULL DEFAULT 0,               -- withheld by the client, invoice currency
  method TEXT NOT NULL DEFAULT '',           -- UPI | NEFT/IMPS | RTGS | Cheque | Cash | Wire | Wise | Payoneer | PayPal | Stripe | Other
  reference TEXT NOT NULL DEFAULT '',
  inr_received REAL NOT NULL DEFAULT 0,      -- INR actually credited
  bank_charges_inr REAL NOT NULL DEFAULT 0,
  fira_ref TEXT NOT NULL DEFAULT '',
  tds_certificate INTEGER NOT NULL DEFAULT 0, -- Form 16A received
  notes TEXT NOT NULL DEFAULT '',
  created_by INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX payments_invoice ON payments(invoice_id);
CREATE INDEX payments_date ON payments(date);
-- Existing Paid invoices become one full payment each, so balances and cash reports agree from day one.
INSERT INTO payments (invoice_id, client_id, date, amount, tds, method, reference, inr_received, notes, created_at)
SELECT i.id, i.client_id,
       CASE WHEN i.paid_date <> '' THEN i.paid_date ELSE substr(i.updated_at, 1, 10) END,
       ROUND(s.sub + CASE WHEN i.gst_mode IN ('igst', 'cgst_sgst') THEN ROUND(s.sub * i.gst_rate / 100.0, 2) ELSE 0 END, 2),
       0, '', '',
       ROUND(s.sub + CASE WHEN i.gst_mode IN ('igst', 'cgst_sgst') THEN ROUND(s.sub * i.gst_rate / 100.0, 2) ELSE 0 END, 2),
       'Backfilled from Paid status (0005)', i.updated_at
  FROM invoices i
  JOIN (SELECT inv.id, ROUND(COALESCE((SELECT SUM(json_extract(li.value, '$.qty') * json_extract(li.value, '$.rateInr'))
                                        FROM json_each(inv.items) li), 0), 2) AS sub
          FROM invoices inv) s ON s.id = i.id
 WHERE i.kind = 'invoice' AND i.status = 'Paid';

CREATE TABLE credit_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT NOT NULL UNIQUE,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  client_id INTEGER NOT NULL REFERENCES clients(id),
  issue_date TEXT NOT NULL,
  reason TEXT NOT NULL,
  items TEXT NOT NULL DEFAULT '[]',
  gst_mode TEXT NOT NULL DEFAULT 'none',
  gst_rate REAL NOT NULL DEFAULT 18,
  currency TEXT NOT NULL DEFAULT 'INR',
  fx_to_inr REAL NOT NULL DEFAULT 1,
  place_of_supply TEXT NOT NULL DEFAULT '',
  created_by INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX credit_notes_invoice ON credit_notes(invoice_id);

-- ===== G. Expenses (input tax credit) =====
ALTER TABLE expenses ADD COLUMN vendor_gstin TEXT NOT NULL DEFAULT '';
ALTER TABLE expenses ADD COLUMN vendor_invoice_no TEXT NOT NULL DEFAULT '';
ALTER TABLE expenses ADD COLUMN itc_eligible INTEGER NOT NULL DEFAULT 0;

-- ===== H. Delivery =====
ALTER TABLE projects ADD COLUMN lead_user_id INTEGER;
ALTER TABLE projects ADD COLUMN currency TEXT NOT NULL DEFAULT 'INR';     -- budget_inr and milestone amountInr are in this currency
ALTER TABLE projects ADD COLUMN checklists TEXT NOT NULL DEFAULT '{}';
ALTER TABLE projects ADD COLUMN estimated_hours REAL NOT NULL DEFAULT 0;
ALTER TABLE projects ADD COLUMN delivered_at TEXT NOT NULL DEFAULT '';
UPDATE projects SET delivered_at = updated_at WHERE status = 'Delivered';

CREATE TABLE change_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  extra_days INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  amount INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Draft',      -- Draft | Sent | Approved | Rejected | Withdrawn
  sent_at TEXT NOT NULL DEFAULT '',
  decided_at TEXT NOT NULL DEFAULT '',
  decided_by_name TEXT NOT NULL DEFAULT '',
  decided_ip_hash TEXT NOT NULL DEFAULT '',
  decision_note TEXT NOT NULL DEFAULT '',
  milestone_id TEXT NOT NULL DEFAULT '',     -- the milestone created on approval
  created_by INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX change_requests_project ON change_requests(project_id);
CREATE TABLE milestone_approvals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL,
  approved_by_name TEXT NOT NULL,
  via TEXT NOT NULL DEFAULT 'portal',        -- portal | recorded
  ip_hash TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL
);
CREATE UNIQUE INDEX milestone_approvals_one ON milestone_approvals(project_id, milestone_id);
CREATE TABLE time_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  minutes INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  task_id INTEGER,
  change_request_id INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX time_entries_project ON time_entries(project_id, date);
CREATE INDEX time_entries_user ON time_entries(user_id, date);

-- ===== I. Care, renewals, compliance =====
CREATE TABLE care_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  project_id INTEGER,
  tier TEXT NOT NULL DEFAULT 'Care',
  currency TEXT NOT NULL DEFAULT 'INR',
  monthly_amount INTEGER NOT NULL DEFAULT 0,
  response_hours INTEGER NOT NULL DEFAULT 24,
  included_minutes INTEGER NOT NULL DEFAULT 0,
  start_date TEXT NOT NULL,
  renewal_date TEXT NOT NULL DEFAULT '',
  recurring_invoice_id INTEGER,
  status TEXT NOT NULL DEFAULT 'Active',     -- Active | Paused | Cancelled
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX care_plans_client ON care_plans(client_id);
CREATE TABLE tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id),
  project_id INTEGER,
  care_plan_id INTEGER,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  priority TEXT NOT NULL DEFAULT 'Normal',   -- Low | Normal | Urgent
  status TEXT NOT NULL DEFAULT 'Open',       -- Open | Waiting on client | Resolved
  source TEXT NOT NULL DEFAULT 'Manual',     -- Portal | Email | WhatsApp | Phone | Manual
  requester_name TEXT NOT NULL DEFAULT '',
  assigned_to INTEGER,
  log TEXT NOT NULL DEFAULT '[]',            -- [{at, by, text, visibleToClient}]
  opened_at TEXT NOT NULL,
  due_by TEXT NOT NULL DEFAULT '',
  first_response_at TEXT NOT NULL DEFAULT '',
  resolved_at TEXT NOT NULL DEFAULT '',
  minutes INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE INDEX tickets_client ON tickets(client_id, status);
CREATE INDEX tickets_status ON tickets(status, due_by);
CREATE TABLE renewals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER,                         -- NULL = CubicTech's own subscription
  project_id INTEGER,
  kind TEXT NOT NULL,                        -- Domain | Hosting | SSL | Email | SaaS | Analytics | Repo | Other
  name TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  account_owner TEXT NOT NULL DEFAULT 'CubicTech',  -- CubicTech | Client
  billed_to TEXT NOT NULL DEFAULT 'CubicTech',      -- CubicTech | Client | Rebilled
  currency TEXT NOT NULL DEFAULT 'INR',
  amount INTEGER NOT NULL DEFAULT 0,
  cycle TEXT NOT NULL DEFAULT 'annual',      -- monthly | quarterly | annual | one-off
  next_renewal TEXT NOT NULL DEFAULT '',
  auto_renew INTEGER NOT NULL DEFAULT 1,
  payment_label TEXT NOT NULL DEFAULT '',    -- a label like "Company card"; never card or account numbers
  vault_ref TEXT NOT NULL DEFAULT '',        -- password-manager entry name; never a secret
  cancel_url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active',     -- Active | Cancelled
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX renewals_due ON renewals(status, next_renewal);
CREATE INDEX renewals_client ON renewals(client_id);
CREATE TABLE compliance_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  schedule TEXT NOT NULL,                    -- JSON rule, see shared/care.ts
  applies_when TEXT NOT NULL DEFAULT 'always', -- always | gst | gst_monthly | gst_qrmp | gst_export | tds | advance_tax | company
  active INTEGER NOT NULL DEFAULT 1,
  lead_days INTEGER NOT NULL DEFAULT 7,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE compliance_filings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES compliance_items(id) ON DELETE CASCADE,
  period TEXT NOT NULL,                      -- 'YYYY-MM' | 'FY26-27-Q3' | due date 'YYYY-MM-DD' for fixed items
  due_date TEXT NOT NULL,
  filed_on TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',        -- ARN / challan number
  filed_by INTEGER,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX compliance_filings_one ON compliance_filings(item_id, period);
-- Defaults as generally applied in FY 2026-27. The CA confirms each one; all are editable in-app.
INSERT INTO compliance_items (key, name, schedule, applies_when, lead_days, notes, created_at, updated_at) VALUES
 ('gstr1_monthly',  'GSTR-1 (monthly filer)',                  '{"type":"monthly","day":11}',                              'gst_monthly', 7, '', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('gstr1_iff',      'GSTR-1 IFF (QRMP, months 1-2, optional)', '{"type":"monthly","day":13,"skipQuarterEnd":true}',        'gst_qrmp',    5, '', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('gstr1_quarterly','GSTR-1 (QRMP quarterly)',                 '{"type":"quarterly","day":13}',                            'gst_qrmp',    7, '', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('gstr3b_monthly', 'GSTR-3B (monthly filer)',                 '{"type":"monthly","day":20}',                              'gst_monthly', 7, '', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('gstr3b_qrmp',    'GSTR-3B (QRMP)',                          '{"type":"quarterly","day":24}',                            'gst_qrmp',    7, '24th for Rajasthan; 22nd for some states', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('pmt06',          'PMT-06 GST payment (QRMP, months 1-2)',   '{"type":"monthly","day":25,"skipQuarterEnd":true}',        'gst_qrmp',    5, '', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('gstr9',          'GSTR-9 annual return',                    '{"type":"fixed","dates":["12-31"]}',                       'gst',        21, 'Optional below the turnover threshold; confirm with CA', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('lut',            'LUT for export of services (next FY)',    '{"type":"fixed","dates":["03-31"]}',                       'gst_export', 21, '', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('tds_deposit',    'TDS deposit',                             '{"type":"monthly","day":7,"overrides":{"03":"04-30"}}',    'tds',         5, '', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('tds_26q',        'TDS return 26Q',                          '{"type":"fixed","dates":["07-31","10-31","01-31","05-31"]}','tds',        10, '', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('advance_tax',    'Advance tax instalment',                  '{"type":"fixed","dates":["06-15","09-15","12-15","03-15"]}','advance_tax',10, 'Presumptive profile: 15 Mar only', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('itr',            'Income-tax return',                       '{"type":"fixed","dates":["07-31"]}',                       'always',     21, 'Later date if audit applies', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('aoc4',           'AOC-4 financial statements',              '{"type":"fixed","dates":["10-30"]}',                       'company',    21, 'Depends on AGM date; confirm with CA', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('mgt7',           'MGT-7 / 7A annual return',                '{"type":"fixed","dates":["11-29"]}',                       'company',    21, 'Depends on AGM date; confirm with CA', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now')),
 ('dir3kyc',        'DIR-3 KYC (each director)',               '{"type":"fixed","dates":["09-30"]}',                       'company',    14, '', strftime('%Y-%m-%dT%H:%M:%SZ','now'), strftime('%Y-%m-%dT%H:%M:%SZ','now'));

-- ===== J. Goals, reviews, audit, sign-in hardening =====
CREATE TABLE goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period TEXT NOT NULL,                      -- 'YYYY-MM' | 'FY26-27-Q1' | 'FY26-27'
  metric TEXT NOT NULL,
  target REAL NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX goals_period_metric ON goals(period, metric);
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  week TEXT NOT NULL UNIQUE,                 -- Monday, YYYY-MM-DD
  notes TEXT NOT NULL DEFAULT '',
  decision TEXT NOT NULL DEFAULT '',
  snapshot TEXT NOT NULL DEFAULT '{}',
  created_by INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  user_id INTEGER,
  user_name TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  ua TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,                      -- settings.update | billing.update | invoice.status | payment.add | payment.delete | record.delete |
                                             -- team.update | export.download | auth.login | auth.login_failed | auth.totp | portal.rotate | portal.decision
  entity TEXT NOT NULL DEFAULT '',
  entity_id TEXT NOT NULL DEFAULT '',
  before_json TEXT NOT NULL DEFAULT '',
  after_json TEXT NOT NULL DEFAULT ''
);
CREATE INDEX audit_log_at ON audit_log(at);
CREATE INDEX audit_log_entity ON audit_log(entity, entity_id);
CREATE INDEX audit_log_user ON audit_log(user_id, at);
ALTER TABLE users ADD COLUMN totp_secret TEXT NOT NULL DEFAULT '';        -- AES-GCM ciphertext, key derived from SESSION_SECRET
ALTER TABLE users ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN recovery_codes TEXT NOT NULL DEFAULT '[]';   -- SHA-256 hashes, single use
ALTER TABLE users ADD COLUMN failed_logins INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN locked_until TEXT NOT NULL DEFAULT '';

-- ===== K. Shared view: last human touch per account =====
CREATE VIEW v_account_last_touch AS
SELECT c.id AS client_id, COALESCE(MAX(x.at), '') AS last_touch_at
  FROM clients c
  LEFT JOIN (
    SELECT t.entity_id AS client_id, t.at FROM timeline t WHERE t.entity = 'client' AND t.kind <> 'system'
    UNION ALL
    SELECT p.client_id, t.at FROM timeline t JOIN projects p ON p.id = t.entity_id WHERE t.entity = 'project' AND t.kind <> 'system'
    UNION ALL
    SELECT d.client_id, t.at FROM timeline t JOIN deals d ON d.id = t.entity_id WHERE t.entity = 'deal' AND t.kind <> 'system' AND d.client_id IS NOT NULL
    UNION ALL
    SELECT l.client_id, t.at FROM timeline t JOIN leads l ON l.id = t.entity_id WHERE t.entity = 'lead' AND t.kind <> 'system' AND l.client_id IS NOT NULL
  ) x ON x.client_id = c.id
 GROUP BY c.id;
