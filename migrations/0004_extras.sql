-- Client documents (links to contracts, SOWs, assets) and monthly recurring invoices.

CREATE TABLE client_documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'Other',
  url TEXT NOT NULL,
  doc_date TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_client_documents_client ON client_documents(client_id);

-- An invoice marked as a template is copied as a Draft once per month (YYYY-MM in last_month).
CREATE TABLE recurring_invoices (
  invoice_id INTEGER PRIMARY KEY REFERENCES invoices(id) ON DELETE CASCADE,
  day_of_month INTEGER NOT NULL DEFAULT 1,
  last_month TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
