import { fromBase64Url, randomHex, toBase64Url } from "./crypto";

// Two-factor sign-in: RFC 6238 TOTP (SHA-1, 30 s, 6 digits), AES-GCM storage of the shared secret
// with a key derived (HKDF) from SESSION_SECRET, and single-use recovery codes stored as SHA-256.

const encoder = new TextEncoder();
const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const TOTP_STEP_SECONDS = 30;
const RECOVERY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const RECOVERY_CODE_COUNT = 10;

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  bytes.forEach((byte) => {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  });
  return bits > 0 ? out + BASE32[(value << (5 - bits)) & 31] : out;
}

export function base32Decode(text: string): Uint8Array | null {
  const clean = text.toUpperCase().replace(/[\s=-]/g, "");
  if (!/^[A-Z2-7]*$/.test(clean)) return null;
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    value = (value << 5) | BASE32.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

/** A fresh 160-bit shared secret, base32 as authenticator apps expect. */
export const newTotpSecret = () => base32Encode(crypto.getRandomValues(new Uint8Array(20)));

/** HOTP (RFC 4226) for one counter value. */
export async function hotp(secret: Uint8Array, counter: number, digits = 6): Promise<string> {
  const message = new Uint8Array(8);
  new DataView(message.buffer).setBigUint64(0, BigInt(counter));
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, message));
  const offset = mac[mac.length - 1] & 0x0f;
  const binary = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(binary % 10 ** digits).padStart(digits, "0");
}

export const totpCounter = (unixSeconds: number) => Math.floor(unixSeconds / TOTP_STEP_SECONDS);

export const totpAt = (secret: Uint8Array, unixSeconds: number, digits = 6) => hotp(secret, totpCounter(unixSeconds), digits);

/** Accepts the current code or one step either side (clock drift). Constant work for every guess. */
export async function verifyTotp(secretBase32: string, code: string, nowMs = Date.now()): Promise<boolean> {
  const secret = base32Decode(secretBase32);
  const clean = code.replace(/\s/g, "");
  if (!secret || secret.length === 0 || !/^\d{6}$/.test(clean)) return false;
  const counter = totpCounter(Math.floor(nowMs / 1000));
  const candidates = await Promise.all([-1, 0, 1].map((drift) => hotp(secret, counter + drift)));
  return candidates.map((candidate) => candidate === clean).some(Boolean);
}

/** otpauth:// link for authenticator apps (tap on a phone, or paste the secret by hand). */
export function otpauthUrl(secretBase32: string, account: string, issuer = "Cubic OS"): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${TOTP_STEP_SECONDS}`;
}

// ---------------------------------------------------------------- secret at rest

async function totpKey(sessionSecret: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", encoder.encode(sessionSecret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: encoder.encode("cubic-os"), info: encoder.encode("totp-v1") },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** "v1.<iv>.<ciphertext>" (base64url). Rotating SESSION_SECRET makes old secrets unreadable. */
export async function encryptSecret(sessionSecret: string, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await totpKey(sessionSecret), encoder.encode(plain));
  return `v1.${toBase64Url(iv)}.${toBase64Url(cipher)}`;
}

/** The plain secret, or null when the value is malformed or was sealed with another key. */
export async function decryptSecret(sessionSecret: string, sealed: string): Promise<string | null> {
  const [version, ivText, cipherText] = sealed.split(".");
  const iv = fromBase64Url(ivText ?? "");
  const cipher = fromBase64Url(cipherText ?? "");
  if (version !== "v1" || !iv || !cipher) return null;
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await totpKey(sessionSecret), cipher);
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- recovery codes

const normalizeCode = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, "");

export async function hashRecoveryCode(code: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(normalizeCode(code))));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Ten codes like "k3m9p-x2qrt", shown once. Only their hashes are stored. */
export function newRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    const chars = Array.from(crypto.getRandomValues(new Uint8Array(10)), (byte) => RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length]).join("");
    return `${chars.slice(0, 5)}-${chars.slice(5)}`;
  });
}

/** Single use: on a match, returns the remaining hashes without the used one. */
export async function consumeRecoveryCode(hashes: string[], code: string): Promise<{ ok: boolean; remaining: string[] }> {
  if (normalizeCode(code).length !== 10) return { ok: false, remaining: hashes };
  const hash = await hashRecoveryCode(code);
  const index = hashes.indexOf(hash);
  return index === -1 ? { ok: false, remaining: hashes } : { ok: true, remaining: hashes.filter((_, i) => i !== index) };
}

export const parseHashes = (stored: string): string[] => {
  try {
    const value: unknown = JSON.parse(stored || "[]");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
};

/** A random opaque id, e.g. for challenge nonces. */
export const nonce = () => randomHex(16);
