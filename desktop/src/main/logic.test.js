"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { freshItems, unreadCount } = require("./poller");
const { writeBackup, listBackups, summarize, backupDue } = require("./backup");
const { sanitize, defaults } = require("./settings");
const { runSteps } = require("./sites");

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
