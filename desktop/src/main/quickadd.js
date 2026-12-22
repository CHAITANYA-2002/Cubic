"use strict";

/**
 * Quick add (Ctrl+Shift+L): turns the form fields into one Cubic OS API call.
 * Everything is trimmed and capped here, and the server validates again with its own schemas.
 * Returns `{ path, body }`; throws an Error with a message the form can show.
 */

const LEAD_SOURCES = ["WhatsApp", "Phone", "Email", "Referral", "Partner", "Warm network", "Outbound", "LinkedIn", "Event", "Other"];
const TASK_PRIORITIES = ["Low", "Normal", "High"];
const TICKET_PRIORITIES = ["Low", "Normal", "Urgent"];
// "Portal" is only for tickets the client raises in the portal.
const TICKET_SOURCES = ["Email", "WhatsApp", "Phone", "Manual"];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const str = (value, max) => String(value ?? "").trim().slice(0, max);
const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);
const date = (value) => (ISO_DATE.test(String(value ?? "")) ? String(value) : "");

function id(value, message) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new Error(message);
  return n;
}

function required(value, max, message) {
  const out = str(value, max);
  if (out.length < 2) throw new Error(message);
  return out;
}

/**
 * Minutes from what people type: "90", "90m", "1.5h", "1h 30m", "1:30". Null when unreadable.
 * Bare numbers are minutes.
 */
function parseMinutes(raw) {
  const text = String(raw ?? "").trim().toLowerCase();
  if (!text) return null;
  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(text);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const parts = /^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:ute)?s?)?)?$/.exec(text);
  if (parts && (parts[1] || parts[2])) return Math.round(Number(parts[1] || 0) * 60) + Number(parts[2] || 0);
  return /^\d+$/.test(text) ? Number(text) : null;
}

function lead(input) {
  return {
    path: "/api/os/leads",
    body: {
      name: required(input.name, 100, "Enter the lead's name."),
      email: str(input.email, 254),
      phone: str(input.phone, 30),
      company: str(input.company, 120),
      service: str(input.service, 100),
      message: str(input.message, 3000),
      source: pick(input.source, LEAD_SOURCES, "Other"),
    },
  };
}

function task(input) {
  return {
    path: "/api/os/tasks",
    body: {
      title: required(input.title, 240, "Describe the task."),
      dueDate: date(input.dueDate),
      priority: pick(input.priority, TASK_PRIORITIES, "Normal"),
      notes: str(input.notes, 2000),
    },
  };
}

function time(input, today) {
  const projectId = id(input.projectId, "Choose the project.");
  const minutes = parseMinutes(input.minutes);
  if (minutes === null || minutes < 1) throw new Error("Enter the time spent, like 45, 1h 30m or 1:30.");
  if (minutes > 1440) throw new Error("One entry covers one day at most.");
  return {
    path: `/api/os/projects/${projectId}/time`,
    body: { date: date(input.date) || today, minutes, note: str(input.note, 400) },
  };
}

function ticket(input) {
  return {
    path: "/api/os/tickets",
    body: {
      clientId: id(input.clientId, "Choose the account."),
      title: required(input.title, 160, "Give the ticket a title."),
      body: str(input.body, 4000),
      priority: pick(input.priority, TICKET_PRIORITIES, "Normal"),
      source: pick(input.source, TICKET_SOURCES, "Manual"),
      requesterName: str(input.requesterName, 100),
    },
  };
}

const BUILDERS = { lead, task, time, ticket };

/** `today` is the laptop's local date (YYYY-MM-DD), used when a time entry has no date. */
function buildQuickAdd(input, today) {
  const builder = input && Object.prototype.hasOwnProperty.call(BUILDERS, input.kind) ? BUILDERS[input.kind] : null;
  if (!builder) throw new Error("Choose lead, task, time or ticket.");
  return builder(input, today);
}

/** The laptop's local date as YYYY-MM-DD. */
function localDate(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const OPEN_FIRST = ["Active", "Review", "Planning", "On hold", "Delivered"];

/** The small lists the quick-add form needs, taken from GET /api/os/state. Never money fields. */
function quickOptions(state) {
  const projects = Array.isArray(state && state.projects) ? state.projects : [];
  const clients = Array.isArray(state && state.clients) ? state.clients : [];
  const rank = (status) => (OPEN_FIRST.includes(status) ? OPEN_FIRST.indexOf(status) : OPEN_FIRST.length);
  return {
    projects: projects
      .filter((p) => p && Number.isInteger(p.id))
      .map((p) => ({ id: p.id, name: str(p.name, 160), status: str(p.status, 40) }))
      .sort((a, b) => rank(a.status) - rank(b.status) || a.name.localeCompare(b.name)),
    clients: clients
      .filter((c) => c && Number.isInteger(c.id) && c.stage !== "Target")
      .map((c) => ({ id: c.id, name: str(c.name, 160) }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

module.exports = { buildQuickAdd, parseMinutes, localDate, quickOptions };
