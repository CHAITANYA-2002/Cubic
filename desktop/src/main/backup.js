"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { decryptText, isEncrypted } = require("./vault");

const PREFIX = "cubic-os-backup-";
const PLAIN = ".json";
const SEALED = ".json.enc";

/** Local time, so file names match the laptop's clock: 2026-12-22-09-30-00. */
const stamp = (date = new Date()) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
};

/**
 * Writes the backup (plain JSON, or an encrypted envelope when `encrypted`) and deletes the oldest
 * files beyond `keep`. Returns the new file path.
 */
function writeBackup(dir, json, keep, encrypted = false) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${PREFIX}${stamp()}${encrypted ? SEALED : PLAIN}`);
  fs.writeFileSync(file, json);
  const files = listBackups(dir);
  files.slice(keep).forEach((f) => fs.rmSync(path.join(dir, f.name), { force: true }));
  return file;
}

/** Newest first. */
function listBackups(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.startsWith(PREFIX) && (name.endsWith(PLAIN) || name.endsWith(SEALED)))
    .map((name) => ({ name, size: fs.statSync(path.join(dir, name)).size, encrypted: name.endsWith(SEALED) }))
    .sort((a, b) => (a.name < b.name ? 1 : -1));
}

/** Record counts per section, so a backup can be checked without opening it. */
function summarize(json) {
  const data = typeof json === "string" ? JSON.parse(json) : json;
  const counts = {};
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value)) counts[key] = value.length;
    else if (value && typeof value === "object" && key === "hiring") {
      counts.openings = (value.openings || []).length;
      counts.candidates = (value.candidates || []).length;
    }
  }
  return counts;
}

/** Parses a backup file's text, decrypting it first when it is an encrypted envelope. */
async function openBackup(text, passphrase) {
  const plain = isEncrypted(text) ? await decryptText(text, passphrase) : text;
  return JSON.parse(plain);
}

/** Record counts for a backup file, plain or encrypted. */
async function summarizeBackup(text, passphrase) {
  return summarize(await openBackup(text, passphrase));
}

/** True when a backup is due: never taken, or the last one is from an earlier day. */
function backupDue(lastBackupAt, now = new Date()) {
  return !lastBackupAt || lastBackupAt.slice(0, 10) !== now.toISOString().slice(0, 10);
}

module.exports = { writeBackup, listBackups, summarize, summarizeBackup, openBackup, backupDue, PREFIX };
