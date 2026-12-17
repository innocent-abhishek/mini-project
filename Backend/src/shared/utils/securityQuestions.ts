import argon2 from 'argon2';

/**
 * Normalizes a security question answer deterministically:
 * - Trims leading and trailing whitespace
 * - Converts to lowercase for case-insensitive verification
 * - Normalizes internal multi-spaces to a single space
 */
export const normalizeAnswer = (rawAnswer: string): string => {
  if (!rawAnswer) return '';
  return rawAnswer
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
};

/**
 * Securely hashes a normalized security answer using Argon2id
 */
export const hashAnswer = async (rawAnswer: string): Promise<string> => {
  const normalized = normalizeAnswer(rawAnswer);
  return argon2.hash(normalized, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
};

/**
 * Verifies a submitted raw answer against the stored Argon2id hash
 */
export const verifyAnswer = async (storedHash: string, rawAnswer: string): Promise<boolean> => {
  if (!storedHash || !rawAnswer) return false;
  const normalized = normalizeAnswer(rawAnswer);
  try {
    return await argon2.verify(storedHash, normalized);
  } catch {
    return false;
  }
};
