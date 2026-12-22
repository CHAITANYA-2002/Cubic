"use strict";
const fs = require("node:fs");
const path = require("node:path");

/** Default setup for this laptop. Every value can be changed in the app's Settings screen. */
function defaults(home) {
  return {
    osUrl: "https://cubictech.chaitanyakhurana.com",
    pollSeconds: 60,
    startAtLogin: true,
    backupDir: path.join(home, "Documents", "CubicTech", "backups"),
    backupKeep: 30,
    lastBackupAt: "",
    lastSeenActivity: "",
    // The passphrase itself lives in backup-key.bin (safeStorage), never in this file.
    backupEncrypt: false,
    weeklyNudge: true,
    lastNudgeAt: "",
    sites: [
      {
        id: "cubic",
        name: "CubicTech studio",
        url: "https://cubictech.chaitanyakhurana.com",
        pages: ["/", "/services", "/work", "/pricing", "/contact", "/book", "/insights", "/admin"],
        repo: "D:\\Ck\\Programming\\github\\Cubic",
        // Migrations first, so new tables exist before the code that uses them goes live.
        deploy: ["npm run db:migrate:remote", "npm run deploy"],
      },
      {
        id: "portfolio",
        name: "Chaitanya Khurana portfolio",
        url: "https://chaitanyakhurana.com",
        pages: ["/", "/work", "/contact"],
        repo: "D:\\Ck\\Programming\\github\\portfolio",
        deploy: ["npm run build", "npx wrangler deploy"],
        contentFiles: ["src/data/portfolio.js", "src/data/showcase.js", "src/data/caseStudies.js", "src/data/labNotes.js"],
      },
    ],
  };
}

const URL_RE = /^https:\/\/[a-z0-9.-]+(:\d+)?$|^http:\/\/localhost(:\d+)?$/i;

/** Keeps only known keys with sane values, so a hand-edited file cannot inject commands. */
function sanitize(input, base) {
  const out = { ...base };
  if (typeof input.osUrl === "string" && URL_RE.test(input.osUrl.replace(/\/$/, ""))) out.osUrl = input.osUrl.replace(/\/$/, "");
  if (Number.isInteger(input.pollSeconds) && input.pollSeconds >= 20 && input.pollSeconds <= 3600) out.pollSeconds = input.pollSeconds;
  if (typeof input.startAtLogin === "boolean") out.startAtLogin = input.startAtLogin;
  if (typeof input.backupDir === "string" && path.isAbsolute(input.backupDir)) out.backupDir = input.backupDir;
  if (Number.isInteger(input.backupKeep) && input.backupKeep >= 3 && input.backupKeep <= 365) out.backupKeep = input.backupKeep;
  if (typeof input.lastBackupAt === "string") out.lastBackupAt = input.lastBackupAt;
  if (typeof input.lastSeenActivity === "string") out.lastSeenActivity = input.lastSeenActivity;
  if (typeof input.backupEncrypt === "boolean") out.backupEncrypt = input.backupEncrypt;
  if (typeof input.weeklyNudge === "boolean") out.weeklyNudge = input.weeklyNudge;
  if (typeof input.lastNudgeAt === "string" && input.lastNudgeAt.length <= 40) out.lastNudgeAt = input.lastNudgeAt;
  if (Array.isArray(input.sites)) {
    // Only the repo folder of a known site may change; deploy commands are fixed in code.
    out.sites = base.sites.map((site) => {
      const found = input.sites.find((s) => s && s.id === site.id);
      return found && typeof found.repo === "string" && path.isAbsolute(found.repo) ? { ...site, repo: found.repo } : site;
    });
  }
  return out;
}

class Settings {
  constructor(dir, home) {
    this.file = path.join(dir, "settings.json");
    this.base = defaults(home);
    this.value = this.base;
    try {
      this.value = sanitize(JSON.parse(fs.readFileSync(this.file, "utf8")), this.base);
    } catch {
      /* first run or unreadable file: defaults */
    }
  }

  get() {
    return this.value;
  }

  update(patch) {
    this.value = sanitize({ ...this.value, ...patch }, this.value);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, JSON.stringify(this.value, null, 2));
    return this.value;
  }
}

module.exports = { Settings, defaults, sanitize };
