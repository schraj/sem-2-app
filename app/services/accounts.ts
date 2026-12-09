import { sql } from "kysely";
import type { Database } from "../db/index.ts";
import { judgeAttempt, type SignInLimits } from "../domain/sign-in.ts";
import { normaliseAddress, readTyped } from "../domain/typed-text.ts";
import type { ClientLimit } from "./client-limit.ts";
import type { PasswordChecker } from "./passwords.ts";

/** A signed-in person, as the pages show them. */
export type Account = { id: number; name: string };

export type SignInResult =
  | { signedIn: true; account: Account }
  /** `address` is the typed address as it was looked up, to offer again (S-01.01.03 #3). */
  | { signedIn: false; address: string };

/** A sign-in attempt judged with the per-client limit first: it may also be refused by that limit (A12). */
export type ClientSignInResult = SignInResult | { signedIn: false; address: string; clientLimited: true };

const toInstant = (d: Date | null): Temporal.Instant | null => (d === null ? null : Temporal.Instant.fromEpochMilliseconds(d.getTime()));

/**
 * The account with this id, or null when it no longer exists or is marked inactive: a session of such an account is
 * ended at its next request (A8; the owner's decision on #163, decision 1).
 */
export async function findAccount(db: Database, id: number): Promise<Account | null> {
  const row = await db.selectFrom("accounts").select(["id", "name"]).where("id", "=", id).where("active", "=", true).executeTakeFirst();
  return row ?? null;
}

/**
 * One sign-in attempt at `now` (A3). For the account, the judgement and the count of wrong passwords are one step,
 * under the account's row lock, taken before the password is checked: the attempt is counted as wrong first, and a
 * right password then sets the count back to 0. Every refusal costs one password check. An account marked inactive is
 * refused as an unknown address is: its count is not changed and no password is checked against it (the owner's decision
 * on #163, decision 1, an approved change from legacy).
 */
export async function signIn(
  db: Database,
  limits: SignInLimits,
  passwords: PasswordChecker,
  typed: { address: unknown; password: unknown },
  now: Temporal.Instant,
): Promise<SignInResult> {
  const address = normaliseAddress(typed.address);
  const password = readTyped(typed.password, { trim: false });
  const refused: SignInResult = { signedIn: false, address };

  const attempt = await db.transaction().execute(async (trx) => {
    const row = await trx
      .selectFrom("accounts")
      .select(["id", "name", "password_hash", "failed_logins", "last_failed_at", "active"])
      .where("email", "=", address)
      .forUpdate()
      .executeTakeFirst();
    if (!row || !row.active) return null;
    const judgement = judgeAttempt({ failedCount: row.failed_logins, lastFailedAt: toInstant(row.last_failed_at) }, now, limits);
    if (judgement.kind === "check") {
      await trx
        .updateTable("accounts")
        .set({ failed_logins: judgement.ifWrong.failedCount, last_failed_at: now.toString() })
        .where("id", "=", row.id)
        .execute();
    }
    return { row, judgement };
  });

  if (!attempt || attempt.judgement.kind === "locked") {
    await passwords.spendOneCheck(password);
    return refused;
  }
  if (!(await passwords.check(password, attempt.row.password_hash))) return refused;

  const { ifRight, ifWrong } = attempt.judgement;
  const before = ifRight.lastFailedAt?.toString() ?? null;
  await db
    .updateTable("accounts")
    .set({
      // This attempt was counted as wrong before its check; taking back exactly that count leaves any wrong password
      // counted by another attempt meanwhile, as if the attempts had been judged one after another (A3). With none, 0.
      failed_logins: sql`GREATEST(failed_logins - ${ifWrong.failedCount}, ${ifRight.failedCount})`,
      last_login_at: now.toString(),
      // The moment this attempt was counted under is put back, unless a later attempt has counted since.
      last_failed_at: sql`CASE WHEN last_failed_at = ${now.toString()}::timestamptz THEN ${before}::timestamptz ELSE last_failed_at END`,
    })
    .where("id", "=", attempt.row.id)
    .execute();
  return { signedIn: true, account: { id: attempt.row.id, name: attempt.row.name } };
}

/**
 * One sign-in attempt from `client` at `now`, in A3's order: first the per-client limit (A12), which takes one point
 * before anything else; a client at its limit is refused there, with no account read, no password checked and no
 * account changed. Otherwise the attempt is judged on the account by `signIn`, and a sign-in gives the point back, so
 * that only failures stay counted. Taking the point first is what keeps simultaneous attempts from passing together.
 */
export async function signInFromClient(
  clientLimit: ClientLimit,
  client: string,
  db: Database,
  limits: SignInLimits,
  passwords: PasswordChecker,
  typed: { address: unknown; password: unknown },
  now: Temporal.Instant,
): Promise<ClientSignInResult> {
  if (!(await clientLimit.take(client))) {
    return { signedIn: false, address: normaliseAddress(typed.address), clientLimited: true };
  }
  const result = await signIn(db, limits, passwords, typed, now);
  if (result.signedIn) await clientLimit.giveBack(client);
  return result;
}
