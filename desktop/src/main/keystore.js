"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { passphraseProblem } = require("./vault");

/**
 * Keeps the backup passphrase on this laptop, sealed with Electron's safeStorage (Windows DPAPI),
 * in its own file beside settings.json. It never goes into settings.json, the renderer or a log.
 * `safeStorage` is passed in so tests can use a fake.
 */
class PassphraseStore {
  constructor(dir, safeStorage) {
    this.file = path.join(dir, "backup-key.bin");
    this.safe = safeStorage;
  }

  available() {
    return Boolean(this.safe && this.safe.isEncryptionAvailable());
  }

  has() {
    return fs.existsSync(this.file);
  }

  /** The passphrase, or "" when none is saved or it can no longer be unsealed (another Windows user). */
  get() {
    if (!this.has() || !this.available()) return "";
    try {
      return this.safe.decryptString(fs.readFileSync(this.file));
    } catch {
      return "";
    }
  }

  set(passphrase) {
    const problem = passphraseProblem(passphrase);
    if (problem) throw new Error(problem);
    if (!this.available()) throw new Error("Windows cannot protect the passphrase on this account, so encrypted backups are not available.");
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file, this.safe.encryptString(passphrase));
  }

  clear() {
    fs.rmSync(this.file, { force: true });
  }
}

module.exports = { PassphraseStore };
