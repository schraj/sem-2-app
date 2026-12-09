import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";

// Checking a typed password (DR-08, A3). The team's statement stores bcrypt ($2a$, cost 12 or more) of the password's
// SHA-256 in hexadecimal, so every character of the password counts; the application computes the same SHA-256 and
// compares with bcryptjs. The password is never sent to the database. Checks are slow on purpose, so only a few run
// at once; the others wait their turn.

/** How many password checks may run at the same time. */
export const CONCURRENT_CHECKS = 4;

/**
 * A bcrypt hash of cost 12 of a password nobody types, checked when there is no account's hash to check (an unknown
 * address, a locked account), so that every refusal costs one check and takes as long as a wrong password. Its cost
 * is the one the team's statement uses (docs/team-guide.md, DR-08); an account stored with a higher cost would make a
 * wrong password on it slower than these refusals, so the team keeps to that statement.
 */
const STAND_IN_HASH = "$2a$12$ivg1J0LL5IHXSx8ky3lBaun.uSU0s28i8bUDxgaHSjidu4ohyd/em";

export type PasswordChecker = {
  /** True when `typed` is the password whose hash is `storedHash`. */
  check(typed: string, storedHash: string): Promise<boolean>;
  /** Spends the time of one check without checking anything (a refusal that needs no check). */
  spendOneCheck(typed: string): Promise<void>;
};

/** The digest the stored hash is made over: SHA-256 of the password's UTF-8 bytes, in lower-case hexadecimal. */
export function passwordDigest(typed: string): string {
  return createHash("sha256").update(typed, "utf8").digest("hex");
}

/** Runs at most `limit` tasks at a time, in the order they arrive. */
function limiter(limit: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (running >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
    else running++;
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

export function createPasswordChecker(limit = CONCURRENT_CHECKS): PasswordChecker {
  const run = limiter(limit);
  return {
    check: (typed, storedHash) => run(() => bcrypt.compare(passwordDigest(typed), storedHash)),
    spendOneCheck: async (typed) => {
      await run(() => bcrypt.compare(passwordDigest(typed), STAND_IN_HASH));
    },
  };
}
