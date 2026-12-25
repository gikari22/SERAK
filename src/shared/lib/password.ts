import { hash, verify } from "@node-rs/argon2";
import { ValidationError } from "@/shared/lib/errors";

// Value 2 corresponds to Algorithm.Argon2id (kept literal due to isolatedModules + ambient const enum)
const ARGON2ID_ALGORITHM = 2;

const ARGON2_OPTIONS = {
  algorithm: ARGON2ID_ALGORITHM,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function validatePasswordPolicy(plainText: string): void {
  if (plainText.length < 8) {
    throw new ValidationError("Password minimal 8 karakter");
  }
  const hasLetter = /[a-zA-Z]/.test(plainText);
  const hasDigit = /\d/.test(plainText);
  if (!hasLetter || !hasDigit) {
    throw new ValidationError(
      "Password harus mengandung kombinasi huruf dan angka",
    );
  }
}

export async function hashPassword(plainText: string): Promise<string> {
  return hash(plainText, ARGON2_OPTIONS);
}

export async function verifyPassword(
  storedHash: string,
  plainText: string,
): Promise<boolean> {
  try {
    return await verify(storedHash, plainText);
  } catch {
    return false;
  }
}
