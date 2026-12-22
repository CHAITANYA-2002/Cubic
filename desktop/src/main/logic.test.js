"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { freshItems, unreadCount, dueItems } = require("./poller");
const { writeBackup, listBackups, summarize, summarizeBackup, openBackup, backupDue } = require("./backup");
const { sanitize, defaults } = require("./settings");
const { runSteps } = require("./sites");
const { encryptText, decryptText, isEncrypted, passphraseProblem } = require("./vault");
const { PassphraseStore } = require("./keystore");
const { buildQuickAdd, parseMinutes, quickOptions } = require("./quickadd");
const { lastNudgeSlot, nextNudgeSlot, nudgeDue } = require("./schedule");
const { siteTargets, problemsToAnnounce, checkDue, checkTargets, publicHost } = require("./clientsites");

test("first poll only primes, later polls announce new keys once", () => {
  const seen = new Set();
  assert.deepEqual(freshItems([{ key: "a", at: "1" }], seen, false), []);
  assert.deepEqual(freshItems([{ key: "a", at: "1" }, { key: "b", at: "2" }], seen, true).map((i) => i.key), ["b"]);
  assert.deepEqual(freshItems([{ key: "b", at: "2" }], seen, true), []);
});

test("unread counts items after the last seen time", () => {
  assert.equal(unreadCount([{ at: "2026-12-22T10:00:00Z" }, { at: "2026-12-20T10:00:00Z" }], "2026-12-21T00:00:00Z"), 1);
  assert.equal(unreadCount([{ at: "x" }], ""), 1);
});

test("backups rotate, keep newest and summarize counts", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "desk-"));
  for (let i = 0; i < 5; i++) {
    fs.writeFileSync(path.join(dir, `cubic-os-backup-2026-12-0${i + 1}-00-00-00.json`), "{}");
  }
  writeBackup(dir, JSON.stringify({ leads: [1, 2], hiring: { openings: [1], candidates: [] }, settings: {} }), 3);
  const list = listBackups(dir);
  assert.equal(list.length, 3);
  assert.ok(list[0].name > list[1].name);
  assert.deepEqual(summarize(fs.readFileSync(path.join(dir, list[0].name), "utf8")), { leads: 2, openings: 1, candidates: 0 });
  fs.rmSync(dir, { recursive: true, force: true });
});

test("backup is due once per day", () => {
  const now = new Date("2026-12-22T09:00:00Z");
  assert.equal(backupDue("", now), true);
  assert.equal(backupDue("2026-12-22T01:00:00Z", now), false);
  assert.equal(backupDue("2026-12-21T23:00:00Z", now), true);
});

test("settings ignore unknown keys, bad urls and injected deploy commands", () => {
  const base = defaults("C:\\Users\\me");
  const next = sanitize(
    {
      osUrl: "javascript:alert(1)",
      pollSeconds: 5,
      evil: true,
      sites: [{ id: "cubic", repo: "D:\\Other\\Cubic", deploy: ["rm -rf /"] }],
    },
    base,
  );
  assert.equal(next.osUrl, base.osUrl);
  assert.equal(next.pollSeconds, base.pollSeconds);
  assert.equal(next.evil, undefined);
  assert.equal(next.sites[0].repo, "D:\\Other\\Cubic");
  assert.deepEqual(next.sites[0].deploy, base.sites[0].deploy);
  assert.equal(sanitize({ osUrl: "http://localhost:5000" }, base).osUrl, "http://localhost:5000");
});

test("steps refuse a folder that is not a git repo", async () => {
  const lines = [];
  const code = await runSteps(os.tmpdir(), ["echo hi"], (l) => lines.push(l));
  assert.equal(code, 1);
  assert.match(lines.join(""), /Repo folder not found/);
});

test("steps run in order and stop on failure", async () => {
  const repo = path.resolve(__dirname, "..", "..", "..");
  const lines = [];
  const code = await runSteps(repo, ["node -e \"console.log('one')\"", "node -e \"process.exit(3)\"", "node -e \"console.log('never')\""], (l) => lines.push(l));
  assert.equal(code, 3);
  const out = lines.join("");
  assert.match(out, /one/);
  assert.doesNotMatch(out, /never/);
});

// ---------------------------------------------------------------- encrypted backups

const PASS = "correct horse battery staple";

test("encryption round-trips and every file gets a fresh salt and IV", async () => {
  const plain = JSON.stringify({ leads: [{ id: 1, name: "Asha" }], hiring: { openings: [], candidates: [1] } });
  const a = await encryptText(plain, PASS);
  const b = await encryptText(plain, PASS);
  assert.ok(isEncrypted(a));
  assert.equal(isEncrypted(plain), false);
  assert.doesNotMatch(a, /Asha/);
  assert.notEqual(JSON.parse(a).iv, JSON.parse(b).iv);
  assert.notEqual(JSON.parse(a).kdf.salt, JSON.parse(b).kdf.salt);
  assert.equal(await decryptText(a, PASS), plain);
});

