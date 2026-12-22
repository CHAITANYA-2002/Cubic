import { describe, expect, it } from "vitest";
import { createChallenge, createSession, verifyChallenge, verifySession } from "./session";
import {
  base32Decode,
  base32Encode,
  consumeRecoveryCode,
  decryptSecret,
  encryptSecret,
  hashRecoveryCode,
  newRecoveryCodes,
  newTotpSecret,
  otpauthUrl,
  totpAt,
  verifyTotp,
} from "./totp";

const RFC_SECRET = new TextEncoder().encode("12345678901234567890");
const SECRET = "s".repeat(40);

describe("TOTP (RFC 6238, SHA-1)", () => {
  it("matches the RFC test vectors", async () => {
    const vectors: Array<[number, string]> = [
      [59, "94287082"],
      [1111111109, "07081804"],
      [1111111111, "14050471"],
      [1234567890, "89005924"],
      [2000000000, "69279037"],
      [20000000000, "65353130"],
    ];
    for (const [time, code] of vectors) expect(await totpAt(RFC_SECRET, time, 8)).toBe(code);
  });

  it("accepts one step of drift either side and nothing further", async () => {
    const secret = base32Encode(RFC_SECRET);
    const now = 1_234_567_890_000;
    const code = await totpAt(RFC_SECRET, now / 1000);
    expect(await verifyTotp(secret, code, now)).toBe(true);
    expect(await verifyTotp(secret, code, now + 30_000)).toBe(true);
    expect(await verifyTotp(secret, code, now - 30_000)).toBe(true);
    expect(await verifyTotp(secret, code, now + 90_000)).toBe(false);
    expect(await verifyTotp(secret, "12345", now)).toBe(false);
    expect(await verifyTotp("!!!", code, now)).toBe(false);
  });

  it("round-trips base32 and builds an otpauth link", () => {
    const secret = newTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Encode(base32Decode(secret)!)).toBe(secret);
    expect(base32Encode(new TextEncoder().encode("foobar"))).toBe("MZXW6YTBOI");
    expect(otpauthUrl("ABC", "me@example.com")).toBe("otpauth://totp/Cubic%20OS%3Ame%40example.com?secret=ABC&issuer=Cubic%20OS&algorithm=SHA1&digits=6&period=30");
  });
});

describe("secret at rest", () => {
  it("decrypts with the same SESSION_SECRET only", async () => {
    const sealed = await encryptSecret(SECRET, "JBSWY3DPEHPK3PXP");
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(sealed).not.toContain("JBSWY3DPEHPK3PXP");
    expect(await decryptSecret(SECRET, sealed)).toBe("JBSWY3DPEHPK3PXP");
    expect(await decryptSecret("t".repeat(40), sealed)).toBeNull();
    expect(await decryptSecret(SECRET, "garbage")).toBeNull();
  });
});

describe("recovery codes", () => {
  it("are single use", async () => {
    const codes = newRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    const hashes = await Promise.all(codes.map(hashRecoveryCode));
    const first = await consumeRecoveryCode(hashes, codes[3].toUpperCase());
    expect(first.ok).toBe(true);
    expect(first.remaining).toHaveLength(9);
    const again = await consumeRecoveryCode(first.remaining, codes[3]);
    expect(again.ok).toBe(false);
    expect((await consumeRecoveryCode(hashes, "nope")).ok).toBe(false);
  });
});

describe("sign-in challenge", () => {
  it("expires after five minutes and never passes as a session", async () => {
    const challenge = await createChallenge(SECRET, 4, 2, 1_000);
    expect(await verifyChallenge(SECRET, challenge, 2_000)).toEqual({ userId: 4, version: 2 });
    expect(await verifyChallenge(SECRET, challenge, 1_000 + 5 * 60 * 1000 + 1)).toBeNull();
    expect(await verifyChallenge("u".repeat(40), challenge, 2_000)).toBeNull();
    expect(await verifySession(SECRET, challenge, 2_000)).toBeNull();
    const { value } = await createSession(SECRET, 4, 2, 1_000);
    expect(await verifyChallenge(SECRET, value, 2_000)).toBeNull();
  });
});
