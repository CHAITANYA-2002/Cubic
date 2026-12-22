"use strict";
const crypto = require("node:crypto");
const fs = require("node:fs");

/**
 * Encrypted backup files (.json.enc).
 *
 * The file is a small JSON envelope: AES-256-GCM over the backup JSON, with the key derived from the
 * passphrase by scrypt and a fresh salt and IV per file. The KDF parameters travel in the envelope,
 * so any copy of the file opens anywhere with the passphrase alone; nothing else is needed.
 */
const FORMAT = "cubic-desk-backup";
const VERSION = 1;
const AAD = Buffer.from(`${FORMAT}-v${VERSION}`);
const KDF = { name: "scrypt", N: 32768, r: 8, p: 1 };
const MIN_PASSPHRASE = 12;
const MAX_PASSPHRASE = 256;

const deriveKey = (passphrase, salt, kdf) =>
  new Promise((resolve, reject) => {
    crypto.scrypt(passphrase, salt, 32, { N: kdf.N, r: kdf.r, p: kdf.p, maxmem: 256 * kdf.N * kdf.r }, (error, key) => (error ? reject(error) : resolve(key)));
  });

/** Null when the passphrase is acceptable, otherwise the reason it is not. */
function passphraseProblem(passphrase) {
  if (typeof passphrase !== "string") return "Enter a passphrase.";
  if (passphrase.length < MIN_PASSPHRASE) return `Use at least ${MIN_PASSPHRASE} characters.`;
  if (passphrase.length > MAX_PASSPHRASE) return `Use at most ${MAX_PASSPHRASE} characters.`;
  return null;
}

/** True when `text` is an encrypted envelope rather than a plain backup. */
function isEncrypted(text) {
  if (typeof text !== "string" || !text.includes(FORMAT)) return false;
  try {
    return JSON.parse(text).format === FORMAT;
  } catch {
    return false;
  }
}

/** Encrypts a UTF-8 string and returns the envelope as JSON text. */
async function encryptText(plain, passphrase) {
  const problem = passphraseProblem(passphrase);
  if (problem) throw new Error(problem);
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = await deriveKey(passphrase, salt, KDF);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(AAD);
  const data = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  return JSON.stringify({
    format: FORMAT,
    v: VERSION,
    cipher: "aes-256-gcm",
    kdf: { ...KDF, salt: salt.toString("base64") },
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: data.toString("base64"),
  });
}

function readEnvelope(text) {
  let env;
  try {
    env = JSON.parse(text);
  } catch {
    throw new Error("This file is not a Cubic Desk backup.");
  }
  if (!env || typeof env !== "object") throw new Error("This file is not a Cubic Desk backup.");
  const kdf = env.kdf;
  const valid =
    env.format === FORMAT &&
    env.v === VERSION &&
    env.cipher === "aes-256-gcm" &&
    kdf &&
    kdf.name === "scrypt" &&
    [kdf.N, kdf.r, kdf.p].every((n) => Number.isInteger(n) && n > 0) &&
    kdf.N <= 1 << 17 &&
    (kdf.N & (kdf.N - 1)) === 0 &&
    kdf.r <= 8 &&
    kdf.p <= 4 &&
    [kdf.salt, env.iv, env.tag, env.data].every((s) => typeof s === "string");
  if (!valid) throw new Error("This backup uses an encryption format Cubic Desk does not know.");
  return env;
}

/** Decrypts an envelope. A wrong passphrase or a tampered file throws the same clear error. */
async function decryptText(text, passphrase) {
  if (typeof passphrase !== "string" || !passphrase) throw new Error("This backup is encrypted. Set the backup passphrase in Settings to open it.");
  const env = readEnvelope(text);
  const key = await deriveKey(passphrase, Buffer.from(env.kdf.salt, "base64"), env.kdf);
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(env.iv, "base64"));
    decipher.setAAD(AAD);
    decipher.setAuthTag(Buffer.from(env.tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(env.data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Wrong passphrase, or the backup file is damaged.");
  }
}

module.exports = { encryptText, decryptText, isEncrypted, passphraseProblem, FORMAT, MIN_PASSPHRASE };

// Recovery without the app: DESK_BACKUP_PASSPHRASE=... node src/main/vault.js <file.json.enc> > backup.json
if (require.main === module) {
  const file = process.argv[2];
  if (!file) {
    process.stderr.write("Usage: DESK_BACKUP_PASSPHRASE=... node vault.js <backup.json.enc>\n");
    process.exit(2);
  }
  decryptText(fs.readFileSync(file, "utf8"), process.env.DESK_BACKUP_PASSPHRASE || "")
    .then((plain) => process.stdout.write(plain))
    .catch((error) => {
      process.stderr.write(`${error.message}\n`);
      process.exit(1);
    });
}