test("a wrong passphrase, no passphrase or a tampered file is refused", async () => {
  const sealed = await encryptText("{\"leads\":[]}", PASS);
  await assert.rejects(decryptText(sealed, "not the right passphrase"), /Wrong passphrase/);
  await assert.rejects(decryptText(sealed, ""), /encrypted/);
  const env = JSON.parse(sealed);
  const flipped = Buffer.from(env.data, "base64");
  flipped[0] ^= 1;
  await assert.rejects(decryptText(JSON.stringify({ ...env, data: flipped.toString("base64") }), PASS), /Wrong passphrase|damaged/);
  await assert.rejects(decryptText(JSON.stringify({ ...env, kdf: { ...env.kdf, N: 1 << 24 } }), PASS), /does not know/);
  await assert.rejects(decryptText("null", PASS), /not a Cubic Desk backup/);
});

test("passphrases need 12 to 256 characters", async () => {
  assert.match(passphraseProblem("short"), /12/);
  assert.equal(passphraseProblem(PASS), null);
  assert.match(passphraseProblem("x".repeat(257)), /256/);
  await assert.rejects(encryptText("{}", "short"), /12/);
});

test("encrypted backups rotate with plain ones and summarize after decrypting", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "desk-enc-"));
  fs.writeFileSync(path.join(dir, "cubic-os-backup-2026-12-01-00-00-00.json"), "{\"leads\":[1]}");
  const sealed = await encryptText(JSON.stringify({ leads: [1, 2, 3], invoices: [] }), PASS);
  writeBackup(dir, sealed, 5, true);
  const list = listBackups(dir);
  assert.equal(list.length, 2);
  assert.equal(list[0].encrypted, true);
  assert.match(list[0].name, /\.json\.enc$/);
  assert.equal(list[1].encrypted, false);
  const text = fs.readFileSync(path.join(dir, list[0].name), "utf8");
  assert.deepEqual(await summarizeBackup(text, PASS), { leads: 3, invoices: 0 });
  assert.deepEqual(await summarizeBackup("{\"leads\":[1]}", ""), { leads: 1 });
  await assert.rejects(openBackup(text, "wrong passphrase here"), /Wrong passphrase/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("the passphrase store seals with safeStorage and never writes the passphrase in clear", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "desk-key-"));
  const fake = {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from(s, "utf8").reverse(),
    decryptString: (b) => Buffer.from(b).reverse().toString("utf8"),
  };
  const store = new PassphraseStore(dir, fake);
  assert.equal(store.get(), "");
  assert.throws(() => store.set("short"), /12/);
  store.set(PASS);
  assert.equal(store.has(), true);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, "backup-key.bin"), "utf8"), /horse/);
  assert.equal(store.get(), PASS);
  store.clear();
  assert.equal(store.has(), false);
  assert.throws(() => new PassphraseStore(dir, { isEncryptionAvailable: () => false }).set(PASS), /not available/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("settings keep the new flags typed and never hold a passphrase", () => {
  const base = defaults("C:\\Users\\me");
  assert.equal(base.backupEncrypt, false);
  assert.equal(base.weeklyNudge, true);
  const next = sanitize({ backupEncrypt: "yes", weeklyNudge: false, lastNudgeAt: "2026-12-21T03:30:00.000Z", passphrase: PASS }, base);
  assert.equal(next.backupEncrypt, false);
  assert.equal(next.weeklyNudge, false);
  assert.equal(next.lastNudgeAt, "2026-12-21T03:30:00.000Z");
  assert.equal(next.passphrase, undefined);
});

// ---------------------------------------------------------------- quick add

test("quick add builds lead and task calls with trimmed, capped fields", () => {
  const lead = buildQuickAdd({ kind: "lead", name: "  Asha  ", source: "Website form", message: "x".repeat(4000) }, "2026-12-22");
  assert.equal(lead.path, "/api/os/leads");
  assert.equal(lead.body.name, "Asha");
  assert.equal(lead.body.source, "Other");
  assert.equal(lead.body.message.length, 3000);
  assert.throws(() => buildQuickAdd({ kind: "lead", name: " A " }, "2026-12-22"), /name/);
  const task = buildQuickAdd({ kind: "task", title: "Call back", dueDate: "22/12/2026", priority: "Urgent" }, "2026-12-22");
  assert.deepEqual(task, { path: "/api/os/tasks", body: { title: "Call back", dueDate: "", priority: "Normal", notes: "" } });
});

test("quick add time needs a project and a readable duration of at most a day", () => {
  const time = buildQuickAdd({ kind: "time", projectId: "7", minutes: "1h 30m", note: " Kickoff " }, "2026-12-22");
  assert.deepEqual(time, { path: "/api/os/projects/7/time", body: { date: "2026-12-22", minutes: 90, note: "Kickoff" } });
  assert.equal(buildQuickAdd({ kind: "time", projectId: 7, minutes: "45", date: "2026-12-20" }, "2026-12-22").body.date, "2026-12-20");
  assert.throws(() => buildQuickAdd({ kind: "time", projectId: "", minutes: "45" }, "2026-12-22"), /project/);
  assert.throws(() => buildQuickAdd({ kind: "time", projectId: "7/../../x", minutes: "45" }, "2026-12-22"), /project/);
  assert.throws(() => buildQuickAdd({ kind: "time", projectId: 7, minutes: "soon" }, "2026-12-22"), /time spent/);
  assert.throws(() => buildQuickAdd({ kind: "time", projectId: 7, minutes: "25h" }, "2026-12-22"), /one day/);
  assert.throws(() => buildQuickAdd({ kind: "time", projectId: 7, minutes: "0" }, "2026-12-22"), /time spent/);
});

test("durations read minutes, hours and clock time", () => {
  assert.equal(parseMinutes("90"), 90);
  assert.equal(parseMinutes("90m"), 90);
  assert.equal(parseMinutes("1.5h"), 90);
  assert.equal(parseMinutes("2 hours"), 120);
  assert.equal(parseMinutes("1h 15min"), 75);
  assert.equal(parseMinutes("1:30"), 90);
  assert.equal(parseMinutes(""), null);
  assert.equal(parseMinutes("1:75"), null);
  assert.equal(parseMinutes("h"), null);
});

test("quick add ticket needs an account and a title, and never claims the portal as source", () => {
  const t = buildQuickAdd({ kind: "ticket", clientId: "3", title: " Site down ", source: "Portal", priority: "Urgent", requesterName: "Ravi" }, "2026-12-22");
  assert.deepEqual(t, {
    path: "/api/os/tickets",
    body: { clientId: 3, title: "Site down", body: "", priority: "Urgent", source: "Manual", requesterName: "Ravi" },
  });
  assert.throws(() => buildQuickAdd({ kind: "ticket", title: "Site down" }, "2026-12-22"), /account/);
  assert.throws(() => buildQuickAdd({ kind: "ticket", clientId: 3, title: "x" }, "2026-12-22"), /title/);
  assert.throws(() => buildQuickAdd({ kind: "constructor" }, "2026-12-22"), /Choose/);
  assert.throws(() => buildQuickAdd(null, "2026-12-22"), /Choose/);
});

test("quick-add options list open projects first and skip Target accounts and money fields", () => {
  const options = quickOptions({
    projects: [
      { id: 1, name: "Old site", status: "Delivered", budgetInr: 90000 },
      { id: 2, name: "Booking app", status: "Active" },
      { id: 3, name: "Agent", status: "Planning" },
    ],
    clients: [
      { id: 5, name: "Zeta", stage: "Client" },
      { id: 6, name: "Cold lead co", stage: "Target" },
      { id: 7, name: "Acme", stage: "Prospect" },
    ],
  });
  assert.deepEqual(options.projects.map((p) => p.id), [2, 3, 1]);
  assert.equal(options.projects[2].budgetInr, undefined);
  assert.deepEqual(options.clients, [{ id: 7, name: "Acme" }, { id: 5, name: "Zeta" }]);
  assert.deepEqual(quickOptions(null), { projects: [], clients: [] });
});

// ---------------------------------------------------------------- Monday 09:00 IST nudge

test("the nudge slot is Monday 09:00 IST (03:30 UTC) whatever the laptop's zone", () => {
  // 2026-12-21 is a Monday.
  assert.equal(lastNudgeSlot(new Date("2026-12-21T03:30:00Z")).toISOString(), "2026-12-21T03:30:00.000Z");
  assert.equal(lastNudgeSlot(new Date("2026-12-21T03:29:59Z")).toISOString(), "2026-12-14T03:30:00.000Z");
  assert.equal(lastNudgeSlot(new Date("2026-12-27T20:00:00Z")).toISOString(), "2026-12-21T03:30:00.000Z"); // Mon 01:30 IST
  assert.equal(lastNudgeSlot(new Date("2026-12-24T12:00:00Z")).toISOString(), "2026-12-21T03:30:00.000Z");
  assert.equal(nextNudgeSlot(new Date("2026-12-21T03:30:00Z")).toISOString(), "2026-12-28T03:30:00.000Z");
  // Across a year end: Monday 2027-01-04.
  assert.equal(lastNudgeSlot(new Date("2027-01-05T00:00:00Z")).toISOString(), "2027-01-04T03:30:00.000Z");
});

test("the nudge shows once per week, catching up after sleep", () => {
  const monday = new Date("2026-12-21T05:00:00Z");
  assert.equal(nudgeDue("2026-12-14T03:31:00Z", monday), true);
  assert.equal(nudgeDue("2026-12-21T03:31:00Z", monday), false);
  assert.equal(nudgeDue("2026-12-14T03:31:00Z", new Date("2026-12-24T10:00:00Z")), true);
  assert.equal(nudgeDue("2026-12-21T03:29:00Z", new Date("2026-12-21T03:29:30Z")), false);
  assert.equal(nudgeDue("", monday), true);
});

// ---------------------------------------------------------------- client site checks

test("site targets come from active Domain and SSL assets with public hosts, one per host", () => {
  const targets = siteTargets([
    { id: 1, kind: "Domain", name: "acme.in", url: "", status: "Active", clientName: "Acme" },
    { id: 2, kind: "SSL", name: "Acme cert", url: "https://acme.in/shop", status: "Active", clientName: "Acme" },
    { id: 3, kind: "Hosting", name: "zeta.com", url: "https://zeta.com", status: "Active" },
    { id: 4, kind: "Domain", name: "old.com", url: "", status: "Cancelled" },
    { id: 5, kind: "SSL", name: "intranet", url: "http://localhost:3000", status: "Active" },
    { id: 6, kind: "Domain", name: "10.0.0.1", url: "", status: "Active" },
    { id: 7, kind: "Domain", name: "Main domain", url: "", status: "Active" },
  ]);
  assert.equal(targets.length, 1);
  assert.equal(targets[0].host, "acme.in");
  assert.equal(targets[0].url, "https://acme.in");
  assert.deepEqual(targets[0].clients, ["Acme"]);
  assert.deepEqual(targets[0].assets.map((a) => a.id), [1, 2]);
  assert.equal(publicHost("printer.local"), null);
  assert.equal(publicHost("Shop.Example.COM."), "shop.example.com");
});

test("site problems are announced once and again only after they clear", () => {
  const down = { host: "acme.in", ok: false, status: 503, sslDays: 40 };
  const expiring = { host: "zeta.com", ok: true, status: 200, sslDays: 14 };
  const fine = { host: "zeta.com", ok: true, status: 200, sslDays: 60 };
  const first = problemsToAnnounce([down, expiring], new Set());
  assert.deepEqual(first.fresh.map((p) => p.key), ["acme.in:down", "zeta.com:ssl"]);
  assert.match(first.fresh[1].body, /14 day/);
  const second = problemsToAnnounce([down, expiring], first.announced);
  assert.deepEqual(second.fresh, []);
  const cleared = problemsToAnnounce([down, fine], second.announced);
  assert.deepEqual(cleared.fresh, []);
  assert.deepEqual([...cleared.announced], ["acme.in:down"]);
  assert.deepEqual(problemsToAnnounce([down, expiring], cleared.announced).fresh.map((p) => p.key), ["zeta.com:ssl"]);
  assert.match(problemsToAnnounce([{ host: "a.com", ok: true, sslDays: -2 }], new Set()).fresh[0].body, /expired/);
});

test("site checks run every 6 hours and merge page and certificate results", async () => {
  const now = Date.parse("2026-12-22T12:00:00Z");
  assert.equal(checkDue("", now), true);
  assert.equal(checkDue("2026-12-22T06:00:01Z", now), false);
  assert.equal(checkDue("2026-12-22T06:00:00Z", now), true);
  const results = await checkTargets(
    [{ host: "acme.in", url: "https://acme.in", clients: [], assets: [] }],
    { checkPage: async (url) => ({ url, status: 200, ok: true, ms: 12 }), sslDaysLeft: async () => 30 },
  );
  assert.deepEqual(results[0], { host: "acme.in", url: "https://acme.in", clients: [], assets: [], ok: true, status: 200, ms: 12, error: "", sslDays: 30 });
});

// ---------------------------------------------------------------- tray "Due this week"

test("due this week lists compliance, renewal and SLA items that link into Cubic OS, newest first", () => {
  const items = [
    { key: "a", kind: "renewal-due", title: "Domain renews", at: "2026-12-20T00:00:00Z", href: "/admin/care/3" },
    { key: "b", kind: "lead", title: "New lead", at: "2026-12-22T00:00:00Z", href: "/admin/leads/1" },
    { key: "c", kind: "compliance-due", title: "GSTR-3B", at: "2026-12-21T00:00:00Z", href: "/admin/compliance" },
    { key: "d", kind: "sla-breach", title: "Ticket late", at: "2026-12-22T01:00:00Z", href: "https://evil.example" },
  ];
  assert.deepEqual(dueItems(items).map((i) => i.key), ["c", "a"]);
  assert.deepEqual(dueItems(null), []);
});
