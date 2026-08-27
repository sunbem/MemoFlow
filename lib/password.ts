import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { promisify } from "node:util";

// promisify resolves to the 3-argument overload of scrypt; naming the
// options-taking signature explicitly keeps the cost parameters typed.
const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
) => Promise<Buffer>;

// scrypt is a memory-hard password hashing function available in Node's
// standard library, so there is no native build step and nothing to keep
// patched. Parameters are stored alongside the hash so they can be raised
// later without invalidating existing passwords.
const N = 16384; // CPU/memory cost
const r = 8; // block size
const p = 1; // parallelisation
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const derived = (await scryptAsync(plain.normalize("NFKC"), salt, KEY_LENGTH, {
    N,
    r,
    p,
    maxmem: 256 * 1024 * 1024,
  }));
  return ["scrypt", N, r, p, salt.toString("base64"), derived.toString("base64")].join("$");
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;

  const [, nRaw, rRaw, pRaw, saltB64, hashB64] = parts;
  const salt = Buffer.from(saltB64, "base64");
  const expected = Buffer.from(hashB64, "base64");

  let derived: Buffer;
  try {
    derived = (await scryptAsync(plain.normalize("NFKC"), salt, expected.length, {
      N: Number(nRaw),
      r: Number(rRaw),
      p: Number(pRaw),
      maxmem: 256 * 1024 * 1024,
    }));
  } catch {
    return false;
  }

  // Constant-time comparison so a wrong password cannot be narrowed down by
  // timing how long the check took.
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

/** Password policy applied at registration, invite, change and reset. */
export function validatePasswordStrength(plain: string): string | null {
  if (plain.length < 8) return "Password must be at least 8 characters long.";
  if (plain.length > 200) return "Password must be at most 200 characters long.";
  if (!/[a-z]/.test(plain)) return "Password must contain a lowercase letter.";
  if (!/[A-Z]/.test(plain)) return "Password must contain an uppercase letter.";
  if (!/[0-9]/.test(plain)) return "Password must contain a digit.";
  return null;
}
