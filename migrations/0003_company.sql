-- Company: hiring (openings and candidates), people (employees, interns, contractors with
-- onboarding and offboarding checklists) and marketing campaigns.

CREATE TABLE openings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  team TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'Full-time',
  mode TEXT NOT NULL DEFAULT 'Remote',
  location TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Open',
  salary_min_inr INTEGER NOT NULL DEFAULT 0,
  salary_max_inr INTEGER NOT NULL DEFAULT 0,
  headcount INTEGER NOT NULL DEFAULT 1,
  description TEXT NOT NULL DEFAULT '',
  hiring_manager INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX openings_status ON openings(status);

CREATE TABLE candidates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  opening_id INTEGER REFERENCES openings(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'Other',
  stage TEXT NOT NULL DEFAULT 'Applied',
  rating INTEGER NOT NULL DEFAULT 0,
  resume_url TEXT NOT NULL DEFAULT '',
  linkedin_url TEXT NOT NULL DEFAULT '',
  expected_salary_inr INTEGER NOT NULL DEFAULT 0,
  notice_days INTEGER NOT NULL DEFAULT 0,
  next_step TEXT NOT NULL DEFAULT '',
  next_step_date TEXT NOT NULL DEFAULT '',
  reject_reason TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX candidates_opening ON candidates(opening_id);
CREATE INDEX candidates_stage ON candidates(stage);

CREATE TABLE people (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'Full-time',
  status TEXT NOT NULL DEFAULT 'Onboarding',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  start_date TEXT NOT NULL DEFAULT '',
  end_date TEXT NOT NULL DEFAULT '',
  monthly_pay_inr INTEGER NOT NULL DEFAULT 0,
  manager_id INTEGER,
  user_id INTEGER,
  candidate_id INTEGER,
  onboarding TEXT NOT NULL DEFAULT '[]',
  offboarding TEXT NOT NULL DEFAULT '[]',
  exit_type TEXT NOT NULL DEFAULT '',
  exit_reason TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX people_status ON people(status);

CREATE TABLE campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'LinkedIn',
  site TEXT NOT NULL DEFAULT 'CubicTech',
  status TEXT NOT NULL DEFAULT 'Planned',
  goal TEXT NOT NULL DEFAULT '',
  audience TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT '',
  start_date TEXT NOT NULL DEFAULT '',
  end_date TEXT NOT NULL DEFAULT '',
  budget_inr INTEGER NOT NULL DEFAULT 0,
  spent_inr INTEGER NOT NULL DEFAULT 0,
  reach INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  owner_id INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX campaigns_status ON campaigns(status);
CREATE UNIQUE INDEX campaigns_utm ON campaigns(utm_campaign) WHERE utm_campaign <> '';
