import argon2 from 'argon2';

const ARGON2_OPTIONS: argon2.Options & { raw?: false } = {
  type: argon2.argon2id,
  memoryCost: 19456, // 19 MiB minimum recommended OWASP baseline
  timeCost: 2,
  parallelism: 1,
};

export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, ARGON2_OPTIONS);
}

export async function verifyPassword(hash: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plainPassword);
  } catch {
    return false;
  }
}

export async function isPasswordReused(
  plainPassword: string,
  previousHashes: string[]
): Promise<boolean> {
  for (const prev of previousHashes) {
    if (await verifyPassword(prev, plainPassword)) {
      return true;
    }
  }
  return false;
}
