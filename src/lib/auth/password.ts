import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { readEnv } from "../env";

const SCRYPT_COST = 16384;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLELIZATION = 1;
const KEY_LENGTH = 64;

function deriveKey(
  password: string,
  salt: Buffer,
  cost: number,
  blockSize: number,
  parallelization: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      KEY_LENGTH,
      { N: cost, r: blockSize, p: parallelization },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await deriveKey(
    password,
    salt,
    SCRYPT_COST,
    SCRYPT_BLOCK_SIZE,
    SCRYPT_PARALLELIZATION,
  );
  return [
    "scrypt",
    SCRYPT_COST,
    SCRYPT_BLOCK_SIZE,
    SCRYPT_PARALLELIZATION,
    salt.toString("base64url"),
    key.toString("base64url"),
  ].join(":");
}

async function verifyScryptHash(
  password: string,
  stored: string,
): Promise<boolean> {
  const separator = stored.includes(":") ? ":" : "$";
  const parts = stored.split(separator);
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;

  const cost = Number(parts[1]);
  const blockSize = Number(parts[2]);
  const parallelization = Number(parts[3]);
  if (!cost || !blockSize || !parallelization) return false;

  const salt = Buffer.from(parts[4], "base64url");
  const expected = Buffer.from(parts[5], "base64url");
  const key = await deriveKey(
    password,
    salt,
    cost,
    blockSize,
    parallelization,
  );
  if (key.length !== expected.length) return false;
  return timingSafeEqual(key, expected);
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

export interface AdminCredentials {
  email: string;
  passwordHash: string | null;
  password: string | null;
}

export function getAdminCredentials(): AdminCredentials | null {
  const email = readEnv("ADMIN_EMAIL")?.trim();
  const passwordHash = readEnv("ADMIN_PASSWORD_HASH")?.trim() || null;
  const password = readEnv("ADMIN_PASSWORD") || null;
  if (!email || (!passwordHash && !password)) return null;
  return { email, passwordHash, password };
}

export async function verifyAdminPassword(
  credentials: AdminCredentials,
  password: string,
): Promise<boolean> {
  if (credentials.passwordHash) {
    try {
      return await verifyScryptHash(password, credentials.passwordHash);
    } catch {
      return false;
    }
  }
  if (credentials.password) {
    return constantTimeEquals(password, credentials.password);
  }
  return false;
}
